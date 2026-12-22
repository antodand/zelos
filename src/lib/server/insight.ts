import { asc, between, eq, max, min, sql } from 'drizzle-orm';
import { activities, entries, periods } from './db/schema';
import { calculateInsight } from '../tracker/insight';
import type { Db } from './tracker';

export function readInsight(
	db: Pick<Db, 'select'>,
	range: { start: string; end: string },
	today: string,
	activityId?: number
) {
	const options = db
		.select()
		.from(activities)
		.orderBy(asc(activities.position), asc(activities.id))
		.all();
	const activity = options.find((option) => option.id === activityId);
	const firstCompletions = db
		.select({ activity: entries.activity, day: min(entries.day).as('first_day') })
		.from(entries)
		.where(activity ? eq(entries.activity, activity.id) : undefined)
		.groupBy(entries.activity)
		.as('first_completions');
	const history = db
		.select({
			id: periods.id,
			activity: periods.activity,
			start: sql<string>`max(${periods.start}, ${firstCompletions.day})`,
			end: periods.end
		})
		.from(periods)
		.innerJoin(firstCompletions, eq(periods.activity, firstCompletions.activity))
		.where(activity ? eq(periods.activity, activity.id) : undefined)
		.all();
	const selection = db
		.select({
			activity: entries.activity,
			day: entries.day,
			minutes: entries.minutes,
			unit: entries.unit,
			amount: entries.amount
		})
		.from(entries)
		.where(between(entries.day, range.start, range.end))
		.all();
	const completedIds: Record<string, number[]> = {};
	for (const entry of selection) {
		(completedIds[entry.day] ??= []).push(entry.activity);
	}
	const historical =
		activity &&
		db
			.select({ minutes: max(entries.minutes), amount: max(entries.amount) })
			.from(entries)
			.where(eq(entries.activity, activity.id))
			.get();
	return {
		options,
		completedIds,
		activity,
		duration: Boolean(activity?.duration || historical?.minutes),
		quantity: Boolean(activity?.quantity || historical?.amount),
		...calculateInsight(range, today, history, selection)
	};
}
