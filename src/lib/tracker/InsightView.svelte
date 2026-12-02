<script lang="ts">
	import { resolve } from '$app/paths';
	import { goto, invalidate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import Nav from './Nav.svelte';
	import Icon from './Icon.svelte';
	import { amountText, durationText } from './common';
	import { insightChanges, views, type View } from './insight';
	import type { PageData } from '../../routes/insight/$types';

	let { data }: { data: PageData } = $props();

	onMount(() => {
		const refresh = () => {
			void invalidate(insightChanges);
		};
		const channel =
			typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(insightChanges) : null;
		channel?.addEventListener('message', refresh);
		window.addEventListener('focus', refresh);
		return () => {
			channel?.close();
			window.removeEventListener('focus', refresh);
		};
	});
	type Day = (typeof data.days)[number];
	type Metric = 'completion' | 'duration' | 'quantity';
	const names = { day: 'Day', week: 'Week', month: 'Month', year: 'Year' };
	const measure = { completion: 'Completion', duration: 'Duration', quantity: 'Quantity' };
	const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
	const firstOffset = $derived(offset(data.days[0].day));
	const annualMonths = $derived(
		data.days.flatMap((day, index) =>
			day.day.endsWith('-01') ? [{ day: day.day, week: Math.floor((index + firstOffset) / 7) }] : []
		)
	);
	const activities = $derived(new Map(data.options.map((activity) => [activity.id, activity])));
	const metrics = $derived<Metric[]>([
		'completion',
		...(data.duration ? (['duration'] as const) : []),
		...(data.quantity ? (['quantity'] as const) : [])
	]);
	let selectedMetric = $state<Metric>('completion');
	const metric = $derived(metrics.includes(selectedMetric) ? selectedMetric : 'completion');
	const scale = $derived(
		metric === 'completion' ? 100 : Math.max(0, ...data.days.map((day) => value(day) ?? 0))
	);
	const percent = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
	const shortMonth = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
	const monthName = new Intl.DateTimeFormat('en', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});

	function link(day: string, view: View = data.view, activity = String(data.activity?.id ?? '')) {
		const query = new SvelteURLSearchParams({ day, view });
		if (activity) query.set('activity', activity);
		return resolve(`/insight?${query.toString()}`);
	}

	function value(day: Day) {
		if (day.percent === null || metric === 'completion') return day.percent;
		const entry = day.completed[0];
		return (metric === 'duration' ? entry?.minutes : entry?.amount) ?? 0;
	}

	function percentage(value: number | null) {
		return value === null ? 'N/A' : percent.format(value) + '%';
	}

	function description(day: Day) {
		if (day.future) return day.day + ' · Future date';
		const amount = value(day);
		const formatted =
			amount === null
				? 'N/A'
				: metric === 'duration'
					? durationText(amount)
					: metric === 'quantity'
						? amountText(amount) + ' ' + (data.activity?.unit ?? '')
						: percentage(amount);
		return day.day + ' · ' + formatted;
	}

	function offset(day: string) {
		return (new Date(day + 'T12:00Z').getUTCDay() + 6) % 7;
	}
</script>

{#snippet cell(day: Day)}
	{@const amount = value(day)}
	{@const intensity = scale ? (amount ?? 0) / scale : 0}
	{@const label = description(day)}
	{@const tooltip = day.day.slice(data.view === 'year' ? 5 : 8) + label.slice(10)}
	{#if day.future}
		<span class="cell future" role="img" aria-label={label} title={tooltip}></span>
	{:else}
		<a
			class="cell"
			style:--strength={intensity * 100 + '%'}
			href={link(day.day, 'day')}
			aria-label={label}
			title={tooltip}
		></a>
	{/if}
{/snippet}

{#snippet periodNavigation()}
	<header class="period">
		<div class="period-controls" data-view={data.view}>
			{#if data.previous}<a
					class="button-link"
					aria-label="Previous period"
					href={link(data.previous)}
				>
					<Icon name="arrow-left" />
				</a>
			{:else}<button disabled aria-label="Previous period"><Icon name="arrow-left" /></button>{/if}
			<h2>
				{#if data.view === 'week'}
					<time datetime={data.range.start}>{data.range.start}</time> –
					<time datetime={data.range.end}>{data.range.end}</time>
				{:else}
					{data.view === 'year'
						? data.day.slice(0, 4)
						: data.view === 'month'
							? monthName.format(new Date(data.day + 'T12:00Z'))
							: data.range.start}
				{/if}
			</h2>
			{#if data.next}<a class="button-link" aria-label="Next period" href={link(data.next)}>
					<Icon name="arrow-right" />
				</a>
			{:else}<button disabled aria-label="Next period"><Icon name="arrow-right" /></button>{/if}
			{#if data.day !== data.today}<a
					class="button-link"
					href={link(data.today)}
					aria-label="Today"
					title="Today"
				>
					<Icon name="today" />
				</a>{/if}
		</div>
		<div class="activity-filter">
			<select
				name="activity"
				aria-label="Activity"
				value={data.activity?.id ?? ''}
				onchange={(event) => {
					void goto(link(data.day, data.view, event.currentTarget.value));
				}}
			>
				<option value="">All activities</option>
				{#each data.options as activity (activity.id)}
					<option value={activity.id}>
						{activity.name}{activity.archived ? ' (archived)' : ''}
					</option>
				{/each}
			</select>
		</div>
	</header>
{/snippet}

<svelte:head><title>Insight · Zelos</title></svelte:head>
<Nav />
<main class="tracker-page">
	<h1 class="tracker-heading">Insight</h1>
	<nav class="pills compact-pills" aria-label="Insight period">
		{#each views as view (view)}
			<a href={link(data.day, view)} aria-current={data.view === view ? 'page' : undefined}>
				{names[view]}
			</a>
		{/each}
	</nav>

	{#if data.view === 'day' || data.view === 'week'}
		{@render periodNavigation()}
	{/if}

	{#if data.view === 'day'}
		{@const day = data.days[0]}
		<p>
			<strong>{percentage(day.percent)}</strong> · {day.completed.length} of {day.applicable} completed
		</p>
		{#if day.completed.length}
			<ul class="completed">
				{#each day.completed as entry (entry.activity)}
					{@const activity = activities.get(entry.activity)}
					<li>
						<Icon name={activity?.icon ?? 'check'} /> <strong>{activity?.name}</strong>
						{#if entry.minutes}<span>{durationText(entry.minutes)}</span>{/if}
						{#if entry.amount}<span>{amountText(entry.amount)} {activity?.unit}</span>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{:else}
		{#if data.view === 'week'}
			<p>Average completion <strong>{percentage(data.average)}</strong></p>
			<ul class="bars" aria-label="Daily completion">
				{#each data.days as day (day.day)}
					<li>
						<span aria-hidden="true">{day.future ? '—' : percentage(day.percent)}</span>
						<div class="track" aria-hidden="true">
							<div class="bar" style:height={percentage(day.percent ?? 0)}></div>
						</div>
						{#if day.future}<span class="bar-label" aria-label={day.day + ' · Future date'}>
								{weekdays[offset(day.day)]}
							</span>
						{:else}<a
								class="bar-label"
								href={link(day.day, 'day')}
								aria-label={day.day + ' · ' + percentage(day.percent)}
							>
								{weekdays[offset(day.day)]}
							</a>{/if}
					</li>
				{/each}
			</ul>
		{:else}
			{#if metrics.length > 1}
				<label class="metric">
					Heatmap metric
					<select bind:value={selectedMetric}>
						{#each metrics as option (option)}<option value={option}>
								{measure[option]}
							</option>{/each}
					</select>
				</label>
			{/if}
			{@render periodNavigation()}
			{#if data.view === 'year'}
				<div
					class="heatmap annual"
					role="group"
					aria-label="Annual heatmap"
					style:--weeks={Math.ceil((firstOffset + data.days.length) / 7)}
				>
					{#each annualMonths as month (month.day)}
						<small class="month-label" style:grid-column={month.week + 2} aria-hidden="true">
							{shortMonth.format(new Date(month.day + 'T12:00Z'))}
						</small>
					{/each}
					{#each [0, 2, 4] as index (index)}
						<small class="weekday-label" style:grid-row={index + 2} aria-hidden="true">
							{weekdays[index]}
						</small>
					{/each}
					{#each data.days as day, index (day.day)}
						{@const slot = firstOffset + index}
						<div style:grid-column={Math.floor(slot / 7) + 2} style:grid-row={(slot % 7) + 2}>
							{@render cell(day)}
						</div>
					{/each}
				</div>
			{:else}
				<div class="heatmap monthly" role="group" aria-label="Monthly heatmap">
					{#each weekdays as weekday (weekday)}<small aria-hidden="true">{weekday}</small>{/each}
					{#each weekdays.slice(0, firstOffset) as padding (padding)}<span aria-hidden="true"
						></span>{/each}
					{#each data.days as day (day.day)}{@render cell(day)}{/each}
				</div>
			{/if}
			<p>Average completion <strong>{percentage(data.average)}</strong></p>
			<p class="legend">
				{#if metric === 'completion'}0% · 100%
				{:else}Scale: 0–{metric === 'duration'
						? durationText(scale)
						: amountText(scale) + ' ' + (data.activity?.unit ?? '')}{/if}
				<span>N/A: no applicable activity</span><span>Muted dates: future</span>
			</p>
		{/if}
	{/if}
</main>

<style>
	.period,
	.legend {
		display: flex;
		align-items: end;
		flex-wrap: wrap;
		gap: 0.65rem;
		margin-block: 1rem;
	}
	.period {
		margin-block: var(--space-2) var(--space-8);
		align-items: center;
	}
	.period-controls {
		--period-gap: 0.65rem;
		--period-label-size: 10ch;
		display: grid;
		flex: 0 0
			min(100%, calc(3 * var(--control-size) + 3 * var(--period-gap) + var(--period-label-size)));
		grid-template-columns: var(--control-size) minmax(0, max-content) repeat(
				2,
				var(--control-size)
			);
		align-items: center;
		gap: var(--period-gap);
		min-inline-size: 0;
	}
	.period-controls[data-view='week'] {
		--period-label-size: 23ch;
	}
	.period-controls[data-view='month'] {
		--period-label-size: 14ch;
	}
	.period-controls[data-view='year'] {
		--period-label-size: 4ch;
	}
	.period-controls :is(a, button) {
		display: grid;
		place-items: center;
		inline-size: var(--control-size);
		block-size: var(--control-size);
		padding: 0;
	}
	.period-controls h2 {
		line-height: 1.25;
	}
	@media (max-width: 600px) {
		.period-controls {
			flex-basis: 100%;
			grid-template-columns: var(--control-size) minmax(0, 1fr) var(--control-size);
			grid-auto-columns: var(--control-size);
			grid-auto-flow: column;
			gap: var(--space-1);
		}
		.period-controls time {
			white-space: nowrap;
		}
		.period-controls h2 {
			text-align: center;
		}
	}
	.activity-filter {
		position: relative;
		inline-size: min(100%, 13rem);
	}
	.activity-filter select {
		appearance: none;
		block-size: var(--control-size);
		padding-inline-end: calc(var(--space-6) + var(--space-1));
		text-overflow: ellipsis;
	}
	.activity-filter::after {
		content: '';
		position: absolute;
		inset-inline-end: var(--space-3);
		inset-block-start: 50%;
		inline-size: 8px;
		block-size: 8px;
		border: solid currentColor;
		border-width: 0 2px 2px 0;
		transform: translateY(-75%) rotate(45deg);
		pointer-events: none;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
	}
	.completed,
	.bars {
		padding: 0;
		list-style: none;
	}
	.completed li {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.6rem;
		background: var(--surface);
		border-radius: var(--radius);
		padding: 0.75rem;
		margin-block: 0.4rem;
	}
	.bars {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0.25rem;
		text-align: center;
		font-size: clamp(0.67rem, 2.5vw, 0.9rem);
	}
	.bar-label {
		display: block;
		padding-block: 0.5rem;
	}
	.track {
		display: flex;
		align-items: end;
		height: 8rem;
		background: var(--surface);
		border-radius: var(--radius);
	}
	.bar {
		background: var(--accent);
		border-radius: inherit;
		width: 100%;
	}
	.heatmap {
		display: grid;
		gap: 0.25rem;
		text-align: center;
		margin-top: 0.5rem;
	}
	.monthly {
		width: 100%;
		grid-template-columns: repeat(7, minmax(0, 1fr));
	}
	.annual {
		width: 100%;
		gap: clamp(1px, 0.32vw, 3px);
		font-size: clamp(0.45rem, 2.25vw, 0.7rem);
		grid-template-columns: auto repeat(var(--weeks), minmax(0, 1fr));
	}
	.annual .cell {
		border-radius: 0;
	}
	.month-label {
		grid-row: 1;
		text-align: start;
	}
	.weekday-label {
		grid-column: 1;
		align-self: center;
		display: flex;
		align-items: center;
		block-size: 0;
		line-height: 1;
		padding-inline-end: 0.25rem;
	}
	.cell {
		display: block;
		aspect-ratio: 1;
		background: color-mix(in srgb, var(--surface), var(--accent) var(--strength));
		border-radius: var(--radius);
	}
	.cell.future {
		background: var(--surface);
		opacity: 0.55;
	}
	a.cell:hover,
	a.cell:focus-visible,
	.bars a:hover,
	.bars a:focus-visible {
		filter: brightness(0.82);
		box-shadow: inset 0 0 0 999px rgb(128 128 128 / 12%);
	}
	.legend,
	.metric {
		font-size: 0.85rem;
	}
	.metric {
		max-width: 16rem;
	}
</style>
