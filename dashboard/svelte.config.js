import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	preprocess: vitePreprocess(),
	kit: {
		adapter: adapter(),
		// The game client sends telemetry (page views, game events) as
		// text/plain POSTs so it works with navigator.sendBeacon and from any
		// origin without a CORS preflight. SvelteKit's built-in CSRF check
		// 403s cross-origin text/plain POSTs unless the origin is trusted
		// here, so every origin that serves the game must be listed.
		csrf: {
			trustedOrigins: [
				'http://localhost:3000',
				'http://127.0.0.1:3000',
				'http://localhost:5173',
				'https://hockey-air.onrender.com'
			]
		}
	}
};

export default config;
