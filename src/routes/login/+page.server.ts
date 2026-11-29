import { eq } from 'drizzle-orm';
import { fail, redirect } from '@sveltejs/kit';
import {
	attempt,
	cookieName,
	cookieOptions,
	field,
	guardedHash,
	validPassword,
	validUsername
} from '../../lib/server/auth/http';
import { checkPassword } from '../../lib/server/auth/password';
import {
	configured,
	createSession,
	findSession,
	sessionSeconds,
	withDatabase
} from '../../lib/server/auth/store';
import { administrators } from '../../lib/server/db/schema';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies, url }) => {
	if (!withDatabase(configured)) redirect(303, '/setup');
	const token = cookies.get(cookieName);
	if (!url.searchParams.has('reauth') && token && withDatabase((db) => findSession(db, token)))
		redirect(303, '/');
};

export const actions: Actions = {
	default: async (event) => {
		attempt(event, 'login');
		if (!withDatabase(configured)) redirect(303, '/setup');
		const form = await event.request.formData();
		const username = field(form, 'username');
		const password = field(form, 'password');
		const invalid = () => fail(400, { message: 'Incorrect username or password.' });
		if (!validUsername(username) || !validPassword(password)) return invalid();
		const admin = withDatabase((db) =>
			db.select().from(administrators).where(eq(administrators.username, username)).get()
		);
		if (!(await guardedHash(event, () => checkPassword(password, admin?.passwordHash))) || !admin)
			return invalid();
		const token = withDatabase((db) =>
			createSession(db, admin.id, Date.now(), event.cookies.get(cookieName))
		);
		event.cookies.set(cookieName, token, { ...cookieOptions(event.url), maxAge: sessionSeconds });
		redirect(303, '/');
	}
};
