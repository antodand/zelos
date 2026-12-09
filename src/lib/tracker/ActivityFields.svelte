<script lang="ts">
	import Icon from './Icon.svelte';
	import { icons } from './common';
	import type { activities } from '../server/db/schema';
	let {
		row,
		candidates = [],
		saving = false
	}: {
		row: typeof activities.$inferSelect | null;
		candidates?: (typeof activities.$inferSelect)[];
		saving?: boolean;
	} = $props();
	let name = $derived(row?.name ?? '');
	let matches = $derived(
		row ? [] : candidates.filter((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase())
	);
	let picker: HTMLDetailsElement;
	let iconToggle: HTMLElement;
	let unit = $derived(row?.unit ?? '');
	let chosenIcon = $derived(row?.icon ?? '◯');
	let quantity = $derived(row?.quantity ?? false);
</script>

<input type="hidden" name="icon" value={chosenIcon} />
<div class="activity-identity">
	<details bind:this={picker}>
		<summary
			bind:this={iconToggle}
			class="button-link"
			aria-label="Choose icon"
			title="Choose icon"
		>
			<Icon name={chosenIcon} size={30} />
		</summary>
		<div class="icon-grid" role="group" aria-label="Activity icons">
			{#each Object.entries(icons) as [icon, label] (icon)}
				<button
					type="button"
					title={label}
					aria-label={label}
					aria-pressed={chosenIcon === icon}
					onclick={() => {
						chosenIcon = icon;
						picker.open = false;
						iconToggle.focus();
					}}
				>
					<Icon name={icon} size={24} />
				</button>
			{/each}
		</div>
	</details>
	<input
		name="name"
		aria-label="Name"
		placeholder="Name"
		required
		maxlength="100"
		bind:value={name}
	/>
</div>
{#snippet checkboxIcons()}
	<span class="unchecked"><Icon name="square" size={24} /></span>
	<span class="checked"><Icon name="square-check" size={24} /></span>
{/snippet}
<fieldset class="tracking-fields">
	<legend>Other fields</legend><label>
		<span class="tracking-check">
			<input type="checkbox" name="duration" checked={row?.duration} />
			{@render checkboxIcons()}
		</span>
		Duration
	</label><label>
		<span class="tracking-check">
			<input type="checkbox" name="quantity" bind:checked={quantity} />
			{@render checkboxIcons()}
		</span>
		Quantity
	</label>
	{#if quantity}
		<input
			class="quantity-unit"
			name="unit"
			aria-label="Quantity unit"
			placeholder="Reps, Pages, Km, ..."
			maxlength="40"
			required
			bind:value={unit}
		/>
	{/if}
</fieldset>
{#if matches.length}
	{#key matches.map((a) => a.id).join(',')}
		<fieldset>
			<legend>Matching activity history</legend>
			<label>
				Activity<select name="match" required>
					{#each matches as match (match.id)}<option value={match.id}>
							{match.name} · {match.deleted ? 'Deleted' : match.archived ? 'Archived' : 'Active'} · #{match.id}
						</option>{/each}
				</select>
			</label>
			<label><input type="radio" name="history" value="keep" required />Preserve history</label>
			<label>
				<input type="radio" name="history" value="replace" required />Start fresh and permanently
				erase the selected history
			</label>
			<input type="hidden" name="confirm" value="yes" />
		</fieldset>{/key}{/if}
<button class="primary" disabled={saving}>Save activity</button>

<style>
	.tracking-fields {
		--tracking-check-size: 24px;
		display: grid;
		grid-template-columns: var(--tracking-check-size) minmax(0, 1fr);
		column-gap: var(--space-3);
		min-inline-size: 0;
		margin: var(--space-2) 0;
		padding: var(--space-3);
		border: 1px solid var(--outline-soft);
	}
	.tracking-fields legend {
		padding-inline: var(--space-1);
	}
	.tracking-fields label {
		grid-column: 1 / -1;
		gap: var(--space-3);
	}
	.quantity-unit {
		grid-column: 2;
	}
	.tracking-check {
		display: grid;
		border-radius: var(--radius);
	}
	.tracking-check :is(input, span) {
		grid-area: 1 / 1;
	}
	.tracking-check input {
		width: var(--tracking-check-size);
		height: var(--tracking-check-size);
		margin: 0;
		opacity: 0;
	}
	.tracking-check span {
		display: grid;
		pointer-events: none;
	}
	.tracking-check:has(input:focus-visible) {
		background: var(--focus-surface);
	}
	.checked,
	.icon-grid button[aria-pressed='true'] {
		color: var(--accent);
	}
	.tracking-check input:checked ~ .unchecked,
	.tracking-check input:not(:checked) ~ .checked {
		display: none;
	}
	.activity-identity {
		display: grid;
		grid-template-columns: var(--control-size) minmax(0, 1fr);
		column-gap: var(--space-2);
	}
	.activity-identity details {
		grid-area: 1 / 1 / 2 / -1;
	}
	.activity-identity input {
		grid-area: 1 / 2;
		align-self: start;
		block-size: var(--control-size);
	}
	summary {
		cursor: pointer;
		display: grid;
		place-items: center;
		inline-size: var(--control-size);
		block-size: var(--control-size);
		padding: 0;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.icon-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(44px, 1fr));
		gap: var(--space-2);
		margin-top: var(--space-2);
	}
	.icon-grid button {
		display: grid;
		place-items: center;
		padding: 0;
	}
</style>
