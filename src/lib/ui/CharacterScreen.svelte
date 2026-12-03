<script lang="ts">
	import {
		BODIES,
		piecesFor,
		PRESETS,
		slotsOf,
		wearOf,
		type BodyId,
		type SliderDef,
		type TintPart,
		type WearId,
		type WearSlot
	} from '#lib/content/player/wardrobe.ts';
	import {
		defaultWear,
		inDress,
		SLIDER_STEP,
		sliderMin,
		tintOf,
		wearing,
		type Look
	} from '#lib/shared/player/look.ts';
	import CharacterPreview from './CharacterPreview.svelte';
	import ColorPicker from './ColorPicker.svelte';

	/**
	 * The Character screen (docs/dev/player.md#the-look): the explorer turning on the left, and on
	 * the right a row per choice (body, face, what is worn in each slot), a slider per part of the
	 * face and body that can be shaped, and a colour per part that can be tinted (opening a picker
	 * of any colour). A change goes to `onchange` at once (tried on, shown in the preview); Apply
	 * keeps it.
	 */
	interface Props {
		look: Look;
		/** A choice was made: the look as it now is (tried on, not saved). */
		onchange: (look: Look) => void;
		/** Why the last Apply didn't save, if it didn't. */
		error?: string;
		/** The look shown differs from the saved one: Apply and Revert are on. */
		changed?: boolean;
		/** Apply is under way. */
		saving?: boolean;
		/** Save the look and show it to the party; or go back to the saved one. */
		onapply: () => void;
		onrevert: () => void;
	}

	let {
		look,
		onchange,
		error = '',
		changed = false,
		saving = false,
		onapply,
		onrevert
	}: Props = $props();

	const BODY_IDS = Object.keys(BODIES) as BodyId[];
	/** What each slot's row is called. */
	const SLOT_LABELS: Record<WearSlot, string> = {
		hair: 'Hair',
		shirt: 'Shirt',
		pants: 'Pants',
		jacket: 'Outer layer',
		boots: 'Boots'
	};
	const PART_LABELS: Record<TintPart, string> = {
		skin: 'Skin',
		hair: 'Hair colour',
		shirt: 'Shirt colour',
		pants: 'Pants colour',
		jacket: 'Outer layer colour',
		boots: 'Boots colour'
	};
	/** The colour a chip shows for a part left as made (the texture's own isn't known here). */
	const AS_MADE = '#8a7a66';

	const slots = $derived(slotsOf(look.body));
	const sliders = $derived(BODIES[look.body].sliders as readonly SliderDef[]);
	const faceSliders = $derived(sliders.filter((s) => s.part === 'face'));
	const bodySliders = $derived(sliders.filter((s) => s.part === 'body'));

	/** The choices for a slot: its pieces, then nothing. */
	function choices(slot: WearSlot): (WearId | null)[] {
		return [...piecesFor(look.body, slot), null];
	}

	/** One step along a list, round from the end to the start. */
	function stepped<T>(list: readonly T[], at: T, by: number): T {
		const i = list.indexOf(at);
		return list[(i + by + list.length) % list.length];
	}

	function change(next: Partial<Look>): void {
		onchange({ ...look, ...next });
	}

	/** Another body has its own face, sliders and pieces: it starts as made, in its first pieces. */
	function stepBody(by: number): void {
		const body = stepped(BODY_IDS, look.body, by);
		change({ body, face: 0, shape: {}, wear: defaultWear(body) });
	}

	function stepFace(by: number): void {
		const faces = BODIES[look.body].faces;
		change({ face: (look.face + by + faces) % faces });
	}

	function stepWear(slot: WearSlot, by: number): void {
		// In a dress the pants row starts from nothing: a step puts pants on (and the dress off).
		const at = look.wear[slot] ?? null;
		change({ wear: wearing(look.body, look.wear, slot, stepped(choices(slot), at, by)) });
	}

	function slide(id: string, value: number): void {
		const shape = { ...look.shape };
		if (value === 0) delete shape[id];
		else shape[id] = value;
		change({ shape });
	}

	function resetShape(): void {
		change({ shape: {} });
	}

	function tint(part: TintPart, color: string | null): void {
		const tints = { ...look.tints };
		if (color) tints[part] = color;
		else delete tints[part];
		change({ tints });
	}

	/** The parts that can be coloured now: the skin, and each slot with something in it. */
	const parts = $derived(
		(['skin', ...slots] as TintPart[]).filter((part) => part === 'skin' || look.wear[part])
	);

	/** The part whose picker is open, if any: one at a time. */
	let open = $state<TintPart | null>(null);
	$effect(() => {
		if (open && !parts.includes(open)) open = null;
	});

	/** A slider's value as words: how far from the middle, as a percentage. */
	function sliderText(value: number): string {
		const percent = Math.round(value * 100);
		return percent > 0 ? `+${percent}` : String(percent);
	}
</script>

<div class="character">
	<section class="panel stage" aria-label="Preview">
		<CharacterPreview {look} />
	</section>
	<section class="panel choices" aria-labelledby="character-title">
		<h2 id="character-title">Explorer</h2>
		<p class="note">
			How your party sees you, on the Expedition page and underground. Apply to keep a change.
		</p>
		<div class="apply">
			<button type="button" class="go" disabled={!changed || saving} onclick={onapply}>
				{saving ? 'Saving...' : 'Apply'}
			</button>
			<button type="button" disabled={!changed || saving} onclick={onrevert}>Revert</button>
		</div>
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<div class="rows">
			<div class="row">
				<span class="label">Body</span>
				<div class="stepper" data-pad-stepper>
					<button type="button" aria-label="Previous body" onclick={() => stepBody(-1)}>◀</button>
					<span class="value">{BODIES[look.body].label}</span>
					<button type="button" aria-label="Next body" onclick={() => stepBody(1)}>▶</button>
				</div>
			</div>
			<div class="row">
				<span class="label">Face</span>
				<div class="stepper" data-pad-stepper>
					<button type="button" aria-label="Previous face" onclick={() => stepFace(-1)}>◀</button>
					<span class="value">{look.face + 1} of {BODIES[look.body].faces}</span>
					<button type="button" aria-label="Next face" onclick={() => stepFace(1)}>▶</button>
				</div>
			</div>
			{#each [{ title: 'Face shape', list: faceSliders }, { title: 'Body shape', list: bodySliders }] as group (group.title)}
				{#if group.list.length}
					<h3 class="group">
						{group.title}
						{#if group.title === 'Face shape'}
							<button
								type="button"
								class="reset"
								disabled={Object.keys(look.shape).length === 0}
								onclick={resetShape}>Reset shape</button
							>
						{/if}
					</h3>
					{#each group.list as slider (slider.id)}
						{@const value = look.shape[slider.id] ?? 0}
						<label class="row">
							<span class="label">{slider.label}</span>
							<span class="slide">
								<input
									type="range"
									min={sliderMin(slider)}
									max="1"
									step={SLIDER_STEP}
									{value}
									oninput={(e) => slide(slider.id, Number(e.currentTarget.value))}
								/>
								<span class="amount">{sliderText(value)}</span>
							</span>
						</label>
					{/each}
				{/if}
			{/each}
			<h3 class="group">Clothes</h3>
			{#each slots as slot (slot)}
				{@const id = look.wear[slot]}
				{@const label = SLOT_LABELS[slot]}
				<div class="row">
					<span class="label">{label}</span>
					<div class="stepper" data-pad-stepper>
						<button
							type="button"
							aria-label="Previous {label.toLowerCase()}"
							onclick={() => stepWear(slot, -1)}>◀</button
						>
						<span class="value"
							>{id
								? (wearOf(look.body, id)?.label ?? id)
								: slot === 'pants' && inDress(look.body, look.wear)
									? 'The dress'
									: 'None'}</span
						>
						<button
							type="button"
							aria-label="Next {label.toLowerCase()}"
							onclick={() => stepWear(slot, 1)}>▶</button
						>
					</div>
				</div>
			{/each}
			<h3 class="group">Colours</h3>
			{#each parts as part (part)}
				{@const color = part === 'skin' ? tintOf(look, part) : (look.tints[part] ?? null)}
				<div class="row colour" class:open={open === part}>
					<span class="label">{PART_LABELS[part]}</span>
					<button
						type="button"
						class="pick"
						aria-expanded={open === part}
						onclick={() => (open = open === part ? null : part)}
					>
						<span class="chip" class:own={!color} style:--chip={color ?? AS_MADE}></span>
						<span>{color ?? 'As made'}</span>
					</button>
					{#if open === part}
						<div class="picker">
							<ColorPicker
								label={PART_LABELS[part]}
								value={color}
								shown={color ?? AS_MADE}
								presets={PRESETS[part]}
								asMade={part !== 'skin'}
								onset={(c) => tint(part, c)}
							/>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</section>
</div>

<style>
	.character {
		width: min(1200px, 100%);
		box-sizing: border-box;
		margin: 24px auto 84px;
		padding: 0 16px;
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		gap: 16px;
	}

	/* As tall as the window allows, like the Library's and the Loadout page's panels. */
	.panel {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		height: calc(100vh - 170px);
		padding: 18px 24px 24px;
		border: 1px solid var(--border);
		border-radius: 18px;
		background: rgb(14 12 10 / 0.55);
		backdrop-filter: blur(6px);
		min-width: 0;
	}

	h2 {
		margin: 0 0 6px;
		font-family: var(--font-display);
	}

	.note {
		margin: 0 0 14px;
		color: var(--muted);
	}

	.apply {
		display: flex;
		gap: 10px;
		margin: 0 0 14px;
	}

	.apply button {
		padding: 8px 22px;
		border-radius: 999px;
		font-weight: 600;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}

	.apply .go:not(:disabled) {
		border-color: var(--launch);
		background: var(--launch);
		color: #14110f;
	}

	.apply button:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.error {
		margin: 0 0 12px;
		color: var(--danger, #e07a6a);
	}

	.rows {
		display: flex;
		flex-direction: column;
		gap: 10px;
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding-right: 6px;
		scrollbar-width: thin;
		scrollbar-color: var(--border) transparent;
	}

	.row {
		display: grid;
		grid-template-columns: 11em minmax(0, 1fr);
		align-items: center;
		gap: 16px;
		padding: 8px 10px;
		border-radius: 12px;
		background: rgb(255 255 255 / 0.02);
	}

	.label {
		color: var(--muted);
	}

	.stepper {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.value {
		min-width: 9em;
		text-align: center;
	}

	.group {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 10px 0 0;
		font-size: 0.85em;
		font-weight: 600;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--muted);
	}

	.reset {
		padding: 2px 12px;
		border-radius: 999px;
		font-size: 0.9em;
		letter-spacing: normal;
		text-transform: none;
	}

	.reset:disabled {
		opacity: 0.45;
		cursor: default;
	}

	.slide {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 3em;
		align-items: center;
		gap: 10px;
	}

	.slide input {
		width: 100%;
		margin: 0;
	}

	.amount {
		text-align: right;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}

	.pick {
		justify-self: start;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 4px 14px 4px 6px;
		border-radius: 999px;
		font-family: var(--font-mono, monospace);
	}

	.chip {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		border: 1px solid var(--border);
		background: var(--chip);
	}

	/* As made: the texture's own colour, which isn't one colour. */
	.chip.own {
		background: linear-gradient(135deg, #8a7a66 50%, #3b332b 50%);
	}

	.colour .picker {
		grid-column: 1 / -1;
	}

	@media (max-width: 800px) {
		.character {
			grid-template-columns: 1fr;
		}

		.panel.stage {
			height: 50vh;
		}
	}
</style>
