import { createHash } from 'node:crypto';
import { fail } from '@sveltejs/kit';
import { count } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { authorize, mutation } from '../../lib/server/tracker';
import { sameOrigin } from '../../lib/server/auth/http';
import { withDatabase } from '../../lib/server/auth/store';
import { activities, entries } from '../../lib/server/db/schema';
import { exportData } from '../../lib/server/db/export';
import { parseExport, replaceData } from '../../lib/server/db/import';
import { clock } from '../../lib/tracker/common';
export const load: PageServerLoad = (event) => {
	authorize(event);
	return withDatabase((db) => ({
		activities: db.select({ n: count() }).from(activities).get()!.n,
		entries: db.select({ n: count() }).from(entries).get()!.n
	}));
};
export const actions: Actions = {
	resetStats: async (event) =>
		mutation(event, (tx, form) => {
			if (form.get('confirm') !== 'yes')
				return fail(400, { message: 'Confirm resetting all stats.' });
			tx.delete(entries).run();
			return { message: 'All stats reset.' };
		}),
	reset: async (event) =>
		mutation(event, (tx, form) => {
			if (form.get('confirm') !== 'yes')
				return fail(400, { message: 'Confirm permanent deletion.' });
			tx.delete(activities).run();
			return { message: 'All activities and history deleted.' };
		}),
	import: async (event) => {
		sameOrigin(event);
		authorize(event);
		const form = await event.request.formData();
		const file = form.get('file');
		if (!(file instanceof File)) return fail(400, { message: 'Choose a Zelos JSON file.' });
		const source = await file.text();
		let data;
		try {
			data = parseExport(source, clock().today);
		} catch {
			return fail(400, { message: 'Invalid Zelos export. No data was changed.' });
		}
		authorize(event);
		return withDatabase((db) =>
			db.transaction(
				(tx) => {
					const current = exportData(db);
					const digest = createHash('sha256')
						.update(source)
						.update(JSON.stringify(current))
						.digest('hex');
					if (form.get('confirm') !== digest)
						return {
							preview: { digest, activities: data.activities.length, entries: data.entries.length }
						};
					replaceData(tx, data);
					return { message: 'Import complete.' };
				},
				{ behavior: 'immediate' }
			)
		);
	}
};
