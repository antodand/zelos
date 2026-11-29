<script lang="ts">
	const paths = {
		daily: 'M5 4h14v16H5z M8 8h8m-8 4h8m-8 4h5',
		insight: 'M4 4v16h16M8 16v-4m5 4V7m5 9v-6',
		activities: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
		more: 'M5 12h.01M12 12h.01M19 12h.01',
		system: 'M3 4h18v12H3z M8 20h8m-4-4v4',
		light:
			'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
		dark: 'M20.5 15A8.5 8.5 0 0 1 9 3.5 8.5 8.5 0 1 0 20.5 15Z',
		logout: 'M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4',
		edit: 'm4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4',
		archive: 'M3 4h18v5H3z M5 9v11h14V9m-9 4h4',
		restore: 'M4 5v6h6m-6 0 4-4a7 7 0 1 1 0 10',
		calendar: 'M4 5h16v15H4z M8 3v4m8-4v4M4 10h16m-10 4h.1m4 0h.1m-4 3h.1',
		today: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
		close: 'M6 6l12 12M18 6 6 18',
		grip: 'M9 5h.01m6 0h.01M9 12h.01m6 0h.01M9 19h.01m6 0h.01',
		check: 'm7 12 3 3 7-7',
		'◯': 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
		'📖': 'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v14',
		'🎵': 'M9 17V5l11-2v12M9 17a3 2 0 1 1-6 0 3 2 0 1 1 6 0m11-2a3 2 0 1 1-6 0 3 2 0 1 1 6 0',
		'🚶': 'M13 4a1.5 1.5 0 1 0-3 0 1.5 1.5 0 0 0 3 0ZM7 13l4-5 3 5h4m-7-5-1 7-4 6m4-6 4 2 2 4',
		'🏃': 'M17 4a1.5 1.5 0 1 0-3 0 1.5 1.5 0 0 0 3 0ZM5 11l4-3 5 1 3 4h4m-7-4-3 5 5 3-2 4m-3-7-4 4H3',
		'🎨': 'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 2 2 0 0 1 1-4h3a3 3 0 0 0 3-3c0-4-4-7-9-7ZM7 10h.1M11 7h.1M16 8h.1M6 15h.1',
		'🌱': 'M12 21v-9m0 3c-5 0-8-3-8-8 5 0 8 3 8 8Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8Z',
		'🧘': 'M14 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM4 15l4-2 2-3h4l2 3 4 2m-10-3-1 4-4 2a1.5 1.5 0 0 0 1 3h12a1.5 1.5 0 0 0 1-3l-4-2-1-4',
		'🚴': 'M9 17a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm14 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 17l5-8 4 8H5m9 0 3-11h-3M8 9h4',
		'✍️': 'm4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4m-6 11h9',
		'🍳': 'M15 15a5 5 0 1 1-10 0 5 5 0 0 1 10 0Zm-1-3 7-7-2-2-7 7',
		'🏊': 'M15 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM7 13l4-4 5 5M3 17q3-3 6 0t6 0 6 0M3 21q3-3 6 0t6 0 6 0',
		delete: 'M3 6h18m-15 0 1 14h10l1-14M9 6V3h6v3m-5 4v6m4-6v6'
	};
	let { name, size = 20 }: { name: string; size?: number } = $props();
	const path = $derived(
		Object.hasOwn(paths, name) ? paths[name as keyof typeof paths] : paths['◯']
	);
</script>

<svg
	aria-hidden="true"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={name === 'grip' || name === 'more' ? 3 : 1.6}
	stroke-linecap="round"
	stroke-linejoin="round"
>
	<path d={path} />
</svg>
