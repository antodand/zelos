import type Database from 'better-sqlite3';
import { mkdir, mkdtemp, rename } from 'node:fs/promises';
import { join } from 'node:path';

export function checkIntegrity(sqlite: Database.Database) {
	if (
		sqlite.pragma('integrity_check', { simple: true }) !== 'ok' ||
		sqlite.prepare('PRAGMA foreign_key_check').get()
	)
		throw new Error('SQLite integrity or foreign key check failed');
}

export async function createBackup(
	sqlite: Database.Database,
	dataDirectory: string,
	prefix = 'manual-'
) {
	const root = join(dataDirectory, 'backups');
	await mkdir(root, { recursive: true, mode: 0o700 });
	const directory = await mkdtemp(join(root, prefix));
	const pending = join(directory, 'zelos.sqlite.pending');
	const complete = join(directory, 'zelos.sqlite');
	await sqlite.backup(pending);
	await rename(pending, complete);
	return complete;
}
