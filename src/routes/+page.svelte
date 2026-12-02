<script lang="ts">
	import { resolve } from '$app/paths';
	import { insightChanges } from '../lib/tracker/insight';
	import type { PageProps } from './$types';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import Nav from '../lib/tracker/Nav.svelte';
	import { shift, durationText, amountText, totals } from '../lib/tracker/common';
	import Icon from '../lib/tracker/Icon.svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	let { data, form }: PageProps = $props();
	$effect(() => {
		if (form?.insightChanged && typeof BroadcastChannel !== 'undefined') {
			const channel = new BroadcastChannel(insightChanges);
			channel.postMessage('changed');
			channel.close();
		}
	});
	type Row = (typeof data.rows)[number];
	let selected = $state<Row | null>(null),
		hours = $state(''),
		minutes = $state(''),
		amount = $state(''),
		mode = $state('add');
	let dialog: HTMLDialogElement;
	let dateTools: HTMLDivElement;
	let datePicker = $state<HTMLElement>();
	function dismissPicker(event: MouseEvent) {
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
			return;
		}
		if (
			!data.picker ||
			dialog.open ||
			dateTools.contains(event.target) ||
			datePicker?.contains(event.target) ||
			event.target.closest('a[href], form[method=POST] button')
		)
			return;
		void goto(resolve(link(data.day)), { replaceState: true });
	}
	const hasValues = $derived(!!(selected?.entry?.minutes || selected?.entry?.amount));
	let pageRows = $derived(
		data.rows.filter(
			(r) => data.filter === 'all' || (data.filter === 'done' ? !!r.entry : !r.entry)
		)
	);

	let first = $derived(data.month + '-01'),
		next = $derived(shift(first, 32).slice(0, 7) + '-01');
	let days = $derived(
		Array.from({ length: Number(shift(next, -1).slice(-2)) }, (_, i) => shift(first, i))
	);
	const filters = [
		['all', 'All'],
		['pending', 'To do'],
		['done', 'Done']
	] as const;
	const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
	function monthLabel(month: string) {
		return new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(
			new Date(month + '-01T12:00Z')
		);
	}

	function link(
		day: string,
		filter = data.filter,
		month?: string,
		picker?: string,
		year?: string
	): `/?${string}` {
		const q = new SvelteURLSearchParams({ day });
		if (filter !== 'all') q.set('filter', filter);
		if (month) q.set('month', month);
		if (picker) q.set('picker', picker);
		if (year) q.set('year', year);
		return `/?${q.toString()}`;
	}
	$effect(() => {
		sessionStorage.setItem('zelos-day', link(data.day));
	});
	function open(row: Row) {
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
	let saving = $state(false);
	function discard() {
		return !dirty || confirm('Discard unsaved changes?');
	}
	function close() {
		if (discard()) {
			dialog.close();
			selected = null;
		}
	}
	beforeNavigate((n) => {
		if (!saving && dirty && !discard()) n.cancel();
	});
	function weekday(day: string) {
		return new Date(day + 'T12:00:00Z').toLocaleDateString('en', {
			weekday: 'long',
			timeZone: 'UTC'
		});
	}

	function label(day: string) {
		return weekday(day) + ' ' + day;
	}
</script>

<svelte:head><title>Daily log · Zelos</title></svelte:head>
<svelte:window
	onclick={dismissPicker}
	onkeydown={(event: KeyboardEvent) => {
		if (event.key === 'Escape' && !event.defaultPrevented && data.picker && !dialog.open) {
			void goto(resolve(link(data.day)), { replaceState: true });
		}
	}}
/>
<Nav />
<main class="tracker-page">
	<header class="daily-heading">
		<div class="date-tools" bind:this={dateTools}>
			<h1>{label(data.day)}</h1>
			<div class="date-actions" class:picker-open={!!data.picker}>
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
				<a
					class="button-link"
					aria-label="Calendar"
					title="Calendar"
					aria-expanded={!!data.picker}
					href={resolve(
						link(data.day, data.filter, data.picker ? undefined : data.day.slice(0, 7))
					)}
				>
					<Icon name="calendar" />
				</a>
				{#if data.day !== data.today}
					<a class="button-link" aria-label="Today" title="Today" href={resolve(link(data.today))}>
						<Icon name="today" />
					</a>
				{/if}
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
	{#if data.picker === 'year'}
		<form bind:this={datePicker} method="GET" action={resolve('/')}>
			<input type="hidden" name="day" value={data.day} />
			<input type="hidden" name="filter" value={data.filter} />
			<input type="hidden" name="picker" value="month" />
			<label>
				Year<input
					type="number"
					name="year"
					min="1"
					max={Number(data.today.slice(0, 4))}
					value={Number(data.year)}
					required
				/>
			</label>
			<button>Choose month</button>
		</form>
	{:else if data.picker === 'month'}
		<section bind:this={datePicker} aria-label="Choose month">
			<h2>{data.year}</h2>
			<div class="months">
				{#each months as month (month)}
					{@const key = data.year + '-' + month}
					{#if key <= data.today.slice(0, 7)}
						<a class="button-link" href={resolve(link(data.day, data.filter, key))}>
							{monthLabel(key)}
						</a>
					{:else}<button disabled>{monthLabel(key)}</button>{/if}
				{/each}
			</div>
		</section>
	{:else if data.picker === 'day'}
		<section bind:this={datePicker} aria-label="Calendar">
			<div class="tools">
				{#if first > '0001-01-01'}<a
						class="button-link"
						aria-label="Previous month"
						href={resolve(link(data.day, data.filter, shift(first, -1).slice(0, 7)))}
					>
						<Icon name="arrow-left" />
					</a>{:else}<button disabled aria-label="Previous month">
						<Icon name="arrow-left" />
					</button>{/if}
				<div class="month">
					<a
						class="button-link"
						aria-label="Choose month"
						href={resolve(link(data.day, data.filter, undefined, 'month', data.month.slice(0, 4)))}
					>
						{monthLabel(data.month)}
					</a>
					<a
						class="button-link"
						aria-label="Choose year"
						href={resolve(link(data.day, data.filter, undefined, 'year', data.month.slice(0, 4)))}
					>
						{data.month.slice(0, 4)}
					</a>
				</div>
				{#if next <= data.today}<a
						class="button-link"
						aria-label="Next month"
						href={resolve(link(data.day, data.filter, next.slice(0, 7)))}
					>
						<Icon name="arrow-right" />
					</a>{:else}<button disabled aria-label="Next month">
						<Icon name="arrow-right" />
					</button>{/if}
				<a class="button-link" href={resolve(link(data.day, data.filter, data.today.slice(0, 7)))}>
					This month
				</a>
			</div>
			<div class="calendar">
				{#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as weekday (weekday)}<small>
						{weekday}
					</small>{/each}
				{#each Array.from({ length: (new Date(first + 'T12:00Z').getUTCDay() + 6) % 7 }, (_, i) => i) as offset (offset)}<span
					></span>{/each}
				{#each days as d (d)}{#if d <= data.today}<a
							href={resolve(link(d))}
							class:marked={data.marked.includes(d)}
							aria-current={d === data.day ? 'date' : undefined}
							class="hover-control"
							aria-label={label(d) + (data.marked.includes(d) ? ', with entries' : '')}
						>
							{Number(d.slice(-2))}
						</a>{:else}<span>{Number(d.slice(-2))}</span>{/if}{/each}
			</div>
		</section>{/if}
	{#if data.early && data.day === data.today}<p>
			Logging for yesterday? <a href={resolve(link(shift(data.today, -1)))}> Go to yesterday </a>
		</p>{/if}

	{#each pageRows as row (row.activity.id)}
		<article>
			<form
				method="POST"
				onsubmit={(e) => {
					if (row.entry && (row.entry.minutes || row.entry.amount)) {
						if (!confirm('Uncheck and remove the values for this day?')) e.preventDefault();
						else (e.currentTarget.elements.namedItem('confirm') as HTMLInputElement).value = 'yes';
					}
				}}
			>
				<input type="hidden" name="day" value={data.day} /><input
					type="hidden"
					name="id"
					value={row.activity.id}
				/><input type="hidden" name="revision" value={row.entry?.revision ?? ''} /><input
					type="hidden"
					name="confirm"
				/><button
					aria-pressed={!!row.entry}
					aria-label={(row.entry ? 'Uncheck ' : 'Complete ') + row.activity.name}
					name="op"
					value={row.entry ? 'clear' : 'check'}
				>
					<Icon name={row.entry ? 'square-check' : 'square'} size={24} />
				</button>
			</form>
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
							row.entry.amount ? amountText(row.entry.amount) + ' ' + row.activity.unit : ''
						]
							.filter(Boolean)
							.join(' · ')}
					</small>{/if}
			</div>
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
	{#if selected}<form method="POST" onsubmit={() => (saving = true)}>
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
					{selected.activity.unit}<input name="amount" inputmode="decimal" bind:value={amount} />
				</label>{/if}
			<p aria-live="polite">
				{#if preview}Total · {[
						selected.activity.duration ? durationText(preview.minutes) : '',
						selected.activity.quantity
							? amountText(preview.amount) + ' ' + selected.activity.unit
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
			<button class="primary" disabled={!preview}>Save</button>
		</form>{/if}
</dialog>

<style>
	header,
	.tools,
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
		grid-template-columns: var(--activity-control-width) auto minmax(0, 1fr);
		gap: var(--space-2);
		padding: var(--space-1) var(--space-3);
		margin-block: 0 var(--space-2);
		align-items: start;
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
		width: var(--activity-control-width);
		height: var(--control-size);
		padding: 0;
		border: 0;
	}
	article button[aria-pressed]:focus-visible {
		outline: 2px solid currentColor;
	}
	.activity-icon {
		display: grid;
		align-self: start;
		margin-block-start: 10px;
	}
	.activity-summary {
		font-size: 1.125rem;
		line-height: 1.35;
		margin-block-start: 10px;
	}
	.hover-control {
		border-radius: var(--radius);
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
		font-weight: 650;
		text-align: left;
	}
	small {
		display: block;
	}
	.calendar {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		text-align: center;
	}
	.calendar > * {
		padding: 0.55rem 0.1rem;
	}
	.marked {
		position: relative;
	}
	.marked::after {
		position: absolute;
		inset: auto 0 2px;
		margin-inline: auto;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: currentColor;
		content: '';
	}
	.calendar span {
		opacity: 0.6;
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
	.months {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.daily-heading {
		display: block;
	}
	.date-tools {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: start;
		column-gap: var(--space-2);
	}
	.date-tools h1 {
		min-block-size: var(--control-size);
		margin: 0;
	}
	.daily-heading .activity-filters {
		margin-block: var(--page-title-gap) var(--space-2);
	}
	.date-actions {
		display: flex;
		gap: var(--space-1);
		justify-self: end;
	}
	@media (max-width: 600px) {
		.date-tools {
			grid-template-columns: minmax(0, 1fr);
			row-gap: var(--page-title-gap);
		}
		.date-actions {
			justify-self: start;
		}
		.daily-heading .activity-filters {
			margin-block-start: var(--space-2);
		}
	}
	.date-actions :is(a, button) {
		display: grid;
		place-items: center;
		inline-size: var(--control-size);
		block-size: var(--control-size);
		padding: 0;
	}
	@media (width > 600px) and (hover: hover) and (pointer: fine) {
		.date-tools:not(:hover):not(:focus-within) .date-actions:not(.picker-open) {
			opacity: 0;
		}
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
	.month {
		background: var(--field-surface);
		border-radius: var(--radius);
		padding: 0.55rem;
	}
	section[aria-label='Calendar'] {
		margin-block: 0.75rem;
	}
	dialog [aria-live] {
		padding-block: 0.5rem;
		font-weight: 600;
	}
	[aria-current='page'] {
		font-weight: 700;
	}
</style>
