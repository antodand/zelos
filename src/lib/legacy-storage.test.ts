import { expect, test, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { removeLegacyArchive } from './legacy-storage';
test('cleanup removes only the former Zelos archive and numbered shell caches once', async () => {
	const db = new IDBFactory();
	const values = new Map<string, string>();
	const deleted: string[] = [];
	vi.stubGlobal('indexedDB', db);
	vi.stubGlobal('window', globalThis);
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => values.get(k),
		setItem: (k: string, v: string) => values.set(k, v),
		removeItem: (k: string) => values.delete(k)
	});
	vi.stubGlobal('caches', {
		keys: () => Promise.resolve(['zelos-shell-123', 'zelos-shell-other', 'maps']),
		delete: (k: string) => {
			deleted.push(k);
			return Promise.resolve(true);
		}
	});
	try {
		for (const key of ['zelos-offline', 'maps'])
			await new Promise<void>((resolve) => {
				const r = db.open(key);
				r.onsuccess = () => {
					r.result.close();
					resolve();
				};
			});
		await removeLegacyArchive();
		await removeLegacyArchive();
		expect(deleted).toEqual(['zelos-shell-123']);
		expect((await db.databases()).map((x) => x.name)).toEqual(['maps']);
	} finally {
		vi.unstubAllGlobals();
	}
});
