import { expect, test } from 'vitest';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { calculateInsight, insightRange } from '../tracker/insight';
import { clock } from '../tracker/common';
import { openDatabase } from './db/connection';
import { readDay, record } from './day';
import { readInsight } from './insight';
import { manage, saveActivity } from './tracker';

function form(values: Record<string, string>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) data.set(key, value);
	return data;
}

test('completion averages daily percentages, including applicable zeros and excluding N/A', () => {
	const range = { start: '2024-01-01', end: '2024-01-06' };
	const histories = [1, 2, 3, 4].map((activity) => ({
		id: activity,
		activity,
		start: activity < 3 ? '2024-01-02' : '2024-01-03',
		end: null
	}));
	const entries = [
		[1, 2],
		[1, 3],
		[2, 3],
		[3, 3],
		[1, 4],
		[2, 4],
		[3, 4],
		[4, 4]
	].map(([activity, day]) => ({ activity, day: '2024-01-0' + day, minutes: 0, amount: 0 }));
	const { days, average } = calculateInsight(range, '2024-01-05', histories, entries);
	expect(days.map((day) => day.percent)).toEqual([null, 50, 75, 100, 0, null]);
	expect(days[5].future).toBe(true);
	expect(average).toBe(56.25);
	expect(calculateInsight(range, '2024-01-05', [], entries).average).toBeNull();
});

test('period boundaries follow calendar dates and Rome midnight', () => {
	expect(insightRange('week', '2024-01-01')).toEqual({ start: '2024-01-01', end: '2024-01-07' });
	expect(insightRange('month', '2024-02-29').end).toBe('2024-02-29');
	expect(insightRange('month', '2025-02-01').end).toBe('2025-02-28');
	const year = insightRange('year', '2024-02-29');
	expect(calculateInsight(year, '2024-02-29', [], []).days).toHaveLength(366);
	expect(clock(new Date('2024-02-28T23:05:00Z')).today).toBe('2024-02-29');
});

test('historical activity gaps, archived choices and retroactive values follow SQLite records', () => {
	const { db, sqlite } = openDatabase(':memory:');
	try {
		for (const migration of readMigrationFiles({ migrationsFolder: 'drizzle' }))
			for (const statement of migration.sql) sqlite.exec(statement);
		db.transaction((tx) => {
			const config = {
				name: 'Reading',
				start: '2024-02-26',
				unit: 'pages',
				duration: 'on',
				quantity: 'on'
			};
			saveActivity(tx, form(config), '2024-02-26');
			const entry = {
				id: '1',
				day: '2024-02-26',
				op: 'values',
				mode: 'add',
				minutes: '30',
				amount: '2.5'
			};
			record(tx, form(entry), '2024-02-26');
			manage(tx, form({ id: '1', op: 'archive' }), '2024-02-27');
			manage(tx, form({ id: '1', op: 'restore' }), '2024-02-29');
			manage(tx, form({ id: '1', op: 'archive' }), '2024-03-01');
			const range = { start: '2024-02-26', end: '2024-03-01' };
			const before = readInsight(tx, range, '2024-03-01', 1);
			expect(before.activity?.archived).toBe(true);
			expect(before.days.map((day) => day.percent)).toEqual([100, null, null, 0, null]);
			const revision = sqlite.prepare('select revision from daily_entries').pluck().get() as string;
			record(
				tx,
				form({ ...entry, revision, mode: 'correct', minutes: '45', amount: '4.5' }),
				'2024-03-01'
			);
			saveActivity(tx, form({ name: config.name, start: config.start }), '2024-03-01', 1);
			const after = readInsight(tx, range, '2024-03-01', 1);
			expect([after.duration, after.quantity]).toEqual([true, true]);
			expect(after.days[0].completed[0]).toMatchObject({ minutes: 45, amount: 4.5 });
			expect(after.average).toBe(50);
			saveActivity(tx, form({ name: 'Walk' }), '2024-02-26');
			record(tx, form({ id: '2', day: entry.day, op: 'check' }), entry.day);
			const filtered = readInsight(tx, range, '2024-03-01', 1);
			expect(filtered.completedIds[entry.day].sort()).toEqual([1, 2]);
			expect(filtered.completedIds['2024-02-29']).toBeUndefined();
			expect(filtered.days[0].completed).toHaveLength(1);
		});
	} finally {
		sqlite.close();
	}
});

test('Insight follows the earliest remaining completion across corrections and reporting ranges', () => {
	const { db, sqlite } = openDatabase(':memory:');
	try {
		for (const migration of readMigrationFiles({ migrationsFolder: 'drizzle' }))
			for (const statement of migration.sql) sqlite.exec(statement);
		db.transaction((tx) => {
			const today = '2024-12-12';
			const first = '2024-12-01';
			const fifth = '2024-12-05';
			const eleventh = '2024-12-11';
			const percent = (day: string, id?: number) =>
				readInsight(tx, { start: day, end: day }, today, id).days[0].percent;
			saveActivity(tx, form({ name: 'Reading', duration: 'on' }), first);
			saveActivity(tx, form({ name: 'Running' }), first);
			expect(readDay(db, first).rows).toHaveLength(2);
			expect(percent(first)).toBeNull();
			record(tx, form({ id: '1', day: eleventh, op: 'values', minutes: '15', mode: 'add' }), today);
			expect(percent('2024-12-10', 1)).toBeNull();
			expect(percent(eleventh)).toBe(100);
			expect(percent(today)).toBe(0);
			record(tx, form({ id: '1', day: fifth, op: 'check' }), today);
			expect(percent(fifth)).toBe(100);
			expect(percent('2024-12-06')).toBe(0);
			for (const day of [fifth, eleventh]) {
				const revision = readDay(db, day).rows[0].entry!.revision;
				record(tx, form({ id: '1', day, op: 'clear', revision, confirm: 'yes' }), today);
				expect(percent(day)).toBeNull();
				if (day === fifth) expect(percent(eleventh)).toBe(100);
			}
			expect(percent(today)).toBeNull();
			expect(readDay(db, today).rows).toHaveLength(2);
		});
	} finally {
		sqlite.close();
	}
});
