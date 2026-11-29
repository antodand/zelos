<script lang="ts">
	import InsightView from '../../lib/tracker/InsightView.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
</script>

<InsightView {data} />
