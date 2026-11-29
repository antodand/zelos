import { fail, redirect } from '@sveltejs/kit';
import {
	attempt,
	field,
	guardedHash,
	validPassword,
	validUsername
} from '../../lib/server/auth/http';
import { hashPassword } from '../../lib/server/auth/password';
import { completeSetup, configured, validToken, withDatabase } from '../../lib/server/auth/store';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ request }) => {
	if (request.method === 'GET' && withDatabase(configured)) redirect(303, '/login');
};

export const actions: Actions = {
	default: async (event) => {
		attempt(event, 'setup');
		if (withDatabase(configured)) return fail(409, { message: 'Setup is already complete.' });
		const form = await event.request.formData();
		const token = field(form, 'token');
		const username = field(form, 'username');
		const password = field(form, 'password');
		if (
			!validUsername(username) ||
			!validPassword(password) ||
			password !== field(form, 'confirm')
		) {
			return fail(400, { message: 'Check the username, password and confirmation.' });
		}
		const invalid = () => fail(400, { message: 'Invalid or expired token.' });
		if (!withDatabase((db) => validToken(db, token))) return invalid();
		const passwordHash = await guardedHash(event, () => hashPassword(password));
		if (!withDatabase((db) => completeSetup(db, token, username, passwordHash))) return invalid();
		redirect(303, '/login');
	}
};
