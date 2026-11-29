import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { openDatabase } from '../db/connection.ts';
import { migrateDatabase } from '../db/migrations.ts';
import { administrators, bootstrap, sessions } from '../db/schema.ts';
import { checkPassword, hashPassword } from './password.ts';
import {
	completeSetup,
	configured,
	createSession,
	findSession,
	issueToken,
	revokeSession,
	sessionSeconds,
	validToken
} from './store.ts';

test('bootstrap tokens rotate, expire and become permanently unusable after setup', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'zelos-auth-'));
	const file = join(dir, 'zelos.sqlite');
	try {
		await migrateDatabase(file, resolve('drizzle'));
		const first = openDatabase(file);
		const second = openDatabase(file);
		try {
			const old = issueToken(first.db)!;
			const expired = issueToken(second.db, Date.now() - 31 * 60_000)!;
			expect(validToken(first.db, old)).toBe(false);
			expect(validToken(first.db, expired)).toBe(false);
			const token = issueToken(second.db)!;
			const password = 'test-password-only';
			const hash = await hashPassword(password);
			expect(hash).toMatch(/^\$argon2id\$/);
			expect(await checkPassword(password, hash)).toBe(true);
			expect(await checkPassword('invalid-password', hash)).toBe(false);
			expect(await checkPassword(password)).toBe(false);
			expect(completeSetup(first.db, token, 'admin', hash)).toBe(true);
			expect(completeSetup(second.db, token, 'other', hash)).toBe(false);
			expect(issueToken(second.db)).toBeUndefined();
			expect(configured(second.db)).toBe(true);
			expect(second.db.select().from(administrators).all()).toHaveLength(1);

			const now = Date.now();
			const session = createSession(first.db, 1, now);
			expect(second.db.select().from(sessions).get()?.hash).not.toBe(session);
			expect(findSession(second.db, session, now)).toEqual({
				username: 'admin',
				expiresAt: now + sessionSeconds * 1000
			});
			expect(findSession(second.db, session, now + sessionSeconds * 1000)).toBeUndefined();
			revokeSession(second.db, session);
			expect(findSession(first.db, session, now)).toBeUndefined();
		} finally {
			second.sqlite.close();
			first.sqlite.close();
		}
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('upgrading an existing administrator backs up the database and permanently closes setup', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'zelos-auth-upgrade-'));
	const file = join(dir, 'zelos.sqlite');
	try {
		const legacy = join(dir, 'legacy');
		await cp(resolve('drizzle'), legacy, { recursive: true });
		const journalFile = join(legacy, 'meta', '_journal.json');
		const journal = JSON.parse(await readFile(journalFile, 'utf8')) as { entries: unknown[] };
		journal.entries = journal.entries.slice(0, 1);
		await writeFile(journalFile, JSON.stringify(journal));
		await migrateDatabase(file, legacy);
		const original = openDatabase(file);
		try {
			original.db
				.insert(administrators)
				.values({ id: 1, username: 'existing', passwordHash: 'fixture' })
				.run();
		} finally {
			original.sqlite.close();
		}
		await migrateDatabase(file, resolve('drizzle'));
		const updated = openDatabase(file);
		try {
			expect(updated.db.select().from(administrators).get()?.username).toBe('existing');
			expect(updated.db.select().from(bootstrap).get()?.completed).toBe(true);
			expect(issueToken(updated.db)).toBeUndefined();
		} finally {
			updated.sqlite.close();
		}
		expect(await readdir(join(dir, 'backups'))).toHaveLength(1);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});
