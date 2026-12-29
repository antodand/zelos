<script lang="ts">
	import type { Snippet } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { submissionId } from '../lib/submission';
	import { removeLegacyArchive } from '../lib/legacy-storage';
	let submitting = false;
	function offline() {
		document.body.hidden = true;
		const unconfirmed =
			submitting || !!document.querySelector('main[aria-busy="true"] form[method="POST"]');
		location.replace(unconfirmed ? '/connection?unconfirmed=1' : '/connection');
	}
	function protectedPage() {
		return (
			['/', '/insight', '/activities', '/settings'].includes(location.pathname) ||
			location.pathname.startsWith('/activities/')
		);
	}
	let checking = false;
	async function refresh() {
		if (submitting || checking || document.hidden || !protectedPage()) return;
		checking = true;
		try {
			const response = await fetch('/health', {
				cache: 'no-store',
				signal: AbortSignal.timeout(5000)
			});
			if (!response.ok || (await response.text()).trim() !== '{"status":"ok"}') offline();
		} catch {
			offline();
		} finally {
			checking = false;
		}
	}
	afterNavigate(() => {
		void refresh();
	});
	onMount(() => {
		void removeLegacyArchive().catch(() => {
			/* Retry cleanup on the next launch. */
		});
		const checkConnection = () => void refresh();
		const timer = setInterval(checkConnection, 15000);
		function disconnected() {
			if (protectedPage()) offline();
		}
		function invalidated(e: StorageEvent) {
			if (protectedPage() && e.key === 'zelos-signout') {
				document.body.hidden = true;
				location.replace('/login?reauth=1');
			}
		}
		function restored(e: PageTransitionEvent) {
			if (e.persisted && protectedPage()) location.reload();
		}
		function identifySubmission(event: FormDataEvent) {
			if (
				protectedPage() &&
				event.target instanceof HTMLFormElement &&
				event.target.method.toLowerCase() === 'post'
			) {
				event.formData.set('submission', submissionId());
			}
		}
		function trackNavigation(event: SubmitEvent) {
			if (
				!event.defaultPrevented &&
				protectedPage() &&
				event.target instanceof HTMLFormElement &&
				event.target.method.toLowerCase() === 'post'
			)
				submitting = true;
		}
		window.addEventListener('submit', trackNavigation);
		document.addEventListener('formdata', identifySubmission, true);
		window.addEventListener('pageshow', restored);
		window.addEventListener('storage', invalidated);
		window.addEventListener('offline', disconnected);
		window.addEventListener('focus', checkConnection);
		return () => {
			clearInterval(timer);
			window.removeEventListener('submit', trackNavigation);
			document.removeEventListener('formdata', identifySubmission, true);
			window.removeEventListener('pageshow', restored);
			window.removeEventListener('storage', invalidated);
			window.removeEventListener('offline', disconnected);
			window.removeEventListener('focus', checkConnection);
		};
	});
	let { children }: { children: Snippet } = $props();
</script>

{@render children()}

<style>
	:global(dialog::backdrop) {
		background: rgb(0 0 0 / 78%);
	}
	:global(.dialog-heading h2) {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		margin: 0;
	}
	:global(.dialog-heading h2 > svg) {
		flex: none;
	}
	:global(.dialog-heading .dialog-close) {
		display: grid;
		place-items: center;
		flex: 0 0 var(--control-size);
		width: var(--control-size);
		height: var(--control-size);
		padding: 0;
	}

	:global(:root) {
		color-scheme: light;
		--background: #f9f9f7;
		--radius: 8px;
		--outline-soft: color-mix(in srgb, var(--line), transparent 50%);
		--danger: light-dark(#ba1a1a, #ffb4ab);
		--space-1: 4px;
		--space-2: 8px;
		--space-3: 12px;
		--space-4: 16px;
		--space-6: 24px;
		--space-8: 32px;
		--page-title-gap: 40px;
		--control-size: 44px;
		--chip-size: 36px;
		--activity-control-width: 24px;
		--field-surface: color-mix(in srgb, var(--surface), var(--text) 6%);
		--focus-surface: color-mix(in srgb, var(--surface), var(--text) 32%);
		--hover-surface: color-mix(in srgb, var(--surface), var(--text) 16%);
		--surface: #eeeeec;
		--text: #1a1c1b;
		--border: #6d7b6b;
		--line: #bccbb8;
		--accent: #006e2a;
	}
	:global(:root[data-theme='dark']),
	:global(:root[data-theme='oled']) {
		color-scheme: dark;
		--background: #1a1c1b;
		--surface: #272a28;
		--text: #e2e3e0;
		--border: #bccbb8;
		--line: #3d4a3c;
		--accent: #5bf17b;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme])) {
			color-scheme: dark;
			--background: #1a1c1b;
			--surface: #272a28;
			--text: #e2e3e0;
			--border: #bccbb8;
			--line: #3d4a3c;
			--accent: #5bf17b;
		}
	}
	:global(:root[data-theme='oled']) {
		--background: #000;
		--surface: #101010;
	}
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme])[data-system-dark='oled']) {
			--background: #000;
			--surface: #101010;
		}
	}
	@media (pointer: coarse) {
		:global(:root) {
			--activity-control-width: var(--control-size);
		}
	}
	:global(.activity-filters) {
		margin-block-end: var(--space-4);
	}
	:global(.button-link) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: var(--control-size);
		padding: 0.45rem 0.65rem;
	}
	:global(input[type='checkbox']) {
		appearance: none;
		display: inline-grid;
		place-content: center;
		width: 1.35rem;
		height: 1.35rem;
		padding: 0;
		flex: none;
		border: 2px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
	}
	:global(input[type='checkbox']:checked::after) {
		content: '';
		width: 0.6rem;
		height: 0.35rem;
		border: solid currentColor;
		border-width: 0 0 1.5px 1.5px;
		transform: translateY(-0.05rem) rotate(-45deg);
	}

	@font-face {
		font-family: 'JetBrains Mono';
		src: url('../lib/fonts/jetbrains-mono-latin-wght-normal.woff2') format('woff2');
		font-weight: 100 800;
		font-style: normal;
		font-display: swap;
	}
	:global(*),
	:global(*::before),
	:global(*::after) {
		box-sizing: border-box;
	}
	@media (max-width: 600px) {
		:global(:root) {
			--page-title-gap: var(--space-8);
		}
	}
	:global(h1) {
		margin-block: 0 var(--page-title-gap);
		font-size: clamp(1.65rem, 5vw, 2.1rem);
		letter-spacing: -0.055em;
		line-height: 1.2;
	}
	:global(.tracker-heading) {
		min-block-size: var(--control-size);
	}
	:global(.tracker-page > .compact-pills:not(.new-activity)) {
		margin-block-start: 0;
	}
	:global(h2) {
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	:global(input:not([type='checkbox'])),
	:global(select) {
		width: 100%;
		min-height: var(--control-size);
		border: 0;
		border-radius: var(--radius);
		background: var(--field-surface);
		color: inherit;
	}
	:global(button) {
		min-height: var(--control-size);
	}
	:global(fieldset) {
		border: 0;
		border-radius: var(--radius);
		padding: 1rem;
	}
	:global(fieldset label) {
		display: flex;
		align-items: center;
		min-height: var(--control-size);
	}
	:global(.pills) {
		display: flex;
		gap: var(--space-3);
		flex-wrap: wrap;
	}
	:global(.pills a) {
		display: inline-flex;
		align-items: center;
		min-height: var(--control-size);
		padding: 0.45rem 1rem;
		border: 0;
		border-radius: var(--radius);
		background: var(--surface);
		text-decoration: none;
	}
	:global(a[aria-current='date']),
	:global(.row-action[aria-pressed='true']),
	:global(input[type='checkbox']:checked) {
		background: var(--hover-surface);
	}
	:global(.compact-pills :is(a, button)) {
		min-height: var(--chip-size);
		padding: 0.2rem 0.65rem;
		font-weight: 400;
	}
	:global(button.primary) {
		background: var(--accent);
		color: var(--background);
		font-weight: 600;
	}

	:global(html) {
		scrollbar-gutter: stable;
		font-family: 'JetBrains Mono', ui-monospace, monospace;
		line-height: 1.5;
	}
	:global(body:has(.tracker-nav) main) {
		max-inline-size: 50rem;
	}
	:global(dialog) {
		font-family: inherit;
	}
	:global(.nav-control[aria-current='page']),
	:global(.pills a[aria-current='page']),
	:global(.icon-grid button[aria-pressed='true']) {
		box-shadow: inset 0 0 0 2px var(--accent);
	}
	:global(main) {
		max-inline-size: 40rem;
		margin: 3rem auto;
		padding-inline: 1rem;
	}
	:global(form),
	:global(label) {
		display: grid;
		gap: var(--space-3);
	}
	:global(input),
	:global(button) {
		font: inherit;
		padding: var(--space-3);
		min-inline-size: 0;
	}
	:global(form p) {
		margin: 0;
	}

	:global(body) {
		margin: 0;
		background: var(--background);
		color: var(--text);
	}
	:global(a) {
		color: inherit;
		text-decoration: none;
	}
	:global(button),
	:global(.button-link) {
		border: 0;
		border-radius: var(--radius);
		background: var(--field-surface);
		color: inherit;
	}
	:global(select) {
		font: inherit;
		padding: 0.6rem;
	}
	@media (hover: hover) {
		:global(button:enabled:hover),
		:global(button[aria-pressed]:enabled:hover),
		:global(.button-link:hover),
		:global(.pills a:hover),
		:global(.pills a[aria-current='page']:hover),
		:global(summary:hover),
		:global(.hover-control:hover) {
			background: var(--hover-surface);
		}
	}
	:global(:focus-visible) {
		outline: none;
	}
	:global(:is(a, button, input, select, summary):focus-visible:not(:disabled)) {
		background: var(--focus-surface);
	}
	:global(.date-heading) {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		gap: var(--space-2);
	}
	:global(.date-controls) {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		justify-self: end;
	}
	@media (max-width: 720px), (max-width: 950px) and (pointer: coarse) {
		:global(main:has(.date-heading)) {
			padding-bottom: 64px;
		}
		:global(main:has(.date-controls[data-view='week'])) {
			padding-bottom: 88px;
		}
		:global(.date-controls) {
			position: fixed;
			z-index: 1;
			inset: auto 0 calc(var(--nav-size) + env(safe-area-inset-bottom));
			justify-self: stretch;
			justify-content: space-between;
			align-items: center;
			padding: 8px 16px;
			background: var(--background);
			border-block: 1px solid var(--line);
		}
	}
	:global(.date-controls > :is(a, button, input[type='date'])) {
		box-sizing: border-box;
		block-size: var(--control-size);
		padding: 8px;
		border: 0;
		border-radius: var(--radius);
		background: transparent;
	}
	:global(.date-controls > :is(a, button)) {
		display: grid;
		place-items: center;
		inline-size: var(--control-size);
	}
	@media (hover: hover) and (pointer: fine) {
		:global(.date-controls > :is(a, button:enabled, input[type='date']):hover) {
			background: var(--hover-surface);
		}
	}
	:global(.date-controls > :is(a, button, input[type='date']):focus-visible) {
		outline: 2px solid currentColor;
		outline-offset: -2px;
	}
	@media (forced-colors: active) {
		:global(:focus-visible) {
			outline: 2px solid Highlight;
		}
	}
	:global(button:disabled) {
		background: transparent;
		color: color-mix(in srgb, var(--text), var(--surface) 55%);
	}
	:global(button:enabled) {
		cursor: pointer;
	}
	:global(p a:not(.button-link)) {
		font-weight: 650;
	}
</style>
