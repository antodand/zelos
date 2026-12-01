import { redirect, error } from '@sveltejs/kit';
import { authorize, activity, mutation, saveActivity } from '../../../lib/server/tracker';
import { withDatabase } from '../../../lib/server/auth/store';
import type { Actions, PageServerLoad } from './$types';
function key(value: string) {
	if (value === 'new') return undefined;
	if (!/^[1-9]\d*$/.test(value)) error(404, 'Activity not found.');
	return Number(value);
}
export const load: PageServerLoad = (event) => {
	authorize(event);
	const id = key(event.params.id);
	if (id === undefined) redirect(303, '/activities?new=1');
	const row = withDatabase((db) => activity(db, id));
	return { row };
};
export const actions: Actions = {
	default: async (event) => {
		await mutation(event, (db, f, today) => saveActivity(db, f, today, key(event.params.id)));
		redirect(303, '/activities');
	}
};
