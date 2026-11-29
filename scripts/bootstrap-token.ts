import { issueToken, withDatabase } from '../src/lib/server/auth/store.ts';

try {
	const token = withDatabase((db) => issueToken(db));
	if (!token) throw new Error('Bootstrap already completed');
	console.log(token);
} catch (error) {
	console.error(
		error instanceof Error && error.message === 'Bootstrap already completed'
			? error.message
			: 'Unable to issue bootstrap token'
	);
	process.exitCode = 1;
}
