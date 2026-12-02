<script lang="ts">
	/**
	 * A mark round the crosshair as your blow or shot lands (docs/dev/combat.md#hit-feedback): four
	 * short strokes that flash and fade, red for a kill. Shown again for each hit (`{#key}`).
	 * Off in the Accessibility settings (`hitMarker`).
	 */
	interface Props {
		kill: boolean;
	}

	let { kill }: Props = $props();
</script>

<div class="marker" class:kill aria-hidden="true">
	<span></span><span></span><span></span><span></span>
</div>

<style>
	.marker {
		position: fixed;
		left: 50%;
		top: 50%;
		width: 26px;
		height: 26px;
		margin: -13px 0 0 -13px;
		pointer-events: none;
		animation: fade 0.35s ease-out forwards;
	}

	span {
		position: absolute;
		width: 8px;
		height: 2px;
		background: rgb(255 255 255 / 0.9);
		border-radius: 1px;
	}

	.kill span {
		background: rgb(230 70 50 / 0.95);
	}

	/* Four strokes on the diagonals, pointing in at the crosshair. */
	span:nth-child(1) {
		left: 0;
		top: 4px;
		transform: rotate(45deg);
	}

	span:nth-child(2) {
		right: 0;
		top: 4px;
		transform: rotate(-45deg);
	}

	span:nth-child(3) {
		left: 0;
		bottom: 4px;
		transform: rotate(-45deg);
	}

	span:nth-child(4) {
		right: 0;
		bottom: 4px;
		transform: rotate(45deg);
	}

	@keyframes fade {
		from {
			opacity: 1;
			transform: scale(0.8);
		}
		to {
			opacity: 0;
			transform: scale(1.1);
		}
	}
</style>
