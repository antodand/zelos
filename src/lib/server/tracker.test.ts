import { expect, test } from 'vitest';
import { openDatabase } from './db/connection';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { manage, saveActivity, history, activity } from './tracker';
import { entries } from './db/schema';
import { readDay, record } from './day';
function fixture() {
	const connection = openDatabase(':memory:');
	for (const m of readMigrationFiles({ migrationsFolder: 'drizzle' }))
		for (const s of m.sql) connection.sqlite.exec(s);
	return connection;
}
function form(values: Record<string, string>) {
	const f = new FormData();
	for (const [k, v] of Object.entries(values)) f.set(k, v);
	return f;
}
test('archive boundary follows the presence of a record; restoration preserves gaps', () => {
	const { db, sqlite } = fixture();
	try {
		db.transaction((tx) => {
			saveActivity(tx, form({ name: 'Reading', start: '2026-01-01' }), '2026-01-02');
			manage(tx, form({ op: 'archive', id: '1' }), '2026-01-02');
			expect(history(tx, 1)[0].end).toBe('2026-01-02');
			manage(tx, form({ op: 'restore', id: '1' }), '2026-01-05');
			db.insert(entries)
				.values({ activity: 1, day: '2026-01-05', minutes: 0, amount: 0, revision: 'test' })
				.run();
			manage(tx, form({ op: 'archive', id: '1' }), '2026-01-05');
			expect(activity(tx, 1).archived).toBe(true);
			expect(history(tx, 1)[1].end).toBe('2026-01-06');
		});
	} finally {
		sqlite.close();
	}
});

test('daily aggregation, optimistic revision, corrections and historical constraints', () => {
	const { db, sqlite } = fixture();
	const today = '2026-11-24';
	try {
		db.transaction((tx) => {
			saveActivity(
				tx,
				form({
					start: '2026-01-01',
					name: 'Studio',
					duration: 'on',
					quantity: 'on',
					unit: 'pagine'
				}),
				today
			);
			const values = (fields: Record<string, string>) =>
				record(tx, form({ day: today, id: '1', op: 'values', mode: 'add', ...fields }), today);
			values({ minutes: '30', amount: '3,50' });
			let entry = db.select().from(entries).get()!;
			expect(entry.amount).toBe(3.5);
			expect(() => values({ minutes: '30' })).toThrow();
			values({ revision: entry.revision, minutes: '15' });
			entry = db.select().from(entries).get()!;
			expect(entry.minutes).toBe(45);
			expect(entry.amount).toBe(3.5);
			values({ revision: entry.revision, mode: 'correct', amount: '0' });
			entry = db.select().from(entries).get()!;
			expect(entry.minutes).toBe(45);
			expect(entry.amount).toBe(0);
			expect(() => values({ op: 'clear', revision: entry.revision })).toThrow();
			expect(() => values({ day: '2026-11-25' })).toThrow();
			manage(tx, form({ id: '1', op: 'archive' }), today);
			values({ op: 'clear', revision: entry.revision, confirm: 'yes' });
			expect(db.select().from(entries).all()).toEqual([]);
		});
	} finally {
		sqlite.close();
	}
});
test('changing configuration preserves measurements and start date respects the earliest record', () => {
	const { db, sqlite } = fixture();
	const today = '2026-11-24';
	try {
		db.transaction((tx) => {
			const edit = (start: string) =>
				saveActivity(tx, form({ name: 'Nuovo nome', icon: '📖', start }), today, 1);
			saveActivity(
				tx,
				form({ name: 'Studio', quantity: 'on', unit: 'pagine', start: '2026-01-01' }),
				today
			);
			manage(tx, form({ op: 'archive', id: '1' }), '2026-02-01');
			manage(tx, form({ op: 'restore', id: '1' }), '2026-03-01');
			record(
				tx,
				form({ day: '2026-03-07', id: '1', op: 'values', mode: 'correct', amount: '8' }),
				today
			);
			edit('2026-03-05');
			expect(readDay(db, '2026-03-02', '2026-03').rows).toHaveLength(0);
			expect(() => edit('2026-03-08')).toThrow();
			const { rows, marked } = readDay(db, '2026-03-07', '2026-03');
			expect(rows[0].activity).toMatchObject({
				name: 'Nuovo nome',
				icon: '📖',
				quantity: false,
				unit: 'pagine'
			});
			expect(rows[0].entry?.amount).toBe(8);
			expect(marked).toEqual(['2026-03-07']);
			expect(() => manage(tx, form({ op: 'delete', id: '1' }), today)).toThrow();
			manage(tx, form({ op: 'delete', id: '1', confirm: 'yes' }), today);
			expect(readDay(db, '2026-03-07', '2026-03').marked).toEqual([]);
		});
	} finally {
		sqlite.close();
	}
});
