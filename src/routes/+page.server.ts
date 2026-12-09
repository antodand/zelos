import type { Actions, PageServerLoad } from './$types';
import { authorize, mutation } from '../lib/server/tracker';
import { checkDay, readDay, record } from '../lib/server/day';
import { withDatabase } from '../lib/server/auth/store';
import { clock } from '../lib/tracker/common';
export const load: PageServerLoad = (event) => {
	authorize(event);
	const { today, early } = clock(),
		q = event.url.searchParams,
		day = q.get('day') ?? today;
	checkDay(day, today);
	const filter = q.get('filter');
	return {
		...withDatabase((db) => readDay(db, day)),
		today,
		early,
		day,
		filter: filter === 'pending' || filter === 'done' ? filter : 'all'
	};
};
export const actions: Actions = {
	default: async (event) => {
		return { change: await mutation(event, record) };
	}
};
