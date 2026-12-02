import * as THREE from 'three';
import {
	CREATURES,
	creatureSound,
	type CreatureAnim,
	type CreatureDef,
	type CreatureSound
} from '#lib/content/creatures.ts';
import { Animator } from '#lib/game/Animator.ts';
import { loadCharacter } from '#lib/game/assets.ts';
import type { SoundHandle } from '#lib/game/audio/AudioManager.ts';
import type { SoundBank } from '#lib/game/audio/SoundBank.ts';
import type { CreatureSnapshot, CreatureState } from '#lib/shared/creature/types.ts';
import { creatureLight, halfLightVisible } from '#lib/shared/creature/visibility.ts';
import type { CollisionWorld } from '#lib/shared/map/collision.ts';
import type { Vec3 } from '#lib/shared/map/types.ts';
import type { PlayerState } from '#lib/shared/player/types.ts';

interface Entry {
	def: CreatureDef;
	root: THREE.Group;
	model: THREE.Object3D | null;
	materials: THREE.Material[];
	animator: Animator | null;
	/** The snapshot state the animator was last sent to. */
	played: CreatureAnim | null;
	anim: CreatureAnim;
	animTime: number;
	state: CreatureState;
	target: THREE.Vector3;
	yaw: number;
	/** 0..1, eased toward 1 while visible (in its light band). */
	opacity: number;
	marker: THREE.Mesh;
	stepTimer: number;
	/** 0..1, set to 1 on a hit and eased out: a jolt backwards. */
	flinch: number;
	/** The way a hit jolts it (in its own frame: x across, z back), a unit vector. */
	flinchX: number;
	flinchZ: number;
	/** Held still until then (ms, performance.now): a hit-stop. */
	stopUntil: number;
	/** When its attack began (ms), for drawing out the wind-up. */
	attackAt: number;
	/** performance.now() when its burst (jump scare) sound last played. */
	burstSoundAt: number;
	/** On the ceiling, upside down (`CreatureSnapshot.hanging`). */
	hanging: boolean;
}

/**
 * Seconds between one creature's burst sounds. A stalking creature bursts every few seconds, and
 * the jump scare is long: it would never stop.
 */
const BURST_SOUND_GAP = 8;

/** Seconds between creature footstep sounds per animation state (none while still). */
const STEP_INTERVAL: Partial<Record<CreatureAnim, number>> = {
	crawl: 1.1,
	crouch: 0.95,
	walking: 0.7,
	running: 0.2
};
const ATTACKS: ReadonlySet<CreatureAnim> = new Set([
	'melee_attack',
	'weapon_attack',
	'spell_attack'
]);
const FADE_IN = 10;
const FADE_OUT = 5;
/** Seconds a dead creature takes to fade out before the server removes it. */
const CORPSE_FADE = 1.5;
/**
 * How a hit and a wind-up look (docs/dev/combat.md): a hit's flinch, `base` plus its damage over
 * `full` (1 at most); a hit-stop's length; a wind-up played at `slow` speed for its first `coil`
 * share, then quickly into the strike.
 */
const HIT_FEEL = {
	flinch: { base: 0.35, full: 40 },
	stopMs: 60,
	windup: { coil: 0.7, slow: 0.45 }
};
/** Admin marker colour by AI state: at its post, patrolling, looking into something, chasing. */
const MARKER_COLOURS: Record<CreatureState, number> = {
	idle: 0x5a8a5a,
	patrol: 0x9a9a9a,
	alert: 0xffb020,
	investigate: 0xffb020,
	agro: 0xff3030,
	attack: 0xff3030,
	flee: 0x40a0ff,
	dead: 0x404040
};
/** How quickly (1/s) the breathing loop's volume follows the nearest creature. */
const BREATH_EASE = 4;

/**
 * Creatures, drawn from server snapshots. Each one is visible only in its light band, computed here
 * from every player's lamp with the same shared function the server uses, so all clients agree
 * on what can be seen. Its sounds play regardless: you hear what you can't see.
 * See docs/dev/creatures.md.
 */
export class Creatures {
	readonly root = new THREE.Group();
	private entries = new Map<string, Entry>();
	private showMarkers = false;
	private markerGeometry = new THREE.SphereGeometry(0.25, 8, 6);
	private markerMaterials = new Map<CreatureState, THREE.MeshBasicMaterial>();
	private breath: SoundHandle | null = null;
	private breathStarting = false;
	private breathLevel = 0;
	private disposed = false;

	constructor(private sounds: SoundBank) {
		this.root.name = 'creatures';
	}

	/** Admin: draw a marker on every creature, through walls. */
	setMarkers(enabled: boolean): void {
		this.showMarkers = enabled;
		for (const entry of this.entries.values()) entry.marker.visible = enabled;
	}

	apply(snapshots: CreatureSnapshot[]): void {
		const seen = new Set<string>();
		for (const snap of snapshots) {
			const def = CREATURES[snap.kind];
			if (!def) continue;
			seen.add(snap.id);
			let entry = this.entries.get(snap.id);
			// A kind that becomes another (a dweller turning) gets the other's model.
			if (entry && entry.def !== def) {
				this.remove(entry);
				entry = undefined;
			}
			if (!entry) {
				entry = this.create(def, snap);
				this.entries.set(snap.id, entry);
			}
			entry.target.set(...snap.position);
			entry.yaw = snap.yaw;
			if (snap.anim !== entry.anim) this.onAnim(entry, snap.anim);
			entry.anim = snap.anim;
			entry.animTime = snap.animTime;
			// Let go of the ceiling: it drops, and is heard.
			if (entry.hanging && !snap.hanging) this.voice(def, 'drop', snap.position, 5);
			entry.hanging = !!snap.hanging;
			if (snap.state !== entry.state) {
				// Its alert (from idle or patrol) and its aggro (from anything but a chase): the telegraphs
				// that it is coming to look, and coming at you. Only a kind with its own makes them.
				const at: Vec3 = [snap.position[0], snap.position[1] + 1, snap.position[2]];
				const calm = entry.state === 'idle' || entry.state === 'patrol';
				const chasing = entry.state === 'agro' || entry.state === 'attack';
				if (snap.state === 'alert' && calm) this.voice(def, 'alert', at, 6);
				if (snap.state === 'agro' && !chasing) this.voice(def, 'agro', at, 8);
				entry.state = snap.state;
				entry.marker.material = this.markerMaterial(snap.state);
			}
		}
		for (const [id, entry] of this.entries) {
			if (seen.has(id)) continue;
			this.remove(entry);
			this.entries.delete(id);
		}
	}

	clear(): void {
		this.apply([]);
		this.breathLevel = 0;
		this.breath?.setVolume(0);
	}

	/** Per frame: move, animate, and work out who can be seen. */
	update(delta: number, world: CollisionWorld | null, lamps: PlayerState[]): void {
		const t = Math.min(1, delta * 10);
		for (const entry of this.entries.values()) {
			const { root } = entry;
			root.position.lerp(entry.target, t);
			let dyaw = entry.yaw - root.rotation.y;
			dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
			root.rotation.y += dyaw * t;
			// On the ceiling it hangs upside down, its feet to the stone.
			root.rotation.z = entry.hanging ? Math.PI : 0;
			// A hit jolts it away from the blow for a moment, harder the harder it was.
			entry.flinch = Math.max(0, entry.flinch - delta * 5);
			if (entry.model) {
				entry.model.position.x = entry.flinchX * entry.flinch * 0.18;
				entry.model.position.z = entry.flinchZ * entry.flinch * 0.18;
				entry.model.rotation.x = -entry.flinch * entry.flinchZ * -0.25;
			}
			entry.animator?.setTimeScale(this.timeScale(entry));

			const position: [number, number, number] = [
				root.position.x,
				root.position.y,
				root.position.z
			];
			const light = creatureLight(world, lamps, position, entry.def.height, this.litAt(position));
			// The dead fade away before they're removed.
			const fading = entry.anim === 'die' && entry.animTime > entry.def.corpseTime - CORPSE_FADE;
			const visible = !fading && halfLightVisible(light, entry.def.visibleBand);
			const rate = visible ? FADE_IN : FADE_OUT;
			entry.opacity += ((visible ? 1 : 0) - entry.opacity) * Math.min(1, delta * rate);
			if (entry.opacity < 0.02) entry.opacity = 0;
			this.applyOpacity(entry);

			this.play(entry);
			entry.animator?.update(delta);
			this.footsteps(entry, delta, position);
		}
	}

	/**
	 * Per frame, from where the local player hears: a creature close by is heard breathing, louder
	 * the closer it is, through walls and whether it can be seen or not.
	 */
	listen(delta: number, listener: Vec3): void {
		let level = 0;
		for (const entry of this.entries.values()) {
			if (entry.state === 'dead' || !entry.def.breath) continue;
			const p = entry.root.position;
			const d = Math.hypot(listener[0] - p.x, listener[1] - p.y - 1.4, listener[2] - p.z);
			level = Math.max(level, Math.max(0, 1 - d / entry.def.breath.range) ** 2);
		}
		this.breathLevel += (level - this.breathLevel) * Math.min(1, delta * BREATH_EASE);
		if (this.breathLevel < 0.005) this.breathLevel = 0;
		if (this.breathLevel > 0 && !this.breath && !this.breathStarting) {
			this.breathStarting = true;
			void this.sounds.loop('creature.breath').then((handle) => {
				// Put away while it loaded: stop it as it arrives.
				if (this.disposed) handle.stop();
				else this.breath = handle;
			});
		}
		this.breath?.setVolume(this.breathLevel);
	}

	dispose(): void {
		this.disposed = true;
		for (const entry of this.entries.values()) this.remove(entry);
		this.entries.clear();
		this.markerGeometry.dispose();
		for (const material of this.markerMaterials.values()) material.dispose();
		this.markerMaterials.clear();
		this.breath?.stop();
		this.breath = null;
	}

	private markerMaterial(state: CreatureState): THREE.MeshBasicMaterial {
		let material = this.markerMaterials.get(state);
		if (!material) {
			material = new THREE.MeshBasicMaterial({
				color: MARKER_COLOURS[state],
				wireframe: true,
				depthTest: false,
				transparent: true
			});
			this.markerMaterials.set(state, material);
		}
		return material;
	}

	private create(def: CreatureDef, snap: CreatureSnapshot): Entry {
		const root = new THREE.Group();
		root.name = `creature-${snap.id}`;
		root.position.set(...snap.position);
		root.rotation.y = snap.yaw;
		const marker = new THREE.Mesh(this.markerGeometry, this.markerMaterial(snap.state));
		marker.position.y = def.height;
		marker.renderOrder = 10;
		marker.visible = this.showMarkers;
		root.add(marker);
		this.root.add(root);
		const entry: Entry = {
			def,
			root,
			model: null,
			materials: [],
			animator: null,
			played: null,
			anim: snap.anim,
			animTime: snap.animTime,
			state: snap.state,
			target: new THREE.Vector3(...snap.position),
			yaw: snap.yaw,
			opacity: 0,
			marker,
			stepTimer: 0,
			flinch: 0,
			flinchX: 0,
			flinchZ: -1,
			stopUntil: 0,
			attackAt: 0,
			burstSoundAt: -Infinity,
			hanging: !!snap.hanging
		};
		void loadCharacter(def.model).then(({ scene, clips }) => {
			if (!root.parent) return;
			scene.rotation.y = def.yawOffset;
			scene.scale.setScalar(def.scale ?? 1);
			scene.position.y = def.lift ?? 0;
			scene.traverse((node) => {
				if (!(node instanceof THREE.Mesh)) return;
				// Own materials so fading one creature doesn't fade the others.
				const list = Array.isArray(node.material) ? node.material : [node.material];
				const owned = list.map((m: THREE.Material) => m.clone());
				node.material = Array.isArray(node.material) ? owned : owned[0];
				entry.materials.push(...owned);
				node.castShadow = true;
				node.frustumCulled = false;
			});
			root.add(scene);
			entry.model = scene;
			entry.animator = new Animator(scene, clips, def.animations);
			// Attack clips are stretched to the attack's duration so the hit lines up.
			for (const anim of ATTACKS) entry.animator.setDuration(anim, def.attack.duration);
			this.applyOpacity(entry);
		});
		return entry;
	}

	private remove(entry: Entry): void {
		entry.animator?.dispose();
		for (const material of entry.materials) material.dispose();
		entry.root.removeFromParent();
	}

	/** Send the animator to the snapshot's state, picking up where the server is in it. */
	private play(entry: Entry): void {
		if (!entry.animator || entry.played === entry.anim) return;
		entry.played = entry.anim;
		entry.animator.play(entry.anim, entry.animTime);
	}

	private applyOpacity(entry: Entry): void {
		if (!entry.model) return;
		entry.model.visible = entry.opacity > 0;
		const solid = entry.opacity >= 0.99;
		for (const material of entry.materials) {
			if (material.transparent === solid) {
				material.transparent = !solid;
				material.needsUpdate = true;
			}
			material.opacity = entry.opacity;
			material.depthWrite = solid;
		}
	}

	/**
	 * Whether a place is in a lit room (one with its lamps baked in): a creature there is seen by
	 * the room's light as well as by lamps. Set by the play page for the map it builds.
	 */
	litAt: (position: Vec3) => boolean = () => false;

	/** Play a creature's sound for what it's doing (its own, or the shared one; none if silent). */
	soundAt(id: string, which: CreatureSound, at: Vec3, refDistance: number): void {
		this.voice(this.entries.get(id)?.def, which, at, refDistance);
	}

	private voice(
		def: CreatureDef | undefined,
		which: CreatureSound,
		at: Vec3,
		refDistance: number
	): void {
		const sound = creatureSound(def, which);
		if (sound) this.sounds.playAt(sound, at, 1, refDistance);
	}

	/**
	 * A creature was hit (docs/dev/combat.md#hit-feedback): it flinches away from where the blow
	 * came from, harder for a harder one, and holds still a moment (hit-stop, if it's on).
	 */
	hit(id: string, amount: number, from: Vec3 | null, hitStop: boolean): void {
		const entry = this.entries.get(id);
		if (!entry) return;
		entry.flinch = Math.min(1, HIT_FEEL.flinch.base + amount / HIT_FEEL.flinch.full);
		// Away from the blow, in its own frame (the model is turned with its root).
		const r = entry.root;
		const [dx, dz] = from ? [r.position.x - from[0], r.position.z - from[2]] : [0, 0];
		const length = Math.hypot(dx, dz);
		if (length > 1e-3) {
			const yaw = r.rotation.y;
			entry.flinchX = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / length;
			entry.flinchZ = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / length;
		} else {
			[entry.flinchX, entry.flinchZ] = [0, -1];
		}
		if (hitStop) entry.stopUntil = performance.now() + HIT_FEEL.stopMs;
	}

	/**
	 * How fast its animation runs now: held still for a hit-stop; in an attack's wind-up, slow as
	 * it draws back, then quick into the strike, so the blow still lands when the server's does.
	 */
	private timeScale(entry: Entry): number {
		const now = performance.now();
		if (now < entry.stopUntil) return 0;
		if (!ATTACKS.has(entry.anim)) return 1;
		const windup = entry.def.attack.windup;
		const t = (now - entry.attackAt) / 1000;
		const { coil, slow } = HIT_FEEL.windup;
		if (t < windup * coil) return slow;
		// Catch up by the strike: what the slow part didn't play, in what is left of the wind-up.
		if (t < windup) return (1 - coil * slow) / (1 - coil);
		return 1;
	}

	private onAnim(entry: Entry, anim: CreatureAnim): void {
		const at: [number, number, number] = [entry.target.x, entry.target.y + 1, entry.target.z];
		const now = performance.now();
		if (anim === entry.def.gait.burst && now - entry.burstSoundAt > BURST_SOUND_GAP * 1000) {
			this.voice(entry.def, 'burst', at, 3);
			entry.burstSoundAt = now;
		}
		if (ATTACKS.has(anim)) {
			this.voice(entry.def, 'attack', at, 3);
			entry.attackAt = now;
		}
		entry.stepTimer = 0;
	}

	private footsteps(entry: Entry, delta: number, position: [number, number, number]): void {
		const interval = STEP_INTERVAL[entry.anim];
		if (!interval) return;
		entry.stepTimer -= delta;
		if (entry.stepTimer > 0) return;
		entry.stepTimer = interval * (0.85 + Math.random() * 0.3);
		this.voice(entry.def, 'step', [position[0], position[1] + 0.1, position[2]], 2);
	}
}
