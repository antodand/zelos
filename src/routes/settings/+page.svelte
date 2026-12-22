<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import Icon from '../../lib/tracker/Icon.svelte';
	import Nav from '../../lib/tracker/Nav.svelte';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	let theme = $state('system'),
		busy = $state(false),
		reset = $state<'stats' | 'all' | null>(null),
		preview = $derived(form?.preview);
	const themes = { system: 'System', light: 'Light', dark: 'Dark', oled: 'OLED' };
	let fileInput: HTMLInputElement;
	let darkVariant = $state('dark');
	onMount(() => {
		theme = document.documentElement.dataset.theme ?? 'system';
		darkVariant = document.documentElement.dataset.systemDark ?? 'dark';
	});
	function chooseSystem(variant: string) {
		darkVariant = variant;
		document.documentElement.dataset.systemDark = variant;
		try {
			localStorage.setItem('zelos-system-dark', variant);
		} catch {
			/* Use for this page. */
		}
	}
	function apply(choice: string) {
		theme = choice;
		if (theme === 'system') delete document.documentElement.dataset.theme;
		else document.documentElement.dataset.theme = theme;
		try {
			localStorage.setItem('zelos-theme', theme);
		} catch {
			/* Apply for this page. */
		}
	}
</script>

<svelte:head><title>Settings · Zelos</title></svelte:head>
<Nav />
<main>
	<h1>Settings</h1>
	<section>
		<h2><label for="theme">Theme</label></h2>
		<div class="theme-field">
			<span aria-hidden="true"><Icon name={theme} /></span>
			<select id="theme" value={theme} onchange={({ currentTarget }) => apply(currentTarget.value)}>
				{#each Object.entries(themes) as [key, label] (key)}<option value={key}>
						{label}
					</option>{/each}
			</select>
		</div>
		{#if theme === 'system'}
			<label class="variant" for="dark-variant">Dark theme for System</label>
			<div class="theme-field">
				<span aria-hidden="true"><Icon name={darkVariant} /></span>
				<select
					id="dark-variant"
					value={darkVariant}
					onchange={({ currentTarget }) => chooseSystem(currentTarget.value)}
				>
					<option value="dark">Dark</option><option value="oled">OLED</option>
				</select>
			</div>
		{/if}
	</section>
	<section>
		<h2>Data</h2>
		<ul>
			<li>Activities: {data.activities}</li>
			<li>Daily entries: {data.entries}</li>
		</ul>
		<a class="button-link transfer" href={resolve('/export')} download data-sveltekit-reload>
			Export data
		</a>
		<form
			method="POST"
			action="?/import"
			enctype="multipart/form-data"
			use:enhance={({ cancel }) => {
				if (busy) return cancel();
				busy = true;
				return async ({ update }) => {
					try {
						await update({ reset: false });
					} finally {
						busy = false;
					}
				};
			}}
		>
			<input
				hidden
				bind:this={fileInput}
				type="file"
				name="file"
				accept=".json,application/json"
				onchange={({ currentTarget }) => {
					preview = undefined;
					if (currentTarget.files?.length) currentTarget.form?.requestSubmit();
				}}
			/>
			<button
				class="transfer"
				type="button"
				disabled={busy}
				onclick={() => {
					fileInput.value = '';
					preview = undefined;
					fileInput.click();
				}}
			>
				Import data
			</button>
			{#if preview}<p>
					Replace your {data.activities} activities and {data.entries} entries with {preview.activities}
					activities and {preview.entries} entries from this file?
				</p>
				<button name="confirm" value={preview.digest} disabled={busy}>Replace data</button><button
					type="button"
					disabled={busy}
					onclick={() => (preview = undefined)}
				>
					Cancel
				</button>
			{/if}
		</form>
	</section>
	<div class="danger-actions">
		{#if reset === 'stats'}
			<form method="POST" action="?/resetStats">
				<p>
					Permanently delete all daily entries, including retained history? Your activities and
					settings will stay unchanged.
				</p>
				<button class="danger" name="confirm" value="yes">Confirm reset all stats</button>
				<button type="button" onclick={() => (reset = null)}>Cancel</button>
			</form>
		{:else if reset === 'all'}<form method="POST" action="?/reset">
				<p>
					Permanently delete all activities and history, including retained history? Your account
					will remain available.
				</p>
				<button class="danger" name="confirm" value="yes">
					<Icon name="delete" />Permanently delete all data
				</button><button type="button" onclick={() => (reset = null)}> Cancel </button>
			</form>{:else}
			<button class="danger" disabled={busy || !data.entries} onclick={() => (reset = 'stats')}>
				Reset all stats
			</button>
			<button class="danger" disabled={busy} onclick={() => (reset = 'all')}>
				<Icon name="delete" />Delete all data
			</button>{/if}
	</div>
	{#if form?.message}<p role="status">{form.message}</p>{/if}
	<form
		method="POST"
		action={resolve('/logout')}
		onsubmit={() => localStorage.setItem('zelos-signout', String(Date.now()))}
	>
		<button class="danger"><Icon name="logout" />Log out</button>
	</form>
</main>

<style>
	.theme-field {
		position: relative;
	}
	.theme-field span {
		position: absolute;
		inset-inline-start: 12px;
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		pointer-events: none;
	}
	.theme-field select {
		padding-inline-start: 42px;
	}
	.transfer,
	.danger {
		width: 100%;
		min-height: var(--control-size);
		padding: 12px;
		text-align: center;
	}
	.variant {
		margin-block: var(--space-2);
	}
	button.danger,
	button.danger:hover,
	button.danger:focus-visible {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		background: transparent;
		color: var(--danger);
		border: 1px solid currentColor;
	}
	button.danger:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	.danger-actions {
		display: grid;
		gap: var(--space-3);
		margin-bottom: 12px;
	}

	section {
		margin-block: var(--space-6);
		padding: var(--space-4);
		border: 1px solid var(--outline-soft);
		border-radius: var(--radius);
	}
	h2 {
		font-size: 1.125rem;
		font-weight: 600;
		margin-top: 0;
	}
	section form {
		margin-top: var(--space-3);
	}
</style>
