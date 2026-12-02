import * as THREE from 'three';
import { DISTANT_SHOT } from '#lib/content/audio/sounds.ts';
import type { SoundId } from '#lib/content/audio/sounds.ts';
import { HANDS, heldDef, ITEMS, type MeleeSpec } from '#lib/content/items.ts';
import { rumble } from '#lib/game/input/gamepad.ts';
import { settings } from '#lib/settings/settings.svelte.ts';
import { Effects } from '#lib/game/items/Effects.ts';
import { held } from '#lib/shared/items/inventory.ts';
import type { GameEvent } from '#lib/shared/items/types.ts';
import { THROW_DRAW } from '#lib/shared/items/weapons.ts';
import type { Vec3 } from '#lib/shared/map/types.ts';
import type { PlayerState } from '#lib/shared/player/types.ts';
import type { PlayContext, PlayFeature } from './feature.ts';

/**
 * Weapons (docs/dev/items.md): your own shots, swings and throws at once from the predicted
 * simulation (sound, recoil, rumble, the flash), everyone else's and what they hit from the tick.
 */
export class Combat implements PlayFeature {
	private effects = new Effects();
	private muzzle = new THREE.Vector3();
	/** The held item's action last frame (to start reload and swing sounds). */
	private lastAction = 'none';
	/** A throw was drawn back all the way last frame (for the click that says it's ready). */
	private throwReady = false;

	constructor(private ctx: PlayContext) {
		ctx.engine.scene.add(this.effects.root);
	}

	/** Instant feedback for what the local (predicted) simulation did. */
	self(state: PlayerState): void {
		const { sounds, player, body, head, headlamp } = this.ctx;
		for (const event of player.drainEvents()) {
			if (event.kind === 'shot') {
				const gun = ITEMS[event.item]?.firearm;
				if (gun) sounds.play(gun.sound);
				// The kick throws your aim up and a little aside: you bring it back down yourself.
				if (gun) player.kick(gun.recoil.pitch, (Math.random() * 2 - 1) * gun.recoil.yaw);
				const heavy = (gun?.pellets ?? 1) > 1;
				rumble(heavy ? 'heavyShot' : 'shot');
				// A bow or a sling has no flash and no smoke: only powder does.
				if (!gun || gun.projectile) continue;
				// At the barrel of the gun your body holds; until it is drawn (or when the body
				// isn't: in the water), just in front of your eyes.
				const at =
					body.muzzle(this.muzzle) ??
					this.muzzle.set(0.12, -0.1, -0.7).applyMatrix4(head.matrixWorld);
				this.effects.shot(at, event.direction, { own: true, heavy });
				headlamp.flash();
			} else if (event.kind === 'empty') {
				sounds.play('gun.empty');
			} else if (event.kind === 'throw') {
				const spec = ITEMS[event.item]?.throwable;
				if (spec) sounds.play(spec.sound);
			} else if (event.kind === 'dodge') {
				// A quick step aside: the feet, and a dip of the view the way you went.
				sounds.play('player.dodge');
				player.kick(-0.015, 0);
			} else if (event.kind === 'shove') {
				sounds.play('player.shove');
				player.kick(0.02, 0);
			}
		}
		const action = state.weapon.action;
		const ready = action === 'draw' && state.weapon.time >= THROW_DRAW;
		if (ready && !this.throwReady) {
			sounds.play('throw.ready');
			rumble('throwReady');
		}
		this.throwReady = ready;
		if (action !== this.lastAction) {
			if (action === 'reload') {
				const gun = ITEMS[held(state.inventory)?.item ?? '']?.firearm;
				if (gun) sounds.play(gun.reloadSound);
			}
			if (action === 'swing') {
				const swung = heldDef(held(state.inventory)?.item ?? HANDS.id);
				const sound = swingSound(swung?.melee, 'swing', 'melee.swing');
				if (sound) sounds.play(sound);
			}
			// Drawing back a throw that is lit first (an oil bottle's rag).
			if (action === 'draw') {
				const light = ITEMS[held(state.inventory)?.item ?? '']?.throwable?.light;
				if (light) sounds.play(light);
			}
			this.lastAction = action;
		}
	}

	/** Other players' weapons, and what anyone's hit. */
	event(event: GameEvent): void {
		const { sounds, client, head, remote, creatures } = this.ctx;
		const self = client.playerId;
		switch (event.kind) {
			case 'shot': {
				if (event.player !== self) {
					const gun = ITEMS[event.item]?.firearm;
					const distance = Math.hypot(
						event.origin[0] - head.position.x,
						event.origin[1] - head.position.y,
						event.origin[2] - head.position.z
					);
					// Close, the gun itself; far off, the rolling distant report; between, both.
					const far = Math.min(1, Math.max(0, (distance - DISTANT_SHOT.from) / DISTANT_SHOT.span));
					if (gun && far < 1) sounds.playAt(gun.sound, event.origin, 1 - far, 10);
					if (far > 0) sounds.playAt('gun.distant', event.origin, far, DISTANT_SHOT.refDistance);
					const toward: [number, number, number] = [
						event.end[0] - event.origin[0],
						event.end[1] - event.origin[1],
						event.end[2] - event.origin[2]
					];
					// From the barrel of the gun in their hands; until it is drawn, out in front of
					// their eyes, near where it would be.
					const length = Math.hypot(...toward) || 1;
					if (gun?.projectile) break;
					const barrel = remote.muzzle(event.player, this.muzzle);
					const at: Vec3 = barrel
						? [barrel.x, barrel.y, barrel.z]
						: (event.origin.map((v, i) => v + (toward[i] / length) * 0.6) as Vec3);
					this.effects.shot(at, toward, { own: false, heavy: (gun?.pellets ?? 1) > 1 });
					remote.flash(event.player);
				}
				this.effects.impact(event.end, event.creature);
				if (!event.creature) sounds.playAt('bullet.impact', event.end, 1, 2);
				break;
			}
			case 'swing': {
				// A weapon's own swing and hit (a hatchet, a sledgehammer), none for bare hands, else
				// the usual ones.
				const melee = heldDef(event.item)?.melee;
				// Your own swing into nothing: the whiff of a miss (its whoosh already played).
				const sound =
					event.hit === 'creature'
						? swingSound(melee, 'hit', 'melee.hit.creature')
						: event.hit === 'wall'
							? swingSound(melee, 'hit', 'melee.hit')
							: event.player !== self
								? swingSound(melee, 'swing', 'melee.swing')
								: 'melee.miss';
				// Yours landing is in your hands, full; anyone else's where they swung.
				if (sound && event.player === self && event.hit === 'creature') sounds.play(sound);
				else if (sound) sounds.playAt(sound, event.origin, 1, 3);
				// Yours landing: a jolt in the hands.
				if (event.player === self && event.hit === 'creature') rumble('landed');
				break;
			}
			case 'shove':
				if (event.player !== self) sounds.playAt('player.shove', event.position, 1, 3);
				else if (event.hits > 0) rumble('shoved');
				break;
			case 'dodge':
				if (event.player !== self) sounds.playAt('player.dodge', event.position, 1, 3);
				break;
			case 'playerHit': {
				if (event.player !== self) break;
				// Struck: the view knocked away from the blow (the flash and shake are the vitals').
				const { yaw } = this.ctx.player.look();
				const dx = this.ctx.head.position.x - event.from[0];
				const dz = this.ctx.head.position.z - event.from[2];
				const across = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
				const scale = Math.min(1, event.amount / 40) * settings.graphics.cameraShake;
				this.ctx.player.kick(0.04 * scale, Math.sign(across) * 0.05 * scale);
				break;
			}
			case 'throw': {
				const spec = ITEMS[event.item]?.throwable;
				if (spec && event.player !== self) sounds.playAt(spec.sound, event.origin, 1, 3);
				break;
			}
			case 'land': {
				const spec = ITEMS[event.item]?.throwable;
				if (spec) sounds.playAt(spec.land, event.position, 1, 4);
				break;
			}
			case 'break': {
				// A coat torn through, a brick used up, or a weapon worn out (broken now).
				const def = ITEMS[event.item];
				if (def?.defense) sounds.playAt('defense.torn', event.position, 1, 3);
				else if (def?.melee?.breaksAfter) sounds.playAt('brick.break', event.position, 1, 3);
				else sounds.playAt('item.break', event.position, 1, 3);
				break;
			}
			case 'reload': {
				const gun = ITEMS[event.item]?.firearm;
				if (gun && event.player !== self) sounds.playAt(gun.reloadSound, event.position, 1, 3);
				break;
			}
			case 'empty':
				if (event.player !== self) sounds.playAt('gun.empty', event.position, 1, 2);
				break;
			// The manifestation's are the Affliction's (affliction.svelte.ts).
			case 'creatureHit':
				// Yours: the mark on the crosshair.
				if (event.by === self) this.ctx.ui.hitMarker(false);
				if (event.id === 'manifestation') break;
				creatures.hit(event.id, event.amount, event.from, settings.accessibility.hitStop);
				creatures.soundAt(event.id, 'hurt', event.position, 4);
				// Bone dust or blood where it was struck.
				this.effects.impact(event.position, true);
				break;
			case 'creatureDie':
				if (event.by === self) this.ctx.ui.hitMarker(true);
				if (event.id !== 'manifestation') creatures.soundAt(event.id, 'die', event.position, 5);
				break;
		}
	}

	update(delta: number): void {
		this.effects.update(delta, this.ctx.engine.camera);
	}

	dispose(): void {
		this.effects.dispose();
	}
}

/** A swing's or hit's sound: the weapon's own (null for none: bare hands), else `usual`. */
function swingSound(
	melee: MeleeSpec | undefined,
	part: 'swing' | 'hit',
	usual: SoundId
): SoundId | null {
	const own = melee?.sound;
	return own ? own[part] : usual;
}
