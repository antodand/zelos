<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import Nav from '../../../lib/tracker/Nav.svelte';
	import ActivityFields from '../../../lib/tracker/ActivityFields.svelte';
	let { data }: PageProps = $props();
</script>

<Nav />
<main>
	<a href={resolve('/activities')}>&lt; Activities</a>
	<h1>Edit activity</h1>
	<form method="POST">
		<ActivityFields row={data.row} today={data.today} />
	</form>
</main>
