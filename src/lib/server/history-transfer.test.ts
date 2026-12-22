import { completeSetup, createSession, issueToken, withDatabase } from './auth/store';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { migrateDatabase } from './db/migrations';
import { expect, test, vi } from 'vitest';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { openDatabase } from './db/connection';
import { exportData } from './db/export';
import { parseExport, replaceData } from './db/import';
import { manage, saveActivity } from './tracker';
import { readDay, record } from './day';
import { readInsight } from './insight';

function fields(values: Record<string, string>) {
	const form = new FormData();
	for (const [key, value] of Object.entries(values)) form.set(key, value);
	return form;
}

test('migration, retained history, matching names and portable replacement', () => {
	const { db, sqlite } = openDatabase(':memory:');
	try {
		const migrations = readMigrationFiles({ migrationsFolder: 'drizzle' });
		for (const m of migrations.slice(0, 5)) for (const sql of m.sql) sqlite.exec(sql);
		sqlite.exec(
			"INSERT INTO activities VALUES (1,'Reading','◯',0,1,'pages',1,0); INSERT INTO activity_periods VALUES(1,1,'2026-01-01',NULL); INSERT INTO daily_entries VALUES(1,'2026-01-01',0,3,'initial')"
		);
		for (const m of migrations.slice(5)) for (const sql of m.sql) sqlite.exec(sql);
		const day = '2026-01-03';
		const create = (decision: Record<string, string>) =>
			db.transaction((tx) =>
				saveActivity(
					tx,
					fields({ name: ' READING ', unit: 'books', quantity: 'on', ...decision }),
					day
				)
			);
		const change = (op: string) =>
			db.transaction((tx) => manage(tx, fields({ op, id: '1' }), '2026-01-02'));
		expect(() => create({})).toThrow();
		change('archive');
		expect(() => create({})).toThrow();
		change('retain');
		expect(readDay(db, day).rows).toHaveLength(0);
		expect(() => create({ match: '1', history: 'replace' })).toThrow();
		create({ match: '1', history: 'keep' });
		expect(readDay(db, '2026-01-02').rows).toHaveLength(0);
		db.transaction((tx) =>
			record(tx, fields({ op: 'values', id: '1', day, amount: '1', mode: 'add' }), day)
		);
		const exported = exportData(db);
		expect(exported.entries.map((e) => e.unit)).toEqual(['pages', 'books']);
		expect(
			readInsight(db, { start: '2026-01-01', end: day }, day, 1).days[0].completed[0].unit
		).toBe('pages');
		const imported = parseExport(JSON.stringify(exported), day);
		db.transaction((tx) => replaceData(tx, imported));
		expect(exportData(db)).toEqual(exported);
		expect(parseExport(JSON.stringify({ ...exported, version: 1 }), day).entries[0].unit).toBe(
			'books'
		);
		expect(() => parseExport(JSON.stringify({ ...exported, periods: [] }), day)).toThrow();
		expect(() =>
			db.transaction((tx) =>
				replaceData(tx, { ...imported, entries: [...imported.entries, ...imported.entries] })
			)
		).toThrow();
		expect(exportData(db)).toEqual(exported);
		create({ match: '1', history: 'replace', confirm: 'yes' });
		expect(exportData(db).activities).toHaveLength(1);
		expect(exportData(db).entries).toHaveLength(0);
	} finally {
		sqlite.close();
	}
});

test('settings rejects unauthenticated access and cross-origin data changes', async () => {
	const { actions, load } = await import('../../routes/settings/+page.server');
	const event = {
		url: new URL('http://localhost/settings'),
		request: new Request('http://localhost/settings', {
			method: 'POST',
			headers: { origin: 'http://elsewhere.test' }
		}),
		cookies: { get: () => undefined }
	} as unknown as Parameters<typeof actions.import>[0];
	for (const action of [actions.import, actions.reset, actions.resetStats])
		await expect(action(event)).rejects.toMatchObject({ status: 403 });
	const directory = await mkdtemp(join(tmpdir(), 'zelos-settings-test-'));
	try {
		const filename = join(directory, 'empty.sqlite');
		await migrateDatabase(filename, 'drizzle');
		vi.stubEnv('ZELOS_DB_PATH', filename);
		expect(() => load(event as Parameters<typeof load>[0])).toThrow(
			expect.objectContaining({ status: 303 })
		);
		for (const action of [actions.import, actions.reset, actions.resetStats])
			await expect(
				action({
					...event,
					request: new Request(event.url, { method: 'POST', headers: { origin: event.url.origin } })
				})
			).rejects.toMatchObject({ status: 303 });
	} finally {
		vi.unstubAllEnvs();
		await rm(directory, { recursive: true, force: true });
	}
});

test('resetting stats requires confirmation and preserves activities and periods', async () => {
	const { actions } = await import('../../routes/settings/+page.server');
	const directory = await mkdtemp(join(tmpdir(), 'zelos-stats-'));
	try {
		const filename = join(directory, 'stats.sqlite');
		await migrateDatabase(filename, 'drizzle');
		vi.stubEnv('ZELOS_DB_PATH', filename);
		const session = withDatabase((db) => {
			completeSetup(db, issueToken(db)!, 'admin', 'test-hash');
			const day = '2026-01-03';
			db.transaction((tx) => {
				saveActivity(tx, fields({ name: 'Reading' }), day);
				record(tx, fields({ op: 'check', id: '1', day }), day);
			});
			return createSession(db, 1);
		});
		const url = new URL('http://localhost/settings');
		const reset = (confirm: string) =>
			actions.resetStats({
				url,
				request: new Request(url, {
					method: 'POST',
					headers: { origin: url.origin },
					body: fields({ confirm })
				}),
				cookies: { get: () => session }
			} as unknown as Parameters<typeof actions.resetStats>[0]);
		const before = withDatabase(exportData);
		expect(before.entries).toHaveLength(1);
		expect(await reset('')).toMatchObject({ status: 400 });
		expect(withDatabase(exportData)).toEqual(before);
		await reset('yes');
		expect(withDatabase(exportData)).toEqual({ ...before, entries: [] });
	} finally {
		vi.unstubAllEnvs();
		await rm(directory, { recursive: true, force: true });
	}
});
