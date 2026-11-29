import { expect, test } from 'vitest';
import { validOrigin } from './origin';
import { submissionId } from '../submission';

test('accepts exact private IP HTTP and HTTPS origins', () => {
	for (const origin of [
		'http://10.0.1.4:3000',
		'http://172.16.0.1',
		'http://172.31.255.255',
		'http://192.168.0.1',
		'http://192.168.0.1:80',
		'http://127.0.0.1:5173',
		'http://localhost',
		'http://[::1]',
		'http://[fd12::1]:3000',
		'https://zelos.example.com'
	])
		expect(validOrigin(origin)).toBe(true);
});

test('rejects missing, ambiguous and non-private HTTP origins', () => {
	for (const origin of [
		undefined,
		'',
		'null',
		'http://0.0.0.0',
		'http://[::]',
		'https://*.example.com',
		'http://172.15.1.1',
		'http://172.32.0.1',
		'http://8.8.8.8',
		'http://example.com',
		'http://[::ffff:10.0.0.1]',
		'https://zelos.example.com/',
		'https://user@zelos.example.com',
		'https://zelos.example.com?q',
		'https://zelos.example.com#fragment',
		'ftp://10.0.0.1',
		'http://0x7f000001'
	])
		expect(validOrigin(origin)).toBe(false);
});

test('submissions have distinct UUIDv4 receipts', () => {
	const first = submissionId();
	expect(first).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
	expect(submissionId()).not.toBe(first);
});
