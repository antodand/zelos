import type { RequestEvent } from '@sveltejs/kit';
import { expect, test, vi } from 'vitest';
import { attempt, guardedHash } from './http';

test('rejects a third simultaneous hash and releases the slot after completion', async () => {
	const setHeaders = vi.fn();
	const event = { setHeaders } as unknown as RequestEvent;
	const gate = Promise.withResolvers<void>();
	const first = guardedHash(event, () => gate.promise);
	const second = guardedHash(event, () => gate.promise);
	const blocked = vi.fn(() => Promise.resolve());
	await expect(guardedHash(event, blocked)).rejects.toMatchObject({ status: 429 });
	expect(blocked).not.toHaveBeenCalled();
	expect(setHeaders).toHaveBeenCalledWith({ 'retry-after': '1' });
	gate.resolve();
	await Promise.all([first, second]);
	await expect(guardedHash(event, blocked)).resolves.toBeUndefined();
});

function requestFrom(peer: string, forwarded: string, origin = 'https://zelos.example.lan') {
	const url = new URL('https://zelos.example.lan/login');
	return {
		url,
		request: new Request(url, { headers: { origin, 'x-zelos-client-ip': forwarded } }),
		getClientAddress: () => peer,
		setHeaders: vi.fn()
	} as unknown as RequestEvent;
}

test('isolates login budgets and ignores forwarded addresses from untrusted peers', () => {
	const peer = '192.0.2.10';
	for (let i = 0; i < 10; i++) attempt(requestFrom(peer, '192.0.2.20'), 'login');
	const blocked = requestFrom(peer, '192.0.2.21');
	expect(() => attempt(blocked, 'login')).toThrow(expect.objectContaining({ status: 429 }));
	expect(() => attempt(requestFrom('192.0.2.11', '192.0.2.20'), 'login')).not.toThrow();
	expect(() => attempt(requestFrom(peer, '192.0.2.20'), 'setup')).not.toThrow();
});

test('accepts a single valid client address only from the configured proxy peer', () => {
	vi.stubEnv('ZELOS_TRUSTED_PROXY_IP', '192.0.2.30');
	try {
		const peer = '::ffff:192.0.2.30';
		for (let i = 0; i < 10; i++) attempt(requestFrom(peer, '192.0.2.40'), 'login');
		expect(() => attempt(requestFrom(peer, '192.0.2.40'), 'login')).toThrow(
			expect.objectContaining({ status: 429 })
		);
		expect(() => attempt(requestFrom(peer, '192.0.2.41'), 'login')).not.toThrow();
		expect(() => attempt(requestFrom(peer, '192.0.2.42, 192.0.2.43'), 'login')).toThrow(
			expect.objectContaining({ status: 400 })
		);
		expect(() =>
			attempt(requestFrom(peer, '192.0.2.41', 'https://other.example'), 'login')
		).toThrow(expect.objectContaining({ status: 403 }));
	} finally {
		vi.unstubAllEnvs();
	}
});
