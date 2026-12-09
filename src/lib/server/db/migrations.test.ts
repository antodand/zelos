import type { RequestEvent } from '@sveltejs/kit';
import { createSession } from '../auth/store';
import { mutation, saveActivity } from '../tracker';
import { revokeRestoredAccess, restoreBackup } from './restore';
import { createReadStream, existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import { createBackup } from './backups';
import { exportData } from './export';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase } from './connection.ts';
import { migrateDatabase } from './migrations.ts';
import { administrators } from './schema.ts';

const initialMigrations = resolve('drizzle');
const administrator = { id: 1, username: 'persistence-test', passwordHash: 'test-fixture' };
let directory: string;
let filename: string;

beforeEach(async () => {
	directory = await mkdtemp(join(tmpdir(), 'zelos-db-test-'));
	filename = join(directory, 'zelos.sqlite');
});

afterEach(async () => {
	await rm(directory, { recursive: true, force: true });
});

function useDatabase<T>(path: string, action: (connection: ReturnType<typeof openDatabase>) => T) {
	const connection = openDatabase(path, { fileMustExist: true });
	try {
		return action(connection);
	} finally {
		connection.sqlite.close();
	}
}

async function addMigration(sql: string) {
	const migrations = join(directory, 'migrations');
	await cp(initialMigrations, migrations, { recursive: true });
	const journalPath = join(migrations, 'meta', '_journal.json');
	const journal = JSON.parse(await readFile(journalPath, 'utf8')) as {
		entries: { idx: number; version: string; when: number; tag: string; breakpoints: boolean }[];
	};
	const previous = journal.entries.at(-1)!;
	journal.entries.push({
		...previous,
		idx: previous.idx + 1,
		when: previous.when + 1,
		tag: 'test_change'
	});
	await writeFile(journalPath, JSON.stringify(journal));
	await writeFile(join(migrations, 'test_change.sql'), sql);
	return migrations;
}

async function initializeWithData() {
	await migrateDatabase(filename, initialMigrations);
	useDatabase(filename, ({ db }) => db.insert(administrators).values(administrator).run());
}

test('initializes a file, enforces the singleton and preserves rows upon reopening and migrating again', async () => {
	await initializeWithData();
	await migrateDatabase(filename, initialMigrations);

	useDatabase(filename, ({ db, sqlite }) => {
		expect(db.select().from(administrators).all()).toEqual([administrator]);
		expect(() =>
			db
				.insert(administrators)
				.values({ ...administrator, id: 2 })
				.run()
		).toThrow(/administrators_singleton/);
		expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
		expect(sqlite.pragma('integrity_check', { simple: true })).toBe('ok');
	});
	expect(await readdir(directory)).toEqual(['zelos.sqlite']);
});

test('backs up existing data before applying a new migration and rejects an older release', async () => {
	await initializeWithData();
	const migrations = await addMigration('CREATE TABLE migration_probe (id INTEGER PRIMARY KEY);');
	await migrateDatabase(filename, migrations);

	const backups = join(directory, 'backups');
	const [backup] = await readdir(backups);
	useDatabase(join(backups, backup, 'zelos.sqlite'), ({ db, sqlite }) => {
		expect(db.select().from(administrators).all()).toEqual([administrator]);
		expect(
			sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'migration_probe'").get()
		).toBeUndefined();
	});
	await expect(migrateDatabase(filename, initialMigrations)).rejects.toThrow(/history/);
});

test('rolls back a failed migration and closes the connection', async () => {
	await initializeWithData();
	const migrations = await addMigration(
		'CREATE TABLE migration_probe (id INTEGER);\n--> statement-breakpoint\nINVALID SQL;'
	);
	await expect(migrateDatabase(filename, migrations)).rejects.toThrow('SQLite migration failed');

	useDatabase(filename, ({ db, sqlite }) => {
		expect(db.select().from(administrators).all()).toEqual([administrator]);
		expect(
			sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'migration_probe'").get()
		).toBeUndefined();
		sqlite.exec('BEGIN EXCLUSIVE; ROLLBACK;');
	});
	await migrateDatabase(filename, initialMigrations);
});

test('does not apply pending SQL when backup creation fails', async () => {
	await initializeWithData();
	const migrations = await addMigration('CREATE TABLE migration_probe (id INTEGER);');
	await writeFile(join(directory, 'backups'), 'blocked');
	await expect(migrateDatabase(filename, migrations)).rejects.toThrow();
	await migrateDatabase(filename, initialMigrations);
	useDatabase(filename, ({ sqlite }) => {
		expect(
			sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'migration_probe'").get()
		).toBeUndefined();
	});
});

test('fails when the database path cannot be opened', async () => {
	await mkdir(filename);
	await expect(migrateDatabase(filename, initialMigrations)).rejects.toThrow();
});

test('restore invalidates sessions while preserving history', async () => {
	await migrateDatabase(filename, initialMigrations);
	useDatabase(filename, ({ sqlite }) => {
		sqlite.exec(`INSERT INTO administrators VALUES (1,'synthetic','fixture');
		INSERT INTO sessions VALUES ('fixture',1,9999999999999);
		INSERT INTO activities(id,name,icon,duration,quantity,unit,position,archived) VALUES (1,'Synthetic','',1,1,'units',1,0);
		INSERT INTO activity_periods VALUES (1,1,'2024-01-01',NULL);
		INSERT INTO daily_entries(activity,day,minutes,amount,revision) VALUES (1,'2024-02-29',30,2.5,'sample');`);
		const history = () =>
			['activities', 'activity_periods', 'daily_entries'].map((table) =>
				sqlite.prepare('SELECT * FROM ' + table).all()
			);
		const identity = () => sqlite.prepare('SELECT identity FROM offline_identity').pluck().get();
		const previous = identity();
		const before = history();
		revokeRestoredAccess(sqlite);
		expect(history()).toEqual(before);
		expect(identity()).not.toBe(previous);
		expect(sqlite.prepare('SELECT * FROM sessions').all()).toEqual([]);
	});
});

test('retransmitting a committed create form creates one activity', async () => {
	await migrateDatabase(filename, initialMigrations);
	const token = useDatabase(filename, ({ db }) => {
		db.insert(administrators).values(administrator).run();
		return createSession(db, 1);
	});
	const url = new URL('https://synthetic.invalid/activities/new');
	const form = new URLSearchParams({
		submission: crypto.randomUUID(),
		name: 'Synthetic',
		start: '2024-01-01'
	});
	const submit = () =>
		mutation(
			{
				url,
				cookies: { get: () => token },
				request: new Request(url, { method: 'POST', headers: { origin: url.origin }, body: form })
			} as unknown as RequestEvent,
			saveActivity
		);
	vi.stubEnv('ZELOS_DB_PATH', filename);
	try {
		await submit();
		await expect(submit()).rejects.toMatchObject({ status: 409 });
		expect(
			useDatabase(filename, ({ sqlite }) =>
				sqlite.prepare('SELECT COUNT(*) FROM activities').pluck().get()
			)
		).toBe(1);
	} finally {
		vi.unstubAllEnvs();
	}
});

test('restores a version-matched pre-upgrade backup for rollback and retains personal data only in the export', async () => {
	await initializeWithData();
	const { sqlite, db } = openDatabase(filename);
	let original;
	let manual;
	try {
		sqlite.pragma('journal_mode = WAL');
		sqlite.exec(`INSERT INTO activities(id,name,icon,duration,quantity,unit,position,archived) VALUES (1,'Reading','book',1,1,'pages',1,1);
			INSERT INTO activity_periods VALUES (1,1,'2024-01-01','2024-02-01'),(2,1,'2024-02-20','2024-03-01');
			INSERT INTO daily_entries(activity,day,minutes,amount,revision) VALUES (1,'2024-02-29',30,2.5,'fixture');
			INSERT INTO sessions VALUES ('synthetic-session',1,9999999999999);`);
		original = exportData(db);
		expect(original).toEqual({
			format: 'zelos-personal-data',
			version: 2,
			timeZone: 'Europe/Rome',
			activities: [
				{
					id: 1,
					name: 'Reading',
					icon: 'book',
					duration: true,
					quantity: true,
					unit: 'pages',
					position: 1,
					archived: true,
					deleted: false
				}
			],
			periods: [
				{ id: 1, activity: 1, start: '2024-01-01', end: '2024-02-01' },
				{ id: 2, activity: 1, start: '2024-02-20', end: '2024-03-01' }
			],
			entries: [{ activity: 1, day: '2024-02-29', minutes: 30, amount: 2.5, unit: null }]
		});
		manual = await createBackup(sqlite, directory);
	} finally {
		sqlite.close();
	}
	const newer = await addMigration('CREATE TABLE release_probe (id INTEGER PRIMARY KEY);');
	await migrateDatabase(filename, newer);
	const backups = join(directory, 'backups');
	const preUpgrade = (await readdir(backups)).find((name) => name.startsWith('before-migration-'))!;
	const target = join(directory, 'rollback.sqlite');
	await expect(restoreBackup(createReadStream(manual), target, newer)).rejects.toThrow(/matching/);
	await expect(
		restoreBackup(createReadStream(filename), target, initialMigrations)
	).rejects.toThrow(/history/);
	expect(existsSync(target)).toBe(false);
	await restoreBackup(
		createReadStream(join(backups, preUpgrade, 'zelos.sqlite')),
		target,
		initialMigrations
	);
	await migrateDatabase(target, initialMigrations);
	useDatabase(target, ({ db, sqlite }) => {
		expect(exportData(db)).toEqual(original);
		expect(sqlite.prepare('SELECT * FROM sessions').all()).toEqual([]);
		expect(
			sqlite.prepare("SELECT name FROM sqlite_schema WHERE name = 'release_probe'").get()
		).toBeUndefined();
	});
	await expect(restoreBackup(Readable.from([]), target, initialMigrations)).rejects.toThrow(
		/fresh volume/
	);
});

test('rejects corrupt backups, unknown migration history and altered schemas before publishing', async () => {
	const target = join(directory, 'restored.sqlite');
	await expect(
		restoreBackup(Readable.from(['invalid']), target, initialMigrations)
	).rejects.toThrow();
	expect(existsSync(target)).toBe(false);
	await initializeWithData();
	useDatabase(filename, ({ sqlite }) =>
		sqlite.exec('CREATE TABLE unexpected (id INTEGER PRIMARY KEY)')
	);
	await expect(
		restoreBackup(createReadStream(filename), target, initialMigrations)
	).rejects.toThrow(/schema/);
	expect(existsSync(target)).toBe(false);
	useDatabase(filename, ({ sqlite }) => sqlite.exec('DROP TABLE __drizzle_migrations'));
	await expect(migrateDatabase(filename, initialMigrations)).rejects.toThrow(/history/);
});
