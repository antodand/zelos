import type Database from 'better-sqlite3';
import { createWriteStream, existsSync } from 'node:fs';
import { link, mkdtemp, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { openDatabase } from './connection.ts';
import { pendingMigrations } from './migrations.ts';
import { checkIntegrity } from './backups.ts';

export function revokeRestoredAccess(db: Database.Database) {
	db.transaction(() => {
		db.prepare('DELETE FROM sessions').run();
		db.prepare('UPDATE bootstrap SET token_hash = NULL, expires_at = NULL').run();
		if (
			db
				.prepare('UPDATE offline_identity SET identity = lower(hex(randomblob(16))) WHERE id = 1')
				.run().changes !== 1
		)
			throw new Error('Missing legacy identity');
	})();
}

function schema(sqlite: Database.Database) {
	return sqlite
		.prepare(
			"SELECT type, name, sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' ORDER BY type, name"
		)
		.all();
}

export async function restoreBackup(input: Readable, target: string, migrationsFolder: string) {
	if (['', '-wal', '-shm', '-journal'].some((suffix) => existsSync(target + suffix)))
		throw new Error('Restore requires a fresh volume with no existing database or journals');
	const directory = await mkdtemp(join(dirname(target), '.restore-'));
	const candidate = join(directory, 'candidate.sqlite');
	try {
		await pipeline(input, createWriteStream(candidate, { flags: 'wx', mode: 0o600 }));
		const { sqlite } = openDatabase(candidate, { fileMustExist: true });
		try {
			sqlite.pragma('trusted_schema = OFF');
			checkIntegrity(sqlite);
			if (pendingMigrations(sqlite, migrationsFolder))
				throw new Error('Restore with the image matching the backup schema');
			const reference = openDatabase(':memory:');
			try {
				migrate(reference.db, { migrationsFolder });
				if (JSON.stringify(schema(reference.sqlite)) !== JSON.stringify(schema(sqlite)))
					throw new Error('Restored schema does not match this release');
			} finally {
				reference.sqlite.close();
			}
			sqlite.pragma('journal_mode = DELETE');
			revokeRestoredAccess(sqlite);
			checkIntegrity(sqlite);
		} finally {
			sqlite.close();
		}
		await link(candidate, target);
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}
