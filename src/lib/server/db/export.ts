import type { openDatabase } from './connection.ts';
import { activities, periods, entries } from './schema.ts';

export function exportData(db: ReturnType<typeof openDatabase>['db']) {
	return db.transaction((tx) => ({
		format: 'zelos-personal-data',
		version: 2,
		timeZone: 'Europe/Rome',
		activities: tx
			.select({
				id: activities.id,
				name: activities.name,
				icon: activities.icon,
				duration: activities.duration,
				quantity: activities.quantity,
				unit: activities.unit,
				position: activities.position,
				deleted: activities.deleted,
				archived: activities.archived
			})
			.from(activities)
			.orderBy(activities.position, activities.id)
			.all(),
		periods: tx
			.select({
				id: periods.id,
				activity: periods.activity,
				start: periods.start,
				end: periods.end
			})
			.from(periods)
			.orderBy(periods.activity, periods.id)
			.all(),
		entries: tx
			.select({
				activity: entries.activity,
				day: entries.day,
				minutes: entries.minutes,
				unit: entries.unit,
				amount: entries.amount
			})
			.from(entries)
			.orderBy(entries.day, entries.activity)
			.all()
	}));
}
