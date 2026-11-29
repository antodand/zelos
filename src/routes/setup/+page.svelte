<script lang="ts">
	import type { PageProps } from './$types';
	let { form }: PageProps = $props();
</script>

<svelte:head><title>Initial setup · Zelos</title></svelte:head>

<main>
	<h1>Initial setup</h1>
	<p>Generate the token in the Zelos container, then create the administrator account.</p>
	<form method="POST">
		<label>Token <input name="token" type="password" required autocomplete="off" /></label>
		<label>
			Username <input
				name="username"
				required
				minlength="3"
				maxlength="32"
				autocomplete="username"
				autocapitalize="off"
			/>
		</label>
		<p>Use 3 to 32 letters, digits, periods, hyphens or underscores.</p>
		<label>
			Password <input
				name="password"
				type="password"
				required
				minlength="12"
				autocomplete="new-password"
			/>
		</label>
		<label>
			Confirm password <input name="confirm" type="password" required autocomplete="new-password" />
		</label>
		{#if form?.message}<p role="alert">{form.message}</p>{/if}
		<button class="primary">Create administrator</button>
	</form>
</main>
