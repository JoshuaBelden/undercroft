<script lang="ts">
	import type { Preset } from '#lib/content/player/wardrobe.ts';
	import { cleanColor } from '#lib/shared/player/look.ts';
	import { hexToHsv, hsvToHex, type Hsv } from './hsv.ts';

	/**
	 * Any colour: a square of saturation and brightness for the mouse, and a slider each for hue,
	 * saturation and brightness (left and right on a controller step them, like any slider), a hex
	 * field, and presets a click away. With `asMade`, a button leaves the thing its own colour.
	 * See docs/dev/player.md#the-look.
	 */
	interface Props {
		/** What it colours, for the screen reader. */
		label: string;
		/** The colour, `#rrggbb`; null: as made. */
		value: string | null;
		/** The colour shown while it is as made (the texture's own isn't known here). */
		shown: string;
		presets: readonly Preset[];
		/** Offer "As made" (no tint). */
		asMade: boolean;
		onset: (color: string | null) => void;
	}

	let { label, value, shown, presets, asMade, onset }: Props = $props();

	// The picker's own hue, saturation and brightness: a grey or black has no hue of its own, so
	// the hue is kept while the colour is one, rather than read back from it.
	let hsv = $state<Hsv>({ h: 0, s: 0, v: 0 });
	$effect(() => {
		const hex = value ?? shown;
		if (hsvToHex(hsv) === hex) return;
		const read = hexToHsv(hex);
		hsv = read.s === 0 || read.v === 0 ? { ...read, h: hsv.h } : read;
	});

	/** What the hex field holds: the colour, until it is typed over. */
	let hexText = $derived(value ?? '');

	function set(next: Partial<Hsv>): void {
		hsv = { ...hsv, ...next };
		onset(hsvToHex(hsv));
	}

	const hueColor = $derived(`hsl(${hsv.h} 100% 50%)`);
	const current = $derived(hsvToHex(hsv));

	let square: HTMLDivElement;

	function pick(event: PointerEvent): void {
		const box = square.getBoundingClientRect();
		const s = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
		const v = Math.min(1, Math.max(0, 1 - (event.clientY - box.top) / box.height));
		set({ s, v });
	}

	function down(event: PointerEvent): void {
		square.setPointerCapture(event.pointerId);
		pick(event);
	}

	function move(event: PointerEvent): void {
		if (square.hasPointerCapture(event.pointerId)) pick(event);
	}

	function typed(): void {
		const color = cleanColor(hexText.startsWith('#') ? hexText : '#' + hexText);
		if (color) onset(color);
		else hexText = value ?? '';
	}
</script>

<div class="picker" role="group" aria-label="{label} colour">
	<div
		class="square"
		bind:this={square}
		style:--hue={hueColor}
		onpointerdown={down}
		onpointermove={move}
		aria-hidden="true"
	>
		<span class="mark" style:left="{hsv.s * 100}%" style:top="{(1 - hsv.v) * 100}%"></span>
	</div>
	<div class="sliders">
		<label class="slider">
			<span>Hue</span>
			<input
				type="range"
				class="hue"
				min="0"
				max="360"
				step="3"
				value={Math.round(hsv.h)}
				oninput={(e) => set({ h: Number(e.currentTarget.value) })}
			/>
		</label>
		<label class="slider">
			<span>Saturation</span>
			<input
				type="range"
				min="0"
				max="100"
				step="2"
				value={Math.round(hsv.s * 100)}
				style:--track="linear-gradient(to right, {hsvToHex({ ...hsv, s: 0 })}, {hsvToHex({
					...hsv,
					s: 1
				})})"
				oninput={(e) => set({ s: Number(e.currentTarget.value) / 100 })}
			/>
		</label>
		<label class="slider">
			<span>Brightness</span>
			<input
				type="range"
				min="0"
				max="100"
				step="2"
				value={Math.round(hsv.v * 100)}
				style:--track="linear-gradient(to right, #000, {hsvToHex({ ...hsv, v: 1 })})"
				oninput={(e) => set({ v: Number(e.currentTarget.value) / 100 })}
			/>
		</label>
		<div class="hex">
			<span class="chip" style:--chip={current} class:own={value === null}></span>
			<input
				type="text"
				aria-label="{label} colour, hex"
				placeholder={asMade ? 'As made' : '#rrggbb'}
				maxlength="7"
				spellcheck="false"
				bind:value={hexText}
				onchange={typed}
			/>
			{#if asMade}
				<button type="button" disabled={value === null} onclick={() => onset(null)}>As made</button>
			{/if}
		</div>
	</div>
	<div class="presets">
		{#each presets as preset (preset.color)}
			<button
				type="button"
				class="preset"
				aria-label={preset.label}
				aria-pressed={value === preset.color}
				title={preset.label}
				style:--chip={preset.color}
				onclick={() => onset(preset.color)}
			></button>
		{/each}
	</div>
</div>

<style>
	.picker {
		display: grid;
		grid-template-columns: 9em minmax(0, 1fr);
		gap: 10px 14px;
		padding: 10px 0 4px;
	}

	.square {
		position: relative;
		aspect-ratio: 1;
		border-radius: 8px;
		border: 1px solid var(--border);
		background:
			linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, var(--hue));
		cursor: crosshair;
		touch-action: none;
	}

	.mark {
		position: absolute;
		width: 12px;
		height: 12px;
		margin: -7px 0 0 -7px;
		border: 2px solid #fff;
		border-radius: 50%;
		box-shadow: 0 0 2px #000;
		pointer-events: none;
	}

	.sliders {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}

	.slider {
		display: grid;
		grid-template-columns: 6.5em minmax(0, 1fr);
		align-items: center;
		gap: 8px;
		color: var(--muted);
		font-size: 0.9em;
	}

	.slider input {
		--track: #555;
		appearance: none;
		width: 100%;
		height: 14px;
		margin: 0;
		border-radius: 7px;
		border: 1px solid var(--border);
		background: var(--track);
	}

	.slider input.hue {
		--track: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
	}

	.slider input::-webkit-slider-thumb {
		appearance: none;
		width: 14px;
		height: 18px;
		border-radius: 4px;
		border: 2px solid #fff;
		background: transparent;
		box-shadow: 0 0 2px #000;
	}

	.slider input::-moz-range-thumb {
		width: 10px;
		height: 14px;
		border-radius: 4px;
		border: 2px solid #fff;
		background: transparent;
		box-shadow: 0 0 2px #000;
	}

	.slider input:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.hex {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 2px;
	}

	.hex input {
		width: 7.5em;
		padding: 4px 8px;
		font-family: var(--font-mono, monospace);
	}

	.hex button {
		padding: 4px 12px;
		border-radius: 999px;
	}

	.hex button:disabled {
		opacity: 0.45;
		cursor: default;
	}

	.chip {
		width: 26px;
		height: 26px;
		border-radius: 6px;
		border: 1px solid var(--border);
		background: var(--chip);
	}

	/* As made: the texture's own colour, which isn't one colour. */
	.chip.own {
		background: linear-gradient(135deg, #8a7a66 50%, #3b332b 50%);
	}

	.presets {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.preset {
		width: 26px;
		height: 26px;
		padding: 0;
		border-radius: 50%;
		border: 2px solid var(--border);
		background: var(--chip);
	}

	.preset[aria-pressed='true'] {
		border-color: var(--accent, #e8c37a);
		box-shadow: 0 0 0 2px rgb(232 195 122 / 0.35);
	}
</style>
