<script lang="ts">
	import { onMount } from 'svelte';
	import { SURVEY } from '#lib/content/map/survey.ts';
	import type { SketchMap } from '#lib/shared/map/plan.ts';
	import { drawSketch, type SketchContent } from './mapSketch.ts';

	/**
	 * The minimap, bottom right (docs/dev/map.md#the-minimap): your sketchbook's map round where
	 * you stand, north up, while where you stand is drawn in it: a round window, the view behind
	 * dimmed a little, the walls in white. Only to look at: sketching needs the map open. Under it,
	 * the room you are in (the last one, in a passage) and the depth.
	 */
	interface Props {
		map: SketchMap;
		drawn: Uint8Array;
		self: NonNullable<SketchContent['self']>;
		marks: SketchContent['marks'];
		/** The room's name; none before the first room. */
		room: string | null;
		depth: number;
	}

	let { map, drawn, self, marks, room, depth }: Props = $props();

	let canvas = $state<HTMLCanvasElement>();
	const size = SURVEY.minimap.size;

	onMount(() => {
		let frame = 0;
		const loop = (): void => {
			draw();
			frame = requestAnimationFrame(loop);
		};
		frame = requestAnimationFrame(loop);
		return () => cancelAnimationFrame(frame);
	});

	function draw(): void {
		const ctx = canvas?.getContext('2d');
		if (!canvas || !ctx) return;
		const ratio = window.devicePixelRatio || 1;
		const px = Math.round(size * ratio);
		if (canvas.width !== px) {
			canvas.width = px;
			canvas.height = px;
		}
		ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
		drawSketch(
			ctx,
			size,
			size,
			{ x: self.x, z: self.z, zoom: SURVEY.minimap.zoom, depth: self.depth },
			{ map, drawn, self, marks, small: true }
		);
	}
</script>

<div class="minimap" aria-label="Minimap">
	<canvas bind:this={canvas} style:width="{size}px" style:height="{size}px"></canvas>
	<p class="where">
		{#if room}<span class="room">{room}</span>{/if}
		<span class="depth">Depth {depth}</span>
	</p>
</div>

<style>
	.minimap {
		position: fixed;
		right: 16px;
		bottom: 84px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		pointer-events: none;
		z-index: 5;
	}

	/* A round window on the map: the view behind dimmed a little, the drawing in white over it. */
	canvas {
		display: block;
		border-radius: 50%;
		border: 1px solid rgb(226 220 204 / 0.35);
		background: rgb(0 0 0 / 0.35);
	}

	.where {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin: 0;
		color: #efe6d6;
		text-shadow: 0 1px 3px rgb(0 0 0 / 0.9);
	}

	.room {
		font: 15px var(--font-lore);
	}

	.depth {
		font: 11px var(--font-ui);
		letter-spacing: 0.15em;
		text-transform: uppercase;
		color: var(--muted);
	}
</style>
