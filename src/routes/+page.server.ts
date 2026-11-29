import { error } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { authorize, mutation } from '../lib/server/tracker';
import { checkDay, readDay, record } from '../lib/server/day';
import { withDatabase } from '../lib/server/auth/store';
import { clock, validDay } from '../lib/tracker/common';
export const load: PageServerLoad = (event) => {
	authorize(event);
	const { today, early } = clock(),
		q = event.url.searchParams,
		day = q.get('day') ?? today;
	checkDay(day, today);
	const month = q.get('month') ?? day.slice(0, 7);
	if (!validDay(month + '-01') || month > today.slice(0, 7)) error(400, 'Invalid month.');
	const year = (q.get('year') ?? day.slice(0, 4)).padStart(4, '0');
	if (!/^\d{4}$/.test(year) || year < '0001' || year > today.slice(0, 4))
		error(400, 'Invalid year.');
	const picker = q.get('picker');
	const filter = q.get('filter');
	return {
		...withDatabase((db) => readDay(db, day, month)),
		today,
		early,
		day,
		month,
		year,
		picker: picker === 'year' || picker === 'month' ? picker : q.has('month') ? 'day' : null,
		filter: filter === 'pending' || filter === 'done' ? filter : 'all'
	};
};
export const actions: Actions = {
	default: async (event) => {
		await mutation(event, record);
		return { insightChanged: true };
	}
};
