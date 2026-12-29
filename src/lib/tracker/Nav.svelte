<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';
	let savedFilter = $state('all');
	const homeFilter = $derived(
		page.url.pathname === '/' ? page.url.searchParams.get('filter') : savedFilter
	);
	onMount(() => {
		savedFilter = sessionStorage.getItem('zelos-day-filter') ?? 'all';
	});
</script>

<nav class="tracker-nav" aria-label="Main navigation">
	<div class="destinations">
		<a
			class="nav-control hover-control"
			href={resolve(
				homeFilter === 'done' || homeFilter === 'pending' ? `/?filter=${homeFilter}` : '/'
			)}
			aria-label="Daily log"
			title="Daily log"
			aria-current={page.url.pathname === '/' ? 'page' : undefined}
		>
			<Icon name="daily" /><span>Daily</span>
		</a>
		<a
			class="nav-control hover-control"
			href={resolve('/insight')}
			aria-label="Insight"
			title="Insight"
			aria-current={page.url.pathname === '/insight' ? 'page' : undefined}
			data-sveltekit-preload-data="off"
		>
			<Icon name="insight" /><span>Insight</span>
		</a>
		<a
			class="nav-control hover-control"
			href={resolve('/activities')}
			aria-label="Manage activities"
			title="Manage activities"
			aria-current={page.url.pathname.startsWith('/activities') ? 'page' : undefined}
		>
			<Icon name="activities" /><span>Manage</span>
		</a>
	</div>
	<a
		class="nav-control hover-control"
		href={resolve('/settings')}
		aria-label="Settings"
		title="Settings"
		aria-current={page.url.pathname === '/settings' ? 'page' : undefined}
	>
		<Icon name="more" /><span>Settings</span>
	</a>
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
	nav {
		border-inline-end: 1px solid var(--outline-soft);
	}
	.destinations {
		display: grid;
		gap: var(--space-1);
	}
	.nav-control {
		display: grid;
		place-items: center;
		inline-size: var(--control-size);
		block-size: var(--control-size);
		padding: 0;
		border-radius: var(--radius);
	}
	.nav-control span {
		display: none;
	}
	@media (max-width: 720px), (max-width: 950px) and (pointer: coarse) {
		:global(body:has(.tracker-nav)) {
			--nav-size: calc(56px + var(--space-4) + 1px);
			padding-inline-start: 0;
			padding-block-end: calc(var(--nav-size) + env(safe-area-inset-bottom));
		}
		nav {
			inset: auto 0 0;
			border-inline-end: 0;
			border-block-start: 1px solid var(--outline-soft);
			inline-size: auto;
			display: grid;
			grid-template-columns: repeat(4, minmax(0, 1fr));
			column-gap: var(--space-2);
			justify-items: center;
			padding-block-end: calc(var(--space-2) + env(safe-area-inset-bottom));
		}
		.nav-control {
			inline-size: 100%;
			block-size: 56px;
			align-content: center;
			gap: var(--space-1);
		}
		.nav-control span {
			display: block;
			font-size: 0.75rem;
			line-height: 1.2;
		}
		.destinations {
			display: contents;
		}
	}
</style>
