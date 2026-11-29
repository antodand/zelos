import { isIP, SocketAddress } from 'node:net';
import { error, type RequestEvent } from '@sveltejs/kit';

export const cookieName = 'zelos_session';

export function cookieOptions(url: URL) {
	return { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: url.protocol === 'https:' };
}

export function sameOrigin({ request, url }: RequestEvent) {
	if (request.headers.get('origin') !== url.origin) error(403, 'Origin is not allowed.');
}

export function field(form: FormData, name: string) {
	const value = form.get(name);
	return typeof value === 'string' ? value : '';
}

export const validUsername = (name: string) => /^[A-Za-z0-9._-]{3,32}$/.test(name);
export function validPassword(password: string) {
	const length = Array.from(password).length;
	return length >= 12 && length <= 128;
}

const windowMs = 10 * 60 * 1000;
const buckets = { setup: new Map<string, Bucket>(), login: new Map<string, Bucket>() };
const maxClients = 1024;
type Bucket = { count: number; until: number };

function ipAddress(value: string) {
	const family = isIP(value);
	if (family === 4) return value;
	if (family !== 6 || value.includes('%')) return undefined;
	const normalized = new SocketAddress({ address: value, family: 'ipv6' }).address;
	return normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;
}

function clientAddress(event: RequestEvent) {
	const peer = ipAddress(event.getClientAddress());
	const proxy = ipAddress(process.env.ZELOS_TRUSTED_PROXY_IP ?? '');
	if (peer && peer === proxy) {
		const address = ipAddress(event.request.headers.get('x-zelos-client-ip') ?? '');
		if (!address) error(400, 'Missing or invalid proxy client address.');
		return address;
	}
	return peer ?? 'unknown';
}
let active = 0;

function limited(event: RequestEvent, seconds: number): never {
	event.setHeaders({ 'retry-after': String(seconds) });
	error(429, 'Too many attempts. Try again later.');
}

export function attempt(event: RequestEvent, kind: keyof typeof buckets) {
	sameOrigin(event);
	const now = Date.now();
	const address = clientAddress(event);
	const clients = buckets[kind];
	let bucket = clients.get(address);
	if (!bucket || now >= bucket.until) {
		for (const [key, entry] of clients) {
			if (now >= entry.until) clients.delete(key);
		}
		if (clients.size >= maxClients) limited(event, Math.ceil(windowMs / 1000));
		bucket = { count: 0, until: now + windowMs };
		clients.set(address, bucket);
	}
	if (bucket.count >= 10) limited(event, Math.ceil((bucket.until - now) / 1000));
	bucket.count++;
}

export async function guardedHash<T>(event: RequestEvent, run: () => Promise<T>) {
	if (active >= 2) limited(event, 1);
	active++;
	try {
		return await run();
	} finally {
		active--;
	}
}
