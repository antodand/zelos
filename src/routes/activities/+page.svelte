<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount, tick } from 'svelte';
	import ActivityFields from '../../lib/tracker/ActivityFields.svelte';
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import Nav from '../../lib/tracker/Nav.svelte';
	import Icon from '../../lib/tracker/Icon.svelte';
	let { data, form }: PageProps = $props();
	let rows = $derived(data.rows.filter((r) => !r.deleted && r.archived === data.archived));
	let deleting = $state<(typeof data.rows)[number]>();
	let removal: HTMLDialogElement;
	let editor: HTMLDialogElement;
	let selected = $state<(typeof data.rows)[number] | null>();
	let saving = $state(false);
	let editError = $state('');
	async function openEditor(row: (typeof data.rows)[number] | null) {
		if (editor.open) return;
		selected = row;
		editError = '';
		await tick();
		editor.showModal();
	}
	onMount(() => {
		if (data.openCreate) void openEditor(null);
	});
	let expanded = $state<number | null>(null);
	let dragged = $state(0);
	let over = $state(0);
	function rowAt(event: PointerEvent) {
		return Number(
			document
				.elementFromPoint(event.clientX, event.clientY)
				?.closest('[data-row]')
				?.getAttribute('data-row')
		);
	}
	function resetDrag() {
		dragged = 0;
		over = 0;
	}
	let moveForm: HTMLFormElement;
	let moving: HTMLInputElement;
	let target: HTMLInputElement;
	function move(id: number, to: number) {
		if (id === to || !id || !to) return;
		moving.value = String(id);
		target.value = String(to);
		moveForm.requestSubmit();
	}
</script>

<svelte:window
	onclick={(event: MouseEvent) => {
		if (event.target instanceof Element && !event.target.closest('[data-row]')) expanded = null;
	}}
	onkeydown={(event: KeyboardEvent) => {
		if (event.key === 'Escape' && expanded !== null && !editor.open) {
			document.getElementById('row-toggle-' + expanded)?.focus();
			expanded = null;
		}
	}}
/>
<Nav />
<main class="tracker-page">
	<h1 class="tracker-heading">Manage activities</h1>
	{#if form?.message}<p role="alert">{form.message}</p>{/if}
	<p class="pills compact-pills activity-filters">
		<a aria-current={!data.archived ? 'page' : undefined} href={resolve('/activities')}>Active</a>
		<a aria-current={data.archived ? 'page' : undefined} href={resolve('/activities?tab=archived')}>
			Archived
		</a>
	</p>
	<form method="POST" bind:this={moveForm} hidden>
		<input type="hidden" name="op" value="move" /><input
			type="hidden"
			name="id"
			bind:this={moving}
		/><input type="hidden" name="target" bind:this={target} />
	</form>
	{#each rows as row, i (row.id)}
		<section
			data-row={row.id}
			class:dragging={dragged === row.id}
			class:drop={over === row.id && dragged !== row.id}
		>
			{#if !row.archived}
				<button
					type="button"
					class="grip"
					aria-label={'Reorder ' + row.name}
					aria-keyshortcuts="ArrowUp ArrowDown"
					onpointerdown={(e) => {
						if (!e.isPrimary || e.button !== 0) return;
						dragged = row.id;
						e.currentTarget.setPointerCapture(e.pointerId);
					}}
					onpointermove={(e) => {
						if (dragged === row.id && e.isPrimary) over = rowAt(e);
					}}
					onpointerup={(e) => {
						if (dragged !== row.id || !e.isPrimary) return;
						const to = rowAt(e);
						resetDrag();
						move(row.id, to);
					}}
					onpointercancel={resetDrag}
					onlostpointercapture={resetDrag}
					onkeydown={(e) => {
						if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
						e.preventDefault();
						const other = rows[i + (e.key === 'ArrowUp' ? -1 : 1)];
						if (other) move(row.id, other.id);
					}}
				>
					<Icon name="grip" size={18} />
				</button>
			{/if}
			<h2>
				<button
					class="row-toggle"
					id={'row-toggle-' + row.id}
					aria-label={'Actions for ' + row.name}
					aria-expanded={expanded === row.id}
					aria-controls={'actions-' + row.id}
					onclick={() => (expanded = expanded === row.id ? null : row.id)}
				></button>
				<span class="activity-icon"><Icon name={row.icon} size={24} /></span><span
					class="activity-name"
				>
					{row.name}
				</span>
			</h2>
			<div class="actions" id={'actions-' + row.id} class:expanded={expanded === row.id}>
				<button type="button" aria-label="Edit" title="Edit" onclick={() => openEditor(row)}>
					<Icon name="edit" /><span>Edit</span>
				</button>
				<form method="POST">
					<input type="hidden" name="id" value={row.id} /><button
						name="op"
						value={row.archived ? 'restore' : 'archive'}
						aria-label={row.archived ? 'Restore' : 'Archive'}
						title={row.archived ? 'Restore' : 'Archive'}
					>
						<Icon name={row.archived ? 'restore' : 'archive'} /><span>
							{row.archived ? 'Restore' : 'Archive'}
						</span>
					</button>
				</form>
				<button
					type="button"
					aria-label="Delete"
					title="Delete"
					onclick={() => {
						deleting = row;
						removal.showModal();
					}}
				>
					<Icon name="delete" /><span>Delete</span>
				</button>
			</div>
		</section>{:else}<p>No {data.archived ? 'archived' : 'active'} activities.</p>{/each}
	<p class="pills compact-pills new-activity">
		<button type="button" onclick={() => openEditor(null)}>
			<Icon name="plus" size={16} /> New
		</button>
	</p>
</main>

<dialog bind:this={removal} aria-labelledby="delete-title">
	{#if deleting}
		<h2 id="delete-title">Delete {deleting.name}?</h2>
		<form
			method="POST"
			onsubmit={(e) => {
				if (
					(e.submitter as HTMLButtonElement)?.value === 'delete' &&
					!confirm('Permanently erase this activity and its history?')
				)
					e.preventDefault();
			}}
		>
			<input type="hidden" name="id" value={deleting.id} /><input
				type="hidden"
				name="confirm"
				value="yes"
			/>
			<button name="op" value="retain">Delete and keep history</button>
			<button name="op" value="delete">Delete activity and history</button>
			<button type="button" onclick={() => removal.close()}>Cancel</button>
		</form>{/if}
</dialog>
<dialog
	bind:this={editor}
	aria-labelledby="edit-title"
	onclick={(event: MouseEvent) => {
		if (saving || event.target !== editor) return;
		const { left, right, top, bottom } = editor.getBoundingClientRect();
		if (
			event.clientX < left ||
			event.clientX > right ||
			event.clientY < top ||
			event.clientY > bottom
		)
			editor.close();
	}}
	onclose={() => {
		if (!editor.open) selected = undefined;
	}}
	oncancel={(event) => {
		if (saving) event.preventDefault();
	}}
>
	{#if selected !== undefined}
		<div class="dialog-heading">
			<h2 id="edit-title">{selected ? 'Edit activity' : 'New activity'}</h2>
			<button
				type="button"
				class="dialog-close"
				aria-label="Close"
				disabled={saving}
				onclick={() => editor.close()}
			>
				<Icon name="close" />
			</button>
		</div>
		<form
			method="POST"
			use:enhance={({ cancel }) => {
				if (saving) return cancel();
				saving = true;
				editError = '';
				return async ({ result, update }) => {
					try {
						if (result.type === 'success') {
							await update({ reset: false });
							editor.close();
						} else if (result.type === 'redirect') {
							editor.close();
							await update();
						} else if (result.type === 'failure')
							editError =
								typeof result.data?.message === 'string'
									? result.data.message
									: 'Could not save the activity.';
						else
							editError =
								'Save unconfirmed. Reload and check the activity before submitting again.';
					} finally {
						saving = false;
					}
				};
			}}
		>
			<input type="hidden" name="op" value={selected ? 'edit' : 'create'} />
			{#if selected}<input type="hidden" name="id" value={selected.id} />{/if}
			<ActivityFields row={selected} candidates={data.rows} {saving} />
			{#if editError}<p role="alert">{editError}</p>{/if}
		</form>
	{/if}
</dialog>

<style>
	dialog {
		width: min(26rem, 85vw);
		max-height: 85dvh;
		border: 1px solid var(--outline-soft);
		border-radius: 12px;
		background: var(--surface);
		color: inherit;
		padding: clamp(1rem, 4vw, 1.75rem);
	}
	.dialog-heading {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.5rem;
	}

	.new-activity {
		justify-content: flex-end;
	}
	.new-activity button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	form[hidden] {
		display: none;
	}
	section {
		border: 1px solid var(--outline-soft);
		border-radius: var(--radius);
		padding: var(--space-1) var(--space-3);
		margin-block: 0 var(--space-2);
		background: var(--surface);
		display: grid;
		grid-template-columns: var(--activity-control-width) minmax(0, 1fr) auto;
		gap: var(--space-2);
		align-items: center;
	}
	h2 {
		grid-column: 2;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		font-size: 1rem;
		font-weight: 500;
		overflow-wrap: anywhere;
	}
	.activity-icon {
		display: grid;
		flex: none;
	}
	.grip {
		grid-column: 1;
		grid-row: 1;
		width: var(--activity-control-width);
		min-height: var(--control-size);
		padding: 0;
		display: grid;
		place-items: center;
		border: 0;
		background: transparent;
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	.grip:enabled {
		cursor: grab;
	}
	.dragging .grip:enabled {
		cursor: grabbing;
	}
	.drop {
		background: var(--focus-surface);
	}
	.actions {
		grid-column: 3;
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		align-items: center;
		gap: 0.35rem;
	}
	.actions button[aria-label='Delete'] {
		color: var(--danger);
	}
	.actions form {
		margin: 0;
	}
	.actions button {
		display: grid;
		place-items: center;
		width: 44px;
		padding: 0;
	}
	.row-toggle,
	.actions button span {
		display: none;
	}
	@media (min-width: 721px) and (hover: hover) and (pointer: fine) {
		section:not(:hover):not(:focus-within):not(.dragging) .actions {
			opacity: 0;
			pointer-events: none;
		}
	}
	@media (max-width: 720px), (hover: none), (pointer: coarse) {
		h2 {
			position: relative;
			grid-column: 2 / -1;
			min-height: var(--control-size);
		}
		.row-toggle {
			display: block;
			position: absolute;
			inset: 0;
			width: 100%;
			background: transparent;
			border: 0;
		}
		.actions:not(.expanded) {
			display: none;
		}
		.actions.expanded {
			grid-column: 1 / -1;
			justify-content: stretch;
			flex-wrap: wrap;
			padding-block: 4px;
		}
		.actions form,
		.actions > button {
			flex: 1;
		}
		.actions button {
			display: flex;
			align-items: center;
			justify-content: center;
			gap: 4px;
			width: 100%;
		}
		.actions button span {
			display: inline;
		}

		section {
			column-gap: var(--space-1);
			padding-inline: var(--space-1);
		}
		.activity-name {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.actions {
			flex-wrap: nowrap;
			gap: 0;
		}
	}
</style>
