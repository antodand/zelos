import { randomUUID } from 'node:crypto';
import { validDay, shift } from '../../tracker/common';
import type { Tx } from '../tracker';
import { activities, entries, periods } from './schema';

function invalid(): never {
	throw new Error('Invalid Zelos export. Check the file format, dates and activity history.');
}
function object(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
	return value as Record<string, unknown>;
}
function list(value: unknown) {
	if (!Array.isArray(value)) invalid();
	return (value as unknown[]).map(object);
}
function text(value: unknown, limit: number) {
	if (typeof value !== 'string' || value.length > limit) invalid();
	return value;
}
function flag(value: unknown) {
	if (typeof value !== 'boolean') invalid();
	return value;
}
function integer(value: unknown, min: number) {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) invalid();
	return value;
}
function date(value: unknown, latest: string) {
	if (typeof value !== 'string' || !validDay(value) || value < '0001-01-01' || value > latest)
		invalid();
	return value;
}
function unique<T>(items: T[], key: (item: T) => string | number) {
	if (new Set(items.map(key)).size !== items.length) invalid();
}

export function parseExport(source: string, today: string) {
	const file = object(JSON.parse(source));
	if (
		file.format !== 'zelos-personal-data' ||
		(file.version !== 1 && file.version !== 2) ||
		file.timeZone !== 'Europe/Rome'
	)
		invalid();
	const rows = list(file.activities).map((a) => {
		const name = text(a.name, 100),
			icon = text(a.icon, 100),
			unit = text(a.unit, 40),
			quantity = flag(a.quantity),
			archived = flag(a.archived),
			deleted = file.version === 1 ? false : flag(a.deleted);
		if (!name.trim() || !icon || (quantity && !unit.trim()) || (deleted && !archived)) invalid();
		return {
			id: integer(a.id, 1),
			name,
			icon,
			unit,
			quantity,
			duration: flag(a.duration),
			position: integer(a.position, 0),
			archived,
			deleted
		};
	});
	unique(rows, (a) => a.id);
	const byId = new Map(rows.map((a) => [a.id, a]));
	const intervals = list(file.periods)
		.map((p) => ({
			id: integer(p.id, 1),
			activity: integer(p.activity, 1),
			start: date(p.start, today),
			end: p.end === null ? null : date(p.end, shift(today, 1))
		}))
		.sort((a, b) => a.id - b.id);
	unique(intervals, (p) => p.id);
	const histories = new Map<number, typeof intervals>();
	for (const p of intervals) {
		if (!byId.has(p.activity) || (p.end !== null && p.end < p.start)) invalid();
		const history = histories.get(p.activity) ?? [];
		const last = history.at(-1);
		if (last && (!last.end || last.end > p.start)) invalid();
		history.push(p);
		histories.set(p.activity, history);
	}
	for (const a of rows) {
		const last = histories.get(a.id)?.at(-1);
		if (!last || a.archived !== (last.end !== null)) invalid();
	}
	const records = list(file.entries).map((e) => {
		const activity = integer(e.activity, 1),
			owner = byId.get(activity),
			day = date(e.day, today);
		if (!owner || !histories.get(activity)?.some((p) => p.start <= day && (!p.end || day < p.end)))
			invalid();
		if (
			typeof e.amount !== 'number' ||
			!Number.isFinite(e.amount) ||
			e.amount < 0 ||
			e.amount > Number.MAX_SAFE_INTEGER
		)
			invalid();
		return {
			activity,
			day,
			minutes: integer(e.minutes, 0),
			amount: e.amount,
			unit: file.version === 1 || e.unit === null ? owner.unit : text(e.unit, 40)
		};
	});
	unique(records, (e) => e.activity + '/' + e.day);
	return { activities: rows, periods: intervals, entries: records };
}
export function replaceData(tx: Tx, data: ReturnType<typeof parseExport>) {
	tx.delete(activities).run();
	for (const a of data.activities) tx.insert(activities).values(a).run();
	for (const p of data.periods) tx.insert(periods).values(p).run();
	for (const e of data.entries)
		tx.insert(entries)
			.values({ ...e, revision: randomUUID() })
			.run();
}
