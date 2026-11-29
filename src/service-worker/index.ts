import { self } from '$app/service-worker';
import { connectionPage } from '../lib/connection';
import { legacyCache } from '../lib/legacy-cache';
self.addEventListener('install', (event) => {
	event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			await self.clients.claim();
			await Promise.all(
				(await caches.keys()).filter(legacyCache).map((name) => caches.delete(name))
			);
		})()
	);
});
self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.mode !== 'navigate' || new URL(request.url).origin !== self.location.origin) return;
	const uncertain = request.method === 'POST';
	if (!uncertain && request.method !== 'GET') return;
	const fallback = () =>
		new URL(request.url).pathname === '/connection'
			? connectionPage(new URL(request.url).searchParams.has('unconfirmed'))
			: Response.redirect(
					new URL(uncertain ? '/connection?unconfirmed=1' : '/connection', self.location.origin),
					303
				);
	event.respondWith(
		fetch(request)
			.then((response) => (response.status >= 502 ? fallback() : response))
			.catch(fallback)
	);
});
