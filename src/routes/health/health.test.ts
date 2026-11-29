import { expect, test } from 'vitest';
import { GET } from './+server';

test('GET /health returns only the process status and prevents caching', async () => {
	const response = GET();

	expect(response.status).toBe(200);
	expect(response.headers.get('content-type')).toMatch(/^application\/json\b/);
	expect(response.headers.get('cache-control')).toBe('no-store');
	expect(await response.json()).toEqual({ status: 'ok' });
});
