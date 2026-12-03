<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { PlanLabel, SketchMap } from '#lib/shared/map/plan.ts';
	import { drawSketch } from './mapSketch.ts';

	/**
	 * The room viewer's map (docs/dev/room-viewer.md#the-map): the whole of a fixed map, drawn as
	 * the explorer's map draws it with every block sketched, a depth at a time. Each room's name is
	 * a link to it in the viewer; pointing at one outlines the room. Drag to move, scroll to zoom.
	 */
	interface Props {
		map: SketchMap;
		/** The rooms with an export to show (the rest are named, not linked). */
		exported: ReadonlySet<string>;
	}

	let { map, exported }: Props = $props();

	/** Where the map was left, kept for the tab: the depth, the middle and the zoom. */
	const STORE = 'undercroft.roomViewer.map';
	interface View {
		depth: number;
		x: number;
		z: number;
		zoom: number;
	}

	let canvas = $state<HTMLCanvasElement>();
	let width = $state(0);
	let height = $state(0);
	let view = $state<View | null>(null);
	let hovered = $state<PlanLabel | null>(null);

	const drawn = $derived(new Uint8Array(map.plan.blocks.length).fill(1));
	const depth = $derived(view?.depth ?? map.depths[0] ?? 1);
	const names = $derived(
		map.labels.filter(
			(label): label is PlanLabel & { room: NonNullable<PlanLabel['room']> } =>
				!!label.room && label.depth === depth
		)
	);

	/** The whole of a depth on the page, with a little margin. */
	function fit(to: number): View {
		const d = map.plan.depths.get(to);
		if (!d || !width || !height) return { depth: to, x: 0, z: 0, zoom: 2 };
		const zoom = Math.min(width / (d.w + 8), height / (d.h + 8));
		return { depth: to, x: d.x0 + d.w / 2, z: d.z0 + d.h / 2, zoom };
	}

	function show(to: number): void {
		hovered = null;
		view = fit(to);
	}

	onMount(() => {
		try {
			const kept = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as View | null;
			if (kept && map.depths.includes(kept.depth)) view = kept;
		} catch {
			// Nothing usable kept: it opens fitted to the first depth.
		}
	});

	// Fit once the page has a size, unless a view was kept.
	$effect(() => {
		if (!view && width && height) view = fit(map.depths[0] ?? 1);
	});

	$effect(() => {
		if (view) sessionStorage.setItem(STORE, JSON.stringify(view));
	});

	$effect(() => {
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx || !width || !height || !view) return;
		const ratio = window.devicePixelRatio || 1;
		const w = Math.round(width * ratio);
		const h = Math.round(height * ratio);
		if (canvas.width !== w || canvas.height !== h) {
			canvas.width = w;
			canvas.height = h;
		}
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		drawSketch(ctx, width, height, view, {
			map,
			drawn,
			self: null,
			marks: [],
			names: false,
			highlight: hovered?.room?.area ?? null
		});
	});

	/** Where a world point is on the page, in CSS pixels. */
	function screen([x, z]: [number, number], v: View): [number, number] {
		return [(x - v.x) * v.zoom + width / 2, (z - v.z) * v.zoom + height / 2];
	}

	function unhover(label: PlanLabel): void {
		if (hovered === label) hovered = null;
	}

	let drag: { x: number; y: number } | null = null;
	function dragStart(event: PointerEvent): void {
		if (event.button !== 0) return;
		drag = { x: event.clientX, y: event.clientY };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}
	function dragMove(event: PointerEvent): void {
		if (!drag || !view) return;
		view = {
			...view,
			x: view.x - (event.clientX - drag.x) / view.zoom,
			z: view.z - (event.clientY - drag.y) / view.zoom
		};
		drag = { x: event.clientX, y: event.clientY };
	}
	function dragEnd(): void {
		drag = null;
	}

	/** Zoom about the point under the pointer, so it stays put. */
	function wheel(event: WheelEvent): void {
		event.preventDefault();
		if (!view) return;
		const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
		const zoom = Math.max(0.5, Math.min(40, view.zoom * factor));
		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const px = event.clientX - rect.left - width / 2;
		const pz = event.clientY - rect.top - height / 2;
		view = {
			...view,
			x: view.x + px / view.zoom - px / zoom,
			z: view.z + pz / view.zoom - pz / zoom,
			zoom
		};
	}

	const fontSize = (label: PlanLabel, zoom: number): number =>
		label.kind === 'minor'
			? Math.round(Math.max(10, Math.min(15, zoom * 1.1)))
			: Math.round(Math.max(12, Math.min(18, zoom * 1.6)));
</script>

<div class="room-map">
	<div class="depths" role="tablist" aria-label="Depth">
		{#each map.depths as d (d)}
			<button
				type="button"
				role="tab"
				aria-selected={d === depth}
				class:on={d === depth}
				onclick={() => show(d)}>Depth {d}</button
			>
		{/each}
		<button type="button" class="fit" onclick={() => show(depth)}>Fit</button>
	</div>
	<div class="page" bind:clientWidth={width} bind:clientHeight={height}>
		<canvas
			bind:this={canvas}
			aria-label="The map, depth {depth}"
			onpointerdown={dragStart}
			onpointermove={dragMove}
			onpointerup={dragEnd}
			onpointercancel={dragEnd}
			onwheel={wheel}
		></canvas>
		{#if view}
			{@const v = view}
			{#each names as label (label.room.name)}
				{@const [left, top] = screen(label.at, v)}
				{#if left > -100 && left < width + 100 && top > -20 && top < height + 20}
					{#if exported.has(label.room.name)}
						<a
							class="name"
							class:minor={label.kind === 'minor'}
							style:left="{left}px"
							style:top="{top}px"
							style:font-size="{fontSize(label, v.zoom)}px"
							href={resolve('/dev/room/[room]', { room: label.room.name })}
							title={label.room.name}
							onpointerenter={() => (hovered = label)}
							onpointerleave={() => unhover(label)}
							onfocus={() => (hovered = label)}
							onblur={() => unhover(label)}>{label.text}</a
						>
					{:else}
						<span
							class="name missing"
							class:minor={label.kind === 'minor'}
							style:left="{left}px"
							style:top="{top}px"
							style:font-size="{fontSize(label, v.zoom)}px">{label.text}</span
						>
					{/if}
				{/if}
			{/each}
		{/if}
	</div>
	<p class="legend">
		Drag to move, scroll to zoom. A name is a link to its room; a faded one has no export yet.
	</p>
</div>

<style>
	.room-map {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.depths {
		display: flex;
		gap: 0.4rem;
	}

	.depths button {
		font: inherit;
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 6px;
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}

	.depths button.on {
		background: var(--border);
	}

	.depths .fit {
		margin-left: auto;
	}

	.page {
		position: relative;
		height: 70vh;
		min-height: 360px;
		border-radius: 10px;
		overflow: hidden;
		box-shadow: inset 0 0 40px rgb(80 60 30 / 0.45);
	}

	canvas {
		display: block;
		width: 100%;
		height: 100%;
		cursor: grab;
		touch-action: none;
	}

	.name {
		position: absolute;
		transform: translate(-50%, -50%);
		white-space: nowrap;
		font-family: Cinzel, serif;
		color: #3b2f24;
		text-decoration: none;
		padding: 0 0.2em;
		border-radius: 3px;
	}

	a.name:hover,
	a.name:focus-visible {
		color: #8c2f22;
		background: rgb(230 219 193 / 0.85);
		text-decoration: underline;
		outline: none;
	}

	.legend {
		margin: 0;
		font-size: 0.85rem;
		color: var(--muted);
	}

	.name.minor {
		font-style: italic;
	}

	.name.missing {
		color: rgb(59 47 36 / 0.45);
		pointer-events: none;
	}
</style>
