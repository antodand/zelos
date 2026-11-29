import { existsSync } from 'node:fs';
import type Database from 'better-sqlite3';
import { createBackup } from './backups.ts';
import { dirname } from 'node:path';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { openDatabase } from './connection.ts';

interface AppliedMigration {
	hash: string;
	created_at: number;
}

export function pendingMigrations(sqlite: Database.Database, migrationsFolder: string) {
	const migrations = readMigrationFiles({ migrationsFolder });
	if (!migrations.length) throw new Error('No SQLite migrations found');
	const hasHistory = sqlite
		.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = '__drizzle_migrations'")
		.get();
	const applied = hasHistory
		? sqlite
				.prepare<[], AppliedMigration>(
					'SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at'
				)
				.all()
		: [];

	if (
		applied.some(
			(entry, index) =>
				entry.hash !== migrations[index]?.hash ||
				entry.created_at !== migrations[index]?.folderMillis
		)
	) {
		throw new Error('SQLite migration history does not match this release');
	}
	if (
		!applied.length &&
		sqlite
			.prepare(
				"SELECT 1 FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name != '__drizzle_migrations' LIMIT 1"
			)
			.get()
	) {
		throw new Error('Existing SQLite database has no migration history');
	}
	return migrations.length - applied.length;
}

export async function migrateDatabase(filename: string, migrationsFolder: string) {
	const existed = existsSync(filename);
	const { sqlite, db } = openDatabase(filename);
	try {
		if (!pendingMigrations(sqlite, migrationsFolder)) return;
		if (existed) await createBackup(sqlite, dirname(filename), 'before-migration-');

		try {
			migrate(db, { migrationsFolder });
		} catch (error) {
			throw new Error('SQLite migration failed', { cause: error });
		}
	} finally {
		sqlite.close();
	}
}
