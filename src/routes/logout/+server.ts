import { redirect } from '@sveltejs/kit';
import { cookieName, cookieOptions, sameOrigin } from '../../lib/server/auth/http';
import { revokeSession, withDatabase } from '../../lib/server/auth/store';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = (event) => {
	sameOrigin(event);
	const token = event.cookies.get(cookieName);
	if (token) withDatabase((db) => revokeSession(db, token));
	event.cookies.delete(cookieName, cookieOptions(event.url));
	redirect(303, '/login');
};
