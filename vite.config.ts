import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter(),
			version: process.env.ZELOS_BUILD_VERSION ? { name: process.env.ZELOS_BUILD_VERSION } : {}
		})
	],
	server: { host: '0.0.0.0', port: 5173, strictPort: true },
	test: {
		environment: 'node',
		expect: { requireAssertions: true }
	}
});
