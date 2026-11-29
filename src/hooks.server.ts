import type { Handle } from '@sveltejs/kit/hooks';

const canonicalHost = process.env.ORIGIN ? new URL(process.env.ORIGIN).host : undefined;

function securityHeaders(existing?: HeadersInit) {
	const headers = new Headers(existing);
	headers.append('Content-Security-Policy', "frame-ancestors 'none'");
	headers.set('X-Frame-Options', 'DENY');
	return headers;
}

export const handle: Handle = async ({ event, resolve }) => {
	const { pathname, searchParams } = event.url;
	// adapter-node builds event.url from the fixed ORIGIN. Compare the actual Host separately.
	if (
		canonicalHost &&
		pathname !== '/health' &&
		event.request.headers.get('host')?.toLowerCase() !== canonicalHost
	) {
		return new Response('Use the configured Zelos address.', {
			status: 421,
			headers: securityHeaders({ 'cache-control': 'no-store' })
		});
	}
	const activityRoute = pathname === '/activities' || pathname.startsWith('/activities/');
	const legacyRoute = pathname === '/attivita' || pathname.startsWith('/attivita/');
	if (['GET', 'HEAD'].includes(event.request.method) && (legacyRoute || activityRoute)) {
		const path = pathname
			.replace(/^\/attivita(?=\/|$)/, '/activities')
			.replace(/^\/activities\/nuova(?=\/|$)/, '/activities/new');
		const query = new URLSearchParams(searchParams);
		if (query.get('tab') === 'archiviate') query.set('tab', 'archived');
		if (path !== pathname || query.toString() !== searchParams.toString()) {
			const search = query.toString();
			return new Response(null, {
				status: 308,
				headers: securityHeaders({
					location: search ? path + '?' + search : path,
					'cache-control': 'no-store'
				})
			});
		}
	}
	const response = await resolve(event);
	const headers = securityHeaders(response.headers);
	headers.set('cache-control', 'no-store');
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};

export function handleError({ status }: { status: number }) {
	console.error('Zelos request failed', status);
	return { message: 'Unable to complete the request.' };
}
