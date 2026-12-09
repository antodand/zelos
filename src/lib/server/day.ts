import { randomUUID } from 'node:crypto';
import { error } from '@sveltejs/kit';
import { and, eq, gt, isNull, lte, or, count, sql } from 'drizzle-orm';
import { activities, entries, periods } from './db/schema';
import { field } from './auth/http';
import { validDay, totals } from '../tracker/common';
import type { Db, Tx } from './tracker';

function applicable(day: string) {
	// Older records may have a manually adjusted initial start after a restoration.
	const start = sql<string>`(select initial.start from activity_periods as initial
		where initial.activity = ${activities.id} order by initial.id limit 1)`;
	return and(
		eq(activities.deleted, false),
		lte(start, day),
		lte(periods.start, day),
		or(isNull(periods.end), gt(periods.end, day))
	);
}
export function checkDay(day: string, today: string) {
	if (!validDay(day) || day > today) error(400, 'Choose a valid date on or before today.');
}
export function readDay(db: Db, day: string) {
	const rows = db
		.select({ activity: activities, entry: entries })
		.from(activities)
		.innerJoin(periods, and(eq(activities.id, periods.activity), applicable(day)))
		.leftJoin(entries, and(eq(entries.activity, activities.id), eq(entries.day, day)))
		.orderBy(activities.position, activities.id)
		.all();
	return { rows, activityCount: db.select({ n: count() }).from(activities).get()!.n };
}
export function record(tx: Tx, f: FormData, today: string) {
	const id = Number(field(f, 'id')),
		day = field(f, 'day');
	checkDay(day, today);
	const row = tx
		.select({ activity: activities })
		.from(activities)
		.innerJoin(periods, and(eq(periods.activity, activities.id), applicable(day)))
		.where(eq(activities.id, id))
		.get()?.activity;
	if (!row) error(409, 'Activity unavailable for that day.');
	const key = and(eq(entries.activity, id), eq(entries.day, day));
	const previous = tx.select().from(entries).where(key).get();
	if (field(f, 'revision') !== (previous?.revision ?? ''))
		error(409, 'The entry changed. Reopen the day to check the total.');
	const op = field(f, 'op');
	if (op === 'clear') {
		if (previous && (previous.minutes || previous.amount) && field(f, 'confirm') !== 'yes')
			error(400, 'Confirm removal of the values.');
		tx.delete(entries).where(key).run();
		return { day, id, entry: null };
	}
	let values = { minutes: previous?.minutes ?? 0, amount: previous?.amount ?? 0 };
	if (op === 'values') {
		const hours = field(f, 'hours'),
			minutes = field(f, 'minutes'),
			amount = field(f, 'amount');
		if ((!row.duration && (hours || minutes)) || (!row.quantity && amount))
			error(400, 'Field is disabled.');
		try {
			values = totals(values, field(f, 'mode'), hours, minutes, amount);
		} catch (e) {
			error(400, e instanceof Error ? e.message : 'Invalid values.');
		}
		if (!previous && !values.minutes && !values.amount) return { day, id, entry: null };
	} else if (op !== 'check') error(400, 'Invalid operation.');
	const changes = {
		...values,
		unit: previous?.amount ? (previous.unit ?? row.unit) : row.unit,
		revision: randomUUID()
	};
	tx.insert(entries)
		.values({ activity: id, day, ...changes })
		.onConflictDoUpdate({ target: [entries.activity, entries.day], set: changes })
		.run();
	return { day, id, entry: { activity: id, day, ...changes } };
}
