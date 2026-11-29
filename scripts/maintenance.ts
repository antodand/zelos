import { dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from '../src/lib/server/db/connection.ts';
import { createBackup } from '../src/lib/server/db/backups.ts';
import { restoreBackup } from '../src/lib/server/db/restore.ts';
import { exportData } from '../src/lib/server/db/export.ts';
import { pendingMigrations } from '../src/lib/server/db/migrations.ts';

process.umask(0o077);
try {
	const filename = process.env.ZELOS_DB_PATH ?? '/app/data/zelos.sqlite';
	if (!isAbsolute(filename)) throw new Error('Expected an absolute ZELOS_DB_PATH');
	const migrations = fileURLToPath(new URL('../drizzle/', import.meta.url));
	const [command, ...extra] = process.argv.slice(2);
	if (extra.length || !['backup', 'export', 'restore'].includes(command))
		throw new Error('Usage: node scripts/maintenance.ts backup|export|restore');
	if (command === 'restore') {
		if (process.stdin.isTTY) throw new Error('Redirect a SQLite backup to stdin');
		await restoreBackup(process.stdin, filename, migrations);
		console.log('Restore verified. Sign in again.');
	} else {
		const { db, sqlite } = openDatabase(filename, { readonly: true, fileMustExist: true });
		try {
			if (command === 'backup') console.log(await createBackup(sqlite, dirname(filename)));
			else {
				if (pendingMigrations(sqlite, migrations))
					throw new Error('Export requires the matching schema');
				console.log(JSON.stringify(exportData(db), null, 2));
			}
		} finally {
			sqlite.close();
		}
	}
} catch (error) {
	console.error('Maintenance failed:', error instanceof Error ? error.message : 'Unknown error');
	process.exitCode = 1;
}
