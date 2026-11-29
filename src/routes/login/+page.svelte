<script lang="ts">
	import type { PageProps } from './$types';
	let { form }: PageProps = $props();
</script>

<svelte:head><title>Sign in · Zelos</title></svelte:head>

<main>
	<h1>Sign in to Zelos</h1>
	<form method="POST">
		<label>
			Username <input name="username" required autocomplete="username" autocapitalize="off" />
		</label>
		<label>
			Password <input name="password" type="password" required autocomplete="current-password" />
		</label>
		{#if form?.message}<p role="alert">{form.message}</p>{/if}
		<button class="primary">Sign in</button>
	</form>
</main>
