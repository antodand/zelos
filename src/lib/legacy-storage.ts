import { legacyCache } from './legacy-cache';
export async function removeLegacyArchive() {
	const marker = 'zelos-online-only-v1';
	if (localStorage.getItem(marker)) return;
	// Tell any older open readers to discard their in-memory copy.
	localStorage.setItem('zelos-forgotten', '1');
	const erase = () =>
		new Promise<void>((resolve, reject) => {
			const request = indexedDB.deleteDatabase('zelos-offline');
			request.onsuccess = () => resolve();
			request.onerror = () => reject(request.error ?? Error('Archive cleanup failed.'));
		});
	// Older versions serialize snapshot writes under this lock. Drain an in-flight write first.
	if (navigator.locks) await navigator.locks.request('zelos-snapshot', erase);
	else await erase();
	if ('caches' in window)
		await Promise.all((await caches.keys()).filter(legacyCache).map((name) => caches.delete(name)));
	for (const key of ['zelos-forgotten', 'zelos-offline-identity', 'zelos-offline-cleared'])
		localStorage.removeItem(key);
	localStorage.setItem(marker, '1');
}
