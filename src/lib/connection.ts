import fontUrl from './fonts/jetbrains-mono-latin-wght-normal.woff2?inline';

// Public document, also rendered by the worker when the server cannot respond.
export function connectionPage(uncertain: boolean) {
	return new Response(
		`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Reconnect · Zelos</title><style>@font-face{font-family:"JetBrains Mono";src:url("${fontUrl}") format("woff2");font-weight:100 800}:root{color-scheme:light dark;font:1rem/1.6 "JetBrains Mono",monospace}main{max-width:32rem;margin:15vh auto;padding:1rem}h1{margin-block-end:32px}@media(max-width:600px){h1{margin-block-end:24px}}</style><main><h1>Reconnect to the LAN</h1><p>Zelos needs a connection to your home server.</p>${uncertain ? '<p role="alert">Save unconfirmed. Check the server before submitting again.</p>' : ''}<a href="/">Reconnect</a></main></html>`,
		{
			headers: {
				'content-type': 'text/html; charset=utf-8',
				'cache-control': 'no-store',
				'content-security-policy':
					"default-src 'none'; style-src 'unsafe-inline'; font-src data:; frame-ancestors 'none'; base-uri 'none'",
				'x-frame-options': 'DENY'
			}
		}
	);
}
