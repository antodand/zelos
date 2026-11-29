<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';
	let day = $state('/');
	const themes = { system: 'System', light: 'Light', dark: 'Dark' } as const;
	type Theme = keyof typeof themes;
	const options = ['system', 'light', 'dark'] as const;
	let theme = $state<Theme>('system');
	let menuOpen = $state(false);
	let menuToggle: HTMLButtonElement;
	let controls: HTMLDivElement;
	function applyTheme(choice: Theme) {
		theme = choice;
		menuOpen = false;
		menuToggle.focus();
		if (theme === 'system') delete document.documentElement.dataset.theme;
		else document.documentElement.dataset.theme = theme;
		try {
			localStorage.setItem('zelos-theme', theme);
		} catch {
			// The selection still applies to the current page.
		}
	}
	onMount(() => {
		const preference = document.documentElement.dataset.theme;
		theme = preference === 'light' || preference === 'dark' ? preference : 'system';
		day = sessionStorage.getItem('zelos-day') ?? '/';
	});
</script>

<svelte:window
	onclick={(event: MouseEvent) => {
		if (menuOpen && event.target instanceof Node && !controls.contains(event.target))
			menuOpen = false;
	}}
	onkeydowncapture={(event: KeyboardEvent) => {
		if (event.key === 'Escape' && menuOpen) {
			event.preventDefault();
			menuOpen = false;
			menuToggle.focus();
		}
	}}
/>

<nav class="tracker-nav" aria-label="Main navigation">
	<div class="destinations">
		<a
			class="nav-control hover-control"
			href={resolve(day.startsWith('/?') ? `/?${day.slice(2)}` : '/')}
			aria-label="Daily log"
			title="Daily log"
			aria-current={page.url.pathname === '/' ? 'page' : undefined}
		>
			<Icon name="daily" />
		</a>
		<a
			class="nav-control hover-control"
			href={resolve('/insight')}
			aria-label="Insight"
			title="Insight"
			aria-current={page.url.pathname === '/insight' ? 'page' : undefined}
			data-sveltekit-preload-data="off"
		>
			<Icon name="insight" />
		</a>
		<a
			class="nav-control hover-control"
			href={resolve('/activities')}
			aria-label="Activities"
			title="Activities"
			aria-current={page.url.pathname.startsWith('/activities') ? 'page' : undefined}
		>
			<Icon name="activities" />
		</a>
	</div>
	<div class="controls" bind:this={controls}>
		<button
			class="nav-control menu-toggle"
			type="button"
			bind:this={menuToggle}
			aria-expanded={menuOpen}
			aria-controls="navigation-actions"
			onclick={() => (menuOpen = !menuOpen)}
		>
			<span class="theme-toggle" title={'Color theme: ' + themes[theme]}>
				<Icon name={theme} />
				<span class="visually-hidden">Color theme: {themes[theme]}</span>
			</span>
			<span class="more-toggle">
				<Icon name="more" />
				<span class="visually-hidden">More</span>
			</span>
		</button>
		<div id="navigation-actions" class="account-actions" class:open={menuOpen}>
			<div class="theme-options" role="group" aria-label="Color theme" hidden={!menuOpen}>
				{#each options as choice (choice)}
					<button
						class="nav-control"
						type="button"
						aria-label={themes[choice]}
						title={themes[choice]}
						aria-pressed={theme === choice}
						onclick={() => applyTheme(choice)}
					>
						<Icon name={choice} />
						<span class="action-label">{themes[choice]}</span>
					</button>
				{/each}
			</div>
			<form
				method="POST"
				action={resolve('/logout')}
				onsubmit={() => {
					localStorage.setItem('zelos-signout', String(Date.now()));
				}}
			>
				<button class="nav-control sign-out" aria-label="Sign out" title="Sign out">
					<Icon name="logout" />
					<span class="action-label">Sign out</span>
				</button>
			</form>
		</div>
	</div>
</nav>

<style>
	:global(body:has(.tracker-nav)) {
		--nav-size: calc(var(--control-size) + var(--space-4));
		padding-inline-start: var(--nav-size);
	}
	nav {
		position: fixed;
		inset-block: 0;
		inset-inline-start: 0;
		z-index: 2;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		align-items: center;
		inline-size: var(--nav-size);
		padding: var(--space-2);
		background: var(--surface);
	}
	.destinations,
	.controls {
		display: grid;
		gap: var(--space-1);
	}
	.controls {
		position: relative;
	}
	.nav-control {
		display: grid;
		place-items: center;
		inline-size: var(--control-size);
		block-size: var(--control-size);
		padding: 0;
		border-radius: var(--radius);
	}
	.theme-toggle {
		display: grid;
		place-items: center;
		inline-size: 100%;
		block-size: 100%;
	}
	.more-toggle,
	.action-label,
	.theme-options[hidden] {
		display: none;
	}
	.theme-options {
		position: absolute;
		inset-inline-start: calc(100% + var(--space-3));
		inset-block-end: 0;
		display: grid;
		gap: var(--space-1);
		padding: var(--space-2);
		background: var(--surface);
		box-shadow: 0 4px 16px #0003;
		border-radius: var(--radius);
	}
	.visually-hidden {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (max-width: 720px), (max-width: 950px) and (pointer: coarse) {
		:global(body:has(.tracker-nav)) {
			padding-inline-start: 0;
			padding-block-end: calc(var(--nav-size) + env(safe-area-inset-bottom));
		}
		nav {
			inset: auto 0 0;
			inline-size: auto;
			display: grid;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			justify-items: center;
			padding-block-end: calc(var(--space-2) + env(safe-area-inset-bottom));
		}
		.destinations {
			display: contents;
		}
		.controls,
		.theme-options {
			position: static;
		}
		.theme-toggle,
		.account-actions:not(.open) {
			display: none;
		}
		.more-toggle {
			display: grid;
			place-items: center;
		}
		.account-actions {
			position: absolute;
			inset-inline-end: var(--space-2);
			inset-block-end: calc(100% + var(--space-2));
			display: grid;
			gap: var(--space-1);
			padding: var(--space-2);
			border-radius: var(--radius);
			background: var(--surface);
			box-shadow: 0 4px 16px #0003;
		}
		.theme-options {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			padding: 0;
			box-shadow: none;
		}
		.account-actions .nav-control {
			inline-size: auto;
			block-size: auto;
			gap: var(--space-1);
			padding: var(--space-2);
			font-size: 0.8rem;
		}
		.action-label {
			display: inline;
		}
		.account-actions .sign-out {
			display: flex;
			justify-content: flex-start;
			gap: var(--space-2);
		}
	}
</style>
