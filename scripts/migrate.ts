import { validOrigin } from '../src/lib/server/origin.ts';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateDatabase } from '../src/lib/server/db/migrations.ts';

try {
	const origin = process.env.ORIGIN;
	if ((origin !== undefined || process.env.NODE_ENV === 'production') && !validOrigin(origin)) {
		throw new Error(
			'Set ZELOS_ORIGIN to a canonical HTTPS origin or HTTP on a private LAN IP or loopback'
		);
	}
	const filename = process.env.ZELOS_DB_PATH ?? '/app/data/zelos.sqlite';
	if (!isAbsolute(filename)) throw new Error('ZELOS_DB_PATH must be an absolute file path');
	const migrations = fileURLToPath(new URL('../drizzle/', import.meta.url));
	await migrateDatabase(filename, migrations);
	console.log('SQLite schema ready');
} catch (error) {
	console.error('SQLite startup failed:', error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
