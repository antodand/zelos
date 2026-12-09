import { authorize, manage, mutation, saveActivity } from '../../lib/server/tracker';
import { withDatabase } from '../../lib/server/auth/store';
import { error, fail, isHttpError, redirect } from '@sveltejs/kit';
import { activities } from '../../lib/server/db/schema';
import type { Actions, PageServerLoad } from './$types';
export const load: PageServerLoad = (event) => {
	authorize(event);
	return {
		openCreate: event.url.searchParams.get('new') === '1',
		rows: withDatabase((db) =>
			db.select().from(activities).orderBy(activities.position, activities.id).all()
		),
		archived: event.url.searchParams.get('tab') === 'archived'
	};
};
export const actions: Actions = {
	default: async (event) => {
		let created = false;
		try {
			await mutation(event, (tx, form, today) => {
				const operation = form.get('op');
				if (operation === 'create') {
					saveActivity(tx, form, today);
					created = true;
					return;
				}
				if (operation !== 'edit') return manage(tx, form, today);
				const id = Number(form.get('id'));
				if (!Number.isSafeInteger(id) || id < 1) error(400, 'Invalid activity.');
				saveActivity(tx, form, today, id);
			});
		} catch (error) {
			if (isHttpError(error, 400) || isHttpError(error, 404) || isHttpError(error, 409))
				return fail(error.status, { message: error.body.message });
			throw error;
		}
		if (created) redirect(303, '/activities');
	}
};
