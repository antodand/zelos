import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { migrateDatabase } from '../../lib/server/db/migrations';
import {
	completeSetup,
	createSession,
	issueToken,
	withDatabase
} from '../../lib/server/auth/store';
import { GET } from './+server';

test('only an authenticated session can download the portable data', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'zelos-export-test-'));
	const filename = join(directory, 'test.sqlite');
	vi.stubEnv('ZELOS_DB_PATH', filename);
	try {
		await migrateDatabase(filename, 'drizzle');
		const token = withDatabase((db) => {
			completeSetup(db, issueToken(db)!, 'admin', 'test-only');
			return createSession(db, 1);
		});
		const event = (session?: string) =>
			({ cookies: { get: () => session } }) as unknown as Parameters<typeof GET>[0];
		for (const session of [undefined, 'expired']) {
			expect(() => GET(event(session))).toThrow(
				expect.objectContaining({ status: 303, location: '/login' })
			);
		}
		const response = await GET(event(token));
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(response.headers.get('content-disposition')).toContain('attachment');
		expect(await response.json()).toEqual({
			format: 'zelos-personal-data',
			version: 2,
			timeZone: 'Europe/Rome',
			activities: [],
			periods: [],
			entries: []
		});
	} finally {
		vi.unstubAllEnvs();
		await rm(directory, { recursive: true, force: true });
	}
});
