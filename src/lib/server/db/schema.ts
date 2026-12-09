import { sql } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	real,
	sqliteTable,
	text
} from 'drizzle-orm/sqlite-core';

export const administrators = sqliteTable(
	'administrators',
	{
		id: integer().primaryKey().notNull(),
		username: text().notNull(),
		passwordHash: text('password_hash').notNull()
	},
	(table) => [check('administrators_singleton', sql`${table.id} = 1`)]
);

export const bootstrap = sqliteTable(
	'bootstrap',
	{
		id: integer().primaryKey().notNull(),
		tokenHash: text('token_hash'),
		expiresAt: integer('expires_at'),
		completed: integer({ mode: 'boolean' }).notNull().default(false)
	},
	(table) => [check('bootstrap_singleton', sql`${table.id} = 1`)]
);

export const sessions = sqliteTable(
	'sessions',
	{
		hash: text().primaryKey().notNull(),
		adminId: integer('admin_id')
			.notNull()
			.references(() => administrators.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at').notNull()
	},
	(table) => [index('sessions_expiry').on(table.expiresAt)]
);

export const activities = sqliteTable('activities', {
	id: integer().primaryKey({ autoIncrement: true }),
	name: text().notNull(),
	icon: text().notNull(),
	duration: integer({ mode: 'boolean' }).notNull(),
	quantity: integer({ mode: 'boolean' }).notNull(),
	unit: text().notNull(),
	position: integer().notNull(),
	deleted: integer({ mode: 'boolean' }).notNull().default(false),
	archived: integer({ mode: 'boolean' }).notNull().default(false)
});
export const periods = sqliteTable('activity_periods', {
	id: integer().primaryKey(),
	activity: integer()
		.notNull()
		.references(() => activities.id, { onDelete: 'cascade' }),
	start: text().notNull(),
	end: text()
});
export const entries = sqliteTable(
	'daily_entries',
	{
		activity: integer()
			.notNull()
			.references(() => activities.id, { onDelete: 'cascade' }),
		day: text().notNull(),
		minutes: integer().notNull(),
		amount: real().notNull(),
		unit: text(),
		revision: text().notNull()
	},
	(t) => [primaryKey({ columns: [t.activity, t.day] }), index('entries_day').on(t.day)]
);

export const offlineIdentity = sqliteTable('offline_identity', {
	id: integer().primaryKey(),
	identity: text().notNull()
});

// A receipt is committed in the same transaction as its online form submission.
export const mutationReceipts = sqliteTable(
	'mutation_receipts',
	{
		id: text().primaryKey().notNull(),
		expiresAt: integer('expires_at').notNull()
	},
	(table) => [index('mutation_receipts_expiry').on(table.expiresAt)]
);
