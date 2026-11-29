import { createHash, randomBytes } from 'node:crypto';
import { isAbsolute } from 'node:path';
import { and, eq, gt, lte } from 'drizzle-orm';
import { openDatabase } from '../db/connection.ts';
import { administrators, bootstrap, sessions } from '../db/schema.ts';

export const sessionSeconds = 30 * 24 * 60 * 60;
export const newSecret = () => randomBytes(32).toString('base64url');
export const validSecret = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value);
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export function withDatabase<T>(run: (db: ReturnType<typeof openDatabase>['db']) => T): T {
	const filename = process.env.ZELOS_DB_PATH ?? '/app/data/zelos.sqlite';
	if (!isAbsolute(filename)) throw new Error('ZELOS_DB_PATH must be absolute');
	const { sqlite, db } = openDatabase(filename, { fileMustExist: true });
	try {
		return run(db);
	} finally {
		sqlite.close();
	}
}

type Db = Omit<ReturnType<typeof openDatabase>['db'], '$client'>;

export function configured(db: Db) {
	return Boolean(
		db.select({ completed: bootstrap.completed }).from(bootstrap).where(eq(bootstrap.id, 1)).get()
			?.completed || db.select({ id: administrators.id }).from(administrators).get()
	);
}

export function issueToken(db: Db, now = Date.now()) {
	return db.transaction(
		(tx) => {
			if (configured(tx)) return undefined;
			const token = newSecret();
			const fields = { tokenHash: digest(token), expiresAt: now + 30 * 60 * 1000 };
			tx.insert(bootstrap)
				.values({ id: 1, ...fields })
				.onConflictDoUpdate({ target: bootstrap.id, set: fields })
				.run();
			return token;
		},
		{ behavior: 'immediate' }
	);
}

export function validToken(db: Db, token: string, now = Date.now()) {
	return (
		validSecret(token) &&
		!configured(db) &&
		Boolean(
			db
				.select({ id: bootstrap.id })
				.from(bootstrap)
				.where(
					and(
						eq(bootstrap.id, 1),
						eq(bootstrap.tokenHash, digest(token)),
						gt(bootstrap.expiresAt, now)
					)
				)
				.get()
		)
	);
}

export function completeSetup(db: Db, token: string, username: string, passwordHash: string) {
	return db.transaction(
		(tx) => {
			if (!validToken(tx, token)) return false;
			tx.insert(administrators).values({ id: 1, username, passwordHash }).run();
			tx.update(bootstrap)
				.set({ completed: true, tokenHash: null, expiresAt: null })
				.where(eq(bootstrap.id, 1))
				.run();
			return true;
		},
		{ behavior: 'immediate' }
	);
}

export function createSession(db: Db, adminId: number, now = Date.now(), previous?: string) {
	const token = newSecret();
	db.transaction((tx) => {
		tx.delete(sessions).where(lte(sessions.expiresAt, now)).run();
		if (previous) revokeSession(tx, previous);
		tx.insert(sessions)
			.values({ hash: digest(token), adminId, expiresAt: now + sessionSeconds * 1000 })
			.run();
	});
	return token;
}

export function findSession(db: Db, token: string, now = Date.now()) {
	if (!validSecret(token)) return undefined;
	return db
		.select({ username: administrators.username, expiresAt: sessions.expiresAt })
		.from(sessions)
		.innerJoin(administrators, eq(administrators.id, sessions.adminId))
		.where(and(eq(sessions.hash, digest(token)), gt(sessions.expiresAt, now)))
		.get();
}

export function revokeSession(db: Db, token: string) {
	if (validSecret(token))
		db.delete(sessions)
			.where(eq(sessions.hash, digest(token)))
			.run();
}
