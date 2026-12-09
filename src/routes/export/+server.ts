import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { authorize } from '../../lib/server/tracker';
import { exportData } from '../../lib/server/db/export';
import { withDatabase } from '../../lib/server/auth/store';

export const GET: RequestHandler = (event) => {
	authorize(event);
	return json(withDatabase(exportData), {
		headers: {
			'content-disposition': 'attachment; filename="zelos-export.json"',
			'cache-control': 'no-store'
		}
	});
};
