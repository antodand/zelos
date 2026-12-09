<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import type { ActionData } from './$types';
	import { resolve } from '$app/paths';
	import { insightChanges } from '../lib/tracker/insight';
	import type { PageProps } from './$types';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import Nav from '../lib/tracker/Nav.svelte';
	import { shift, durationText, amountText, totals } from '../lib/tracker/common';
	import Icon from '../lib/tracker/Icon.svelte';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	let { data }: PageProps = $props();
	let rows = $derived(data.rows);
	let message = $state('');
	const save: SubmitFunction<NonNullable<ActionData>> = ({ formData, cancel }) => {
		if (saving) return cancel();
		if (formData.get('op') === 'clear') {
			const row = rows.find((r) => r.activity.id === Number(formData.get('id')));
			if (row?.entry?.minutes || row?.entry?.amount) {
				if (!confirm('Uncheck and remove the values for this day?')) return cancel();
				formData.set('confirm', 'yes');
			}
		}
		saving = Number(formData.get('id'));
		message = '';
		return async ({ result, update }) => {
			saving = 0;
			if (result.type === 'redirect') return update();
			if (result.type !== 'success' || !result.data) {
				message =
					result.type === 'error' && (result.status ?? 500) < 500
						? result.error.message
						: 'Save unconfirmed. Reopen this day to check the entry.';
				return;
			}
			const { change } = result.data;
			rows = rows.map((row) =>
				row.activity.id === change.id ? { ...row, entry: change.entry } : row
			);
			if (dialog.open) dialog.close();
			selected = null;
			if (typeof BroadcastChannel !== 'undefined') {
				const channel = new BroadcastChannel(insightChanges);
				channel.postMessage('changed');
				channel.close();
			}
		};
	};
	type Row = (typeof data.rows)[number];
	let selected = $state<Row | null>(null),
		hours = $state(''),
		minutes = $state(''),
		amount = $state(''),
		mode = $state('add');
	afterNavigate(() => {
		message = '';
	});
	let dialog: HTMLDialogElement;
	function dismissDialog(event: MouseEvent) {
		if (!(event.target instanceof Element)) return;
		if (dialog.open && event.target === dialog) {
			const box = dialog.getBoundingClientRect();
			if (
				event.clientX < box.left ||
				event.clientX > box.right ||
				event.clientY < box.top ||
				event.clientY > box.bottom
			)
				close();
		}
	}
	const hasValues = $derived(!!(selected?.entry?.minutes || selected?.entry?.amount));
	let pageRows = $derived(
		rows.filter((r) => data.filter === 'all' || (data.filter === 'done' ? !!r.entry : !r.entry))
	);

	const filters = [
		['all', 'All'],
		['pending', 'To do'],
		['done', 'Done']
	] as const;
	function link(day: string, filter = data.filter): `/?${string}` {
		const q = new SvelteURLSearchParams({ day });
		if (filter !== 'all') q.set('filter', filter);
		return `/?${q.toString()}`;
	}
	$effect(() => {
		sessionStorage.setItem('zelos-day-filter', data.filter);
	});
	function open(row: Row) {
		if (saving) return;
		message = '';
		selected = row;
		hours = '';
		minutes = '';
		amount = '';
		mode = 'add';
		dialog.showModal();
	}
	const preview = $derived.by(() => {
		try {
			return totals(
				{ minutes: selected?.entry?.minutes ?? 0, amount: selected?.entry?.amount ?? 0 },
				mode,
				hours,
				minutes,
				amount
			);
		} catch {
			return null;
		}
	});
	const dirty = $derived(
		!!selected &&
			(!preview ||
				preview.minutes !== (selected.entry?.minutes ?? 0) ||
				preview.amount !== (selected.entry?.amount ?? 0))
	);
	let saving = $state(0);
	function discard() {
		return !dirty || confirm('Discard unsaved changes?');
	}
	function close() {
		if (!saving && discard()) {
			dialog.close();
			selected = null;
		}
	}
	beforeNavigate((n) => {
		if (saving || (dirty && !discard())) n.cancel();
	});
	function weekday(day: string) {
		return new Date(day + 'T12:00:00Z').toLocaleDateString('en', {
			weekday: 'long',
			timeZone: 'UTC'
		});
	}
</script>

<svelte:head><title>Daily log · Zelos</title></svelte:head>
<svelte:window onclick={dismissDialog} />
<Nav />
<main class="tracker-page" aria-busy={!!saving}>
	<header class="daily-heading">
		<div class="date-tools date-heading">
			<h1>{weekday(data.day)} <time datetime={data.day}>{data.day}</time></h1>
			<div class="date-controls" data-sveltekit-noscroll data-sveltekit-keepfocus>
				{#if data.day > '0001-01-01'}<a
						class="button-link"
						aria-label="Previous day"
						title="Previous day"
						href={resolve(link(shift(data.day, -1)))}
					>
						<Icon name="arrow-left" />
					</a>{:else}<button disabled aria-label="Previous day">
						<Icon name="arrow-left" />
					</button>{/if}
				<label class="native-date">
					<time datetime={data.day} aria-hidden="true">{data.day}</time>
					<input
						type="date"
						onclick={({ currentTarget }) => currentTarget.showPicker?.()}
						aria-label="Select date"
						min="0001-01-01"
						max={data.today}
						value={data.day}
						onchange={({ currentTarget }) => {
							if (currentTarget.value && currentTarget.validity.valid)
								void goto(resolve(link(currentTarget.value)), { reset: false });
						}}
					/>
				</label>
				{#if data.day < data.today}<a
						class="button-link"
						aria-label="Next day"
						title="Next day"
						href={resolve(link(shift(data.day, 1)))}
					>
						<Icon name="arrow-right" />
					</a>{:else}<button disabled aria-label="Next day">
						<Icon name="arrow-right" />
					</button>{/if}
			</div>
		</div>
		<p
			class="pills compact-pills activity-filters"
			data-sveltekit-reload="off"
			data-sveltekit-noscroll
			data-sveltekit-keepfocus
		>
			{#each filters as [filter, title] (filter)}
				<a
					aria-current={data.filter === filter ? 'page' : undefined}
					href={resolve(link(data.day, filter))}
				>
					{title}
				</a>
			{/each}
		</p>
	</header>
	{#if data.early && data.day === data.today}<p>
			Logging for yesterday? <a href={resolve(link(shift(data.today, -1)))}> Go to yesterday </a>
		</p>{/if}

	{#if message && !selected}<p role="alert">{message}</p>{/if}
	{#each pageRows as row (row.activity.id)}
		<article class:completed={!!row.entry}>
			<span class="activity-icon" aria-hidden="true">
				<Icon name={row.activity.icon} size={24} />
			</span>
			<div class="activity-summary">
				{#if row.activity.duration || row.activity.quantity}<button
						class="detail"
						onclick={() => open(row)}
					>
						{row.activity.name}
					</button>{:else}<strong>{row.activity.name}</strong>{/if}
				{#if row.entry && (row.entry.minutes || row.entry.amount)}<small>
						{[
							row.entry.minutes ? durationText(row.entry.minutes) : '',
							row.entry.amount
								? amountText(row.entry.amount) + ' ' + (row.entry.unit ?? row.activity.unit)
								: ''
						]
							.filter(Boolean)
							.join(' · ')}
					</small>{/if}
			</div>
			<form method="POST" use:enhance={save}>
				<input type="hidden" name="day" value={data.day} /><input
					type="hidden"
					name="id"
					value={row.activity.id}
				/><input type="hidden" name="revision" value={row.entry?.revision ?? ''} /><input
					type="hidden"
					name="confirm"
				/><button
					disabled={saving === row.activity.id}
					aria-pressed={!!row.entry}
					aria-label={(row.entry ? 'Uncheck ' : 'Complete ') + row.activity.name}
					name="op"
					value={row.entry ? 'clear' : 'check'}
				>
					<Icon name={row.entry ? 'square-check' : 'square'} size={30} />
				</button>
			</form>
		</article>
	{:else}{#if !data.activityCount}<p>No activities yet.</p>{:else if !data.rows.length}<p>
				No activities for this date.
			</p>{:else}<p>
				{data.filter === 'done' ? 'No completed activities.' : 'All activities are complete.'}
				<a href={resolve(link(data.day, 'all'))}>Show all</a>
			</p>{/if}{/each}
</main>
<dialog
	bind:this={dialog}
	aria-labelledby="entry-title"
	oncancel={(e) => {
		e.preventDefault();
		close();
	}}
>
	{#if selected}<form method="POST" use:enhance={save}>
			{#if message}<p role="alert">{message}</p>{/if}
			<div class="dialog-heading">
				<h2 id="entry-title">
					<Icon name={selected.activity.icon} size={30} />
					{selected.activity.name}
				</h2>
				<button type="button" class="dialog-close" aria-label="Close" onclick={close}>
					<Icon name="close" />
				</button>
			</div>
			<input type="hidden" name="op" value="values" /><input
				type="hidden"
				name="id"
				value={selected.activity.id}
			/><input type="hidden" name="revision" value={selected.entry?.revision ?? ''} /><input
				type="hidden"
				name="day"
				value={data.day}
			/>
			{#if selected.activity.duration}<div class="duration-fields">
					<label>
						Hours<input name="hours" inputmode="numeric" bind:value={hours} />
					</label><label>
						Minutes<input name="minutes" inputmode="numeric" bind:value={minutes} />
					</label>
				</div>{/if}
			{#if selected.activity.quantity}<label>
					{selected.entry?.amount
						? (selected.entry.unit ?? selected.activity.unit)
						: selected.activity.unit}<input name="amount" inputmode="decimal" bind:value={amount} />
				</label>{/if}
			<p aria-live="polite">
				{#if preview}Total · {[
						selected.activity.duration ? durationText(preview.minutes) : '',
						selected.activity.quantity
							? amountText(preview.amount) +
								' ' +
								(selected.entry?.amount
									? (selected.entry.unit ?? selected.activity.unit)
									: selected.activity.unit)
							: ''
					]
						.filter(Boolean)
						.join(' · ')}{:else}Check the values entered.{/if}
			</p>
			{#if hasValues}<label>
					Mode<select name="mode" bind:value={mode}>
						<option value="add">Add</option><option value="correct">Correct</option>
					</select>
				</label>
			{:else}<input type="hidden" name="mode" value="add" />{/if}
			<button class="primary" disabled={!preview || !!saving}>Save</button>
		</form>{/if}
</dialog>

<style>
	header,
	article {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-wrap: wrap;
	}
	header {
		justify-content: space-between;
	}
	article {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) var(--control-size);
		gap: var(--space-2);
		padding: var(--space-1) var(--space-3);
		margin-block: 0 var(--space-2);
		align-items: center;
		border: 1px solid color-mix(in srgb, var(--line), transparent 55%);
		border-radius: var(--radius);
		background: var(--surface);
		overflow-wrap: anywhere;
	}
	article > form {
		align-self: center;
	}
	article button[aria-pressed] {
		position: relative;
		z-index: 1;
		background: transparent;
		display: grid;
		place-items: center;
		width: var(--control-size);
		height: var(--control-size);
		padding: 0;
		border: 0;
	}
	article button[aria-pressed]:focus-visible {
		outline: 2px solid currentColor;
	}
	.activity-icon {
		display: grid;
		align-self: center;
	}
	.activity-summary {
		font-size: 1rem;
		line-height: 1.35;
	}
	.detail::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius);
	}
	@media (hover: hover) {
		article:has(.detail):hover {
			background: var(--hover-surface);
		}
		article:has(.detail) button[aria-pressed],
		article:has(.detail) button[aria-pressed]:hover,
		.detail:hover,
		.detail:focus-visible {
			background: transparent;
		}
	}
	article:has(.detail:focus-visible) {
		background: var(--focus-surface);
	}
	.detail {
		min-height: 0;
		padding: 0;
		background: none;
		border: 0;
		font-size: inherit;
		line-height: inherit;
		font-weight: 500;
		text-align: left;
	}
	small {
		display: block;
	}
	dialog {
		width: min(26rem, 85vw);
		max-height: 85dvh;
		border: 0;
		background: var(--surface);
		border-radius: var(--radius);
		padding: clamp(1rem, 4vw, 1.75rem);
		color: inherit;
	}
	dialog h2 {
		margin: 0;
	}
	dialog .primary {
		min-height: 48px;
	}
	.dialog-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
	}
	.daily-heading {
		display: block;
	}
	.date-tools h1 {
		min-block-size: var(--control-size);
		margin: 0;
	}
	.daily-heading .activity-filters {
		margin-block-start: var(--page-title-gap);
	}
	.native-date {
		position: relative;
		display: grid;
		place-items: center;
		min-height: var(--control-size);
		padding: 8px;
		border-radius: var(--radius);
		font-weight: 700;
	}
	.native-date input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}
	.native-date:has(:focus-visible) {
		outline: 2px solid currentColor;
		outline-offset: -2px;
	}
	@media (hover: hover) and (pointer: fine) {
		.native-date:hover {
			background: var(--hover-surface);
		}
	}
	.date-tools h1 {
		font-size: clamp(1.75rem, 4vw, 2.25rem);
		font-weight: 600;
		line-height: 1.2;
	}
	time {
		font-variant-numeric: tabular-nums;
	}
	.completed :is(.detail, strong) {
		text-decoration: line-through;
		color: color-mix(in srgb, var(--text) 72%, var(--surface));
	}
	.completed button[aria-pressed] {
		color: var(--accent);
	}
	.activity-summary strong {
		font-weight: 500;
	}
	.daily-heading .activity-filters a {
		background: var(--surface);
		border: 1px solid transparent;
	}
	.daily-heading .activity-filters a[aria-current] {
		background: var(--field-surface);
		border-color: var(--border);
	}
	.activity-summary {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		flex-wrap: wrap;
		column-gap: 0.75rem;
	}
	.activity-summary small {
		margin-inline-start: auto;
	}
	.duration-fields {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.65rem;
	}
	dialog [aria-live] {
		padding-block: 0.5rem;
		font-weight: 600;
	}
	[aria-current='page'] {
		font-weight: 700;
	}
</style>
