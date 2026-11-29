import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.ts';

export function openDatabase(filename: string, options?: Database.Options) {
	const sqlite = new Database(filename, options);
	try {
		sqlite.pragma('foreign_keys = ON');
		return { sqlite, db: drizzle(sqlite, { schema }) };
	} catch (error) {
		sqlite.close();
		throw error;
	}
}
