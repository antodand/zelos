import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import { and, asc, eq, max, lte } from 'drizzle-orm';
import { activities, periods, entries, mutationReceipts } from './db/schema';
import { configured, findSession, withDatabase, sessionSeconds } from './auth/store';
import { cookieName, sameOrigin, field } from './auth/http';
import { clock, icons, shift, validDay } from '../tracker/common';

export type Db = Parameters<Parameters<typeof withDatabase>[0]>[0];
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export function authorize(event: Pick<RequestEvent, 'cookies'>) {
	const token = event.cookies.get(cookieName);
	if (!token || !withDatabase((db) => findSession(db, token)))
		redirect(303, withDatabase(configured) ? '/login' : '/setup');
}
export async function mutation(
	event: RequestEvent,
	run: (tx: Tx, f: FormData, today: string) => void
) {
	sameOrigin(event);
	authorize(event);
	const form = await event.request.formData();
	withDatabase((db) =>
		db.transaction(
			(tx) => {
				const id = form.get('submission');
				if (id !== null) {
					if (
						typeof id !== 'string' ||
						!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
					)
						error(400, 'Invalid submission.');
					const now = Date.now();
					tx.delete(mutationReceipts).where(lte(mutationReceipts.expiresAt, now)).run();
					if (
						!tx
							.insert(mutationReceipts)
							.values({ id, expiresAt: now + sessionSeconds * 1000 })
							.onConflictDoNothing()
							.run().changes
					)
						error(409, 'This request was already saved. Check the current values.');
				}
				run(tx, form, clock().today);
			},
			{ behavior: 'immediate' }
		)
	);
}
export function activity(db: Pick<Db, 'select'>, id: number) {
	const row = db.select().from(activities).where(eq(activities.id, id)).get();
	if (!row) error(404, 'Activity not found.');
	return row;
}
export function history(db: Pick<Db, 'select'>, id: number) {
	return db.select().from(periods).where(eq(periods.activity, id)).orderBy(asc(periods.id)).all();
}
function nextPosition(db: Tx) {
	return (
		(db
			.select({ n: max(activities.position) })
			.from(activities)
			.get()?.n ?? 0) + 1
	);
}
export function saveActivity(db: Tx, form: FormData, today: string, id?: number) {
	const name = field(form, 'name').trim(),
		icon = field(form, 'icon') || '◯',
		unit = field(form, 'unit').trim(),
		start = field(form, 'start');
	const duration = form.has('duration'),
		quantity = form.has('quantity');
	if (
		!name ||
		name.length > 100 ||
		!Object.hasOwn(icons, icon) ||
		unit.length > 40 ||
		(quantity && !unit) ||
		!validDay(start) ||
		start > today
	)
		error(400, 'Check the name, unit and start date.');
	const values = { name, icon, unit, duration, quantity };
	if (id === undefined) {
		const row = db
			.insert(activities)
			.values({ ...values, position: nextPosition(db) })
			.returning()
			.get();
		db.insert(periods).values({ activity: row.id, start }).run();
		return;
	}
	const previous = activity(db, id);
	if (!quantity) values.unit = previous.unit;
	const first = history(db, id)[0];
	const earliest = db
		.select({ day: entries.day })
		.from(entries)
		.where(eq(entries.activity, id))
		.orderBy(entries.day)
		.limit(1)
		.get();
	if (earliest && start > earliest.day) error(400, 'The date would exclude an existing entry.');
	db.update(periods).set({ start }).where(eq(periods.id, first.id)).run();
	db.update(activities).set(values).where(eq(activities.id, id)).run();
}
export function manage(db: Tx, form: FormData, today: string) {
	const id = Number(field(form, 'id')),
		row = activity(db, id),
		op = field(form, 'op');
	if (op === 'delete' && field(form, 'confirm') === 'yes') {
		db.delete(activities).where(eq(activities.id, id)).run();
		return;
	}
	const last = history(db, id).at(-1)!;
	if (op === 'archive' && !row.archived) {
		const recorded = db
			.select({ day: entries.day })
			.from(entries)
			.where(and(eq(entries.activity, id), eq(entries.day, today)))
			.get();
		db.update(periods)
			.set({ end: recorded ? shift(today, 1) : today })
			.where(eq(periods.id, last.id))
			.run();
		db.update(activities).set({ archived: true }).where(eq(activities.id, id)).run();
		return;
	}
	if (op === 'restore' && row.archived) {
		if (last.end && last.end >= today)
			db.update(periods).set({ end: null }).where(eq(periods.id, last.id)).run();
		else db.insert(periods).values({ activity: id, start: today }).run();
		db.update(activities)
			.set({ archived: false, position: nextPosition(db) })
			.where(eq(activities.id, id))
			.run();
		return;
	}
	if (op === 'move' && !row.archived) {
		const ordered = db
			.select({ id: activities.id, position: activities.position })
			.from(activities)
			.where(eq(activities.archived, false))
			.orderBy(activities.position)
			.all();
		const ids = ordered.map((x) => x.id);
		const target = ids.indexOf(Number(field(form, 'target')));
		if (target < 0) error(409, 'The order changed. Reload the page.');
		ids.splice(ids.indexOf(id), 1);
		ids.splice(target, 0, id);
		ids.forEach((value, position) =>
			db
				.update(activities)
				.set({ position: ordered[position].position })
				.where(eq(activities.id, value))
				.run()
		);
		return;
	}
	error(409, 'Operation unavailable.');
}
