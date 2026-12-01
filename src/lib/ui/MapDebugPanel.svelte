<script lang="ts">
	import { bindingLabel, type Action } from '#lib/game/input/actions.ts';
	import { settings } from '#lib/settings/settings.svelte.ts';

	/**
	 * Dev only: down the left of the map view, the expedition's seed (what the map rolled: its
	 * lootables, its creatures' spots) and the free camera's keys. See docs/dev/admin.md.
	 */
	let { seed, freecam }: { seed: number | null; freecam: boolean } = $props();

	/** An action's first key, as bound now. */
	const key = (action: Action): string => {
		const code = settings.bindings[action][0];
		return code ? bindingLabel(code) : 'unbound';
	};
</script>

<aside class="panel" aria-label="Map view">
	<h2>Seed {seed ?? '—'}</h2>
	{#if freecam}
		<p>
			{key('interact')}: move your body here<br />
			{key('reload')}: camera back to your body<br />
			{key('toggleFreecam')}: back into your body
		</p>
	{:else}
		<p>{key('toggleFreecam')}: free camera</p>
	{/if}
</aside>

<style>
	.panel {
		position: fixed;
		top: 50%;
		left: 8px;
		transform: translateY(-50%);
		width: 15rem;
		padding: 10px 12px;
		font:
			12px/1.45 ui-monospace,
			monospace;
		color: #e6e6e6;
		background: rgb(0 0 0 / 0.7);
		border-radius: 4px;
		pointer-events: none;
		z-index: 10;
	}

	h2 {
		margin: 0 0 6px;
		font-size: 13px;
		font-weight: 600;
	}

	p {
		margin: 10px 0 0;
		color: #8a8a8a;
	}
</style>
