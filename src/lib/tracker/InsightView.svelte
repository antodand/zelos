<script lang="ts">
	import { resolve } from '$app/paths';
	import { goto, invalidate } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { cursorPosition } from './tooltip';
	import Nav from './Nav.svelte';
	import Icon from './Icon.svelte';
	import { amountText, durationText } from './common';
	import { canOpenDay, insightChanges, views, type View } from './insight';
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
						? amountText(amount) + ' ' + (day.completed[0]?.unit ?? data.activity?.unit ?? '')
						: percentage(amount);
		return day.day + ' · ' + formatted;
	}

	function offset(day: string) {
		return (new Date(day + 'T12:00Z').getUTCDay() + 6) % 7;
	}
	let anchor = $state<HTMLAnchorElement | null>(null);
	let activeDay = $state('');
	let panel = $state<HTMLDivElement>();
	let left = $state(0),
		top = $state(0);
	let cursor = $state<PointerEvent | null>(null);
	function follow(e: PointerEvent) {
		cursor = e;
		if (panel) ({ left, top } = cursorPosition(e.clientX, e.clientY, panel, window));
	}
	async function show(target: HTMLAnchorElement, day: Day, pointer: PointerEvent | null = null) {
		cursor = pointer;
		anchor = target;
		activeDay = day.day;
		await tick();
		if (anchor !== target || !panel) return;
		if (cursor) return follow(cursor);
		const rect = target.getBoundingClientRect();
		left = Math.max(8, Math.min(rect.left, window.innerWidth - panel.offsetWidth - 8));
		top =
			rect.bottom + panel.offsetHeight + 8 < window.innerHeight
				? rect.bottom + 4
				: Math.max(8, rect.top - panel.offsetHeight - 4);
	}
	function hide() {
		anchor = null;
		cursor = null;
	}
</script>

<svelte:window
	onpointerdown={(e: PointerEvent) => {
		if (e.target !== anchor && !panel?.contains(e.target as Node)) hide();
	}}
	onkeydown={(e: KeyboardEvent) => {
		if (e.key === 'Escape') hide();
	}}
	onresize={hide}
	onscroll={hide}
/>
{#snippet trigger(day: Day)}
	{#if canOpenDay(day)}
		<a
			href={link(day.day, 'day')}
			class="chart-trigger"
			aria-label={description(day)}
			aria-describedby={anchor && activeDay === day.day ? 'day-tooltip' : undefined}
			onpointerenter={(e) => {
				if (e.pointerType !== 'touch') void show(e.currentTarget, day, e);
			}}
			onpointermove={(e) => {
				if (e.pointerType !== 'touch' && anchor === e.currentTarget) follow(e);
			}}
			onpointerleave={(e) => {
				if (e.pointerType !== 'touch') hide();
			}}
			onfocus={(e) => void show(e.currentTarget, day, cursor)}
			onblur={hide}
			onclick={hide}
		></a>
	{:else}
		<span role="img" aria-label={description(day)}></span>
	{/if}
{/snippet}
{#snippet cell(day: Day)}
	{@const intensity = scale ? (value(day) ?? 0) / scale : 0}
	<div class="cell" class:future={day.future} style:--strength={intensity * 100 + '%'}>
		{@render trigger(day)}
	</div>
{/snippet}
{#if anchor?.isConnected && data.completedIds[activeDay]?.length}
	<div
		bind:this={panel}
		id="day-tooltip"
		role="tooltip"
		style:pointer-events={cursor ? 'none' : undefined}
		style:left={left + 'px'}
		style:top={top + 'px'}
	>
		<strong>{activeDay}</strong>
		<ul>
			{#each data.completedIds[activeDay] as id (id)}<li>{activities.get(id)?.name}</li>{/each}
		</ul>
	</div>
{/if}

<svelte:head><title>Insight · Zelos</title></svelte:head>
<Nav />
<main class="tracker-page">
	<header class="date-heading">
		<h1 class="tracker-heading">Insight</h1>
		<div class="period-controls date-controls" data-view={data.view}>
			{#if data.previous}<a
					class="button-link"
					aria-label="Previous period"
					href={link(data.previous)}
				>
					<Icon name="arrow-left" />
				</a>
			{:else}<button disabled aria-label="Previous period"><Icon name="arrow-left" /></button>{/if}
			<h2>
				<a href={link(data.today)} title="Today">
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
				</a>
			</h2>
			{#if data.next}<a class="button-link" aria-label="Next period" href={link(data.next)}>
					<Icon name="arrow-right" />
				</a>
			{:else}<button disabled aria-label="Next period"><Icon name="arrow-right" /></button>{/if}
		</div>
	</header>
	<nav class="pills compact-pills" aria-label="Insight period">
		{#each views as view (view)}
			<a href={link(data.day, view)} aria-current={data.view === view ? 'page' : undefined}>
				{names[view]}
			</a>
		{/each}
	</nav>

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

	{#if data.view === 'day'}
		{@const day = data.days[0]}
		<p class="completion-summary average">
			<span>Average completion</span><strong>
				{percentage(day.percent)}
			</strong>
			<small>{day.completed.length} of {day.applicable} completed</small>
		</p>
		{#if day.completed.length}
			<ul class="completed">
				{#each day.completed as entry (entry.activity)}
					{@const activity = activities.get(entry.activity)}
					<li>
						<Icon name={activity?.icon ?? 'check'} /> <strong>{activity?.name}</strong>
						{#if entry.minutes}<span>{durationText(entry.minutes)}</span>{/if}
						{#if entry.amount}<span>
								{amountText(entry.amount)}
								{entry.unit ?? activity?.unit}
							</span>{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{:else}
		<p class="completion-summary average">
			<span>Average completion</span> <strong>{percentage(data.average)}</strong>
		</p>
		{#if data.view === 'week'}
			<ul class="bars" aria-label="Daily completion">
				{#each data.days as day (day.day)}
					<li>
						<span aria-hidden="true">{day.future ? '—' : percentage(day.percent)}</span>
						<div class="track">
							{@render trigger(day)}
							<div class="bar" style:height={percentage(day.percent ?? 0)}></div>
						</div>
						<span class="bar-label">{weekdays[offset(day.day)]}</span>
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
		{/if}
	{/if}
</main>

<style>
	.date-heading {
		margin-bottom: var(--page-title-gap);
	}
	.date-heading h1 {
		margin: 0;
	}
	.period-controls h2 {
		text-align: center;
		line-height: 1.25;
	}
	.period-controls h2 a {
		display: block;
		color: inherit;
		text-decoration: none;
		border-radius: var(--radius);
		padding: 8px;
	}
	.period-controls time {
		white-space: nowrap;
	}
	.period-controls h2 a:hover {
		background: var(--surface);
	}
	.activity-filter {
		margin-block-start: var(--space-3);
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
	.completion-summary {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-block: var(--space-2) var(--space-4);
	}
	.completion-summary.average {
		margin-block: var(--space-4);
		display: grid;
		justify-content: center;
		justify-items: center;
		gap: var(--space-1);
	}
	.average + :is(.bars, .metric, .heatmap) {
		margin-block-start: 0;
	}
	.completion-summary strong {
		color: var(--accent);
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
	}
	.completed li {
		border: 1px solid var(--outline-soft);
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
	.bars li {
		display: grid;
		gap: var(--space-2);
	}
	.bar-label {
		display: block;
	}
	.track {
		display: flex;
		align-items: end;
		height: 8rem;
		background: var(--surface);
		border-radius: var(--radius);
	}
	@media (min-width: 721px) and (pointer: fine) {
		.track {
			height: clamp(14rem, 30vh, 22rem);
		}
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
	.track,
	.cell {
		position: relative;
	}
	.chart-trigger {
		position: absolute;
		inset: 0;
		border-radius: inherit;
	}
	.chart-trigger:focus-visible {
		outline: 2px solid var(--text);
	}
	#day-tooltip {
		position: fixed;
		z-index: 4;
		max-width: min(24rem, calc(100vw - 1rem));
		max-height: 45vh;
		overflow: auto;
		overflow-wrap: anywhere;
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}
	#day-tooltip ul {
		margin: 0;
		padding-inline-start: 1.25rem;
	}
	.metric {
		font-size: 0.85rem;
	}
	.metric {
		max-width: 16rem;
	}
</style>
