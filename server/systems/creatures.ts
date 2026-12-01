import { absorbBlow } from '../../src/lib/shared/items/inventory.ts';
import { applyCondition } from '../../src/lib/shared/player/conditions.ts';
import type { SessionContext, SessionSystem } from './system.ts';

/**
 * Creatures hunt and strike (docs/dev/creatures.md). What is worn takes the blow first; a bite
 * that carries a condition (a spider's poison) gives it whatever the coat stops.
 */
export class CreatureSystem implements SessionSystem {
	constructor(private ctx: SessionContext) {}

	step(): void {
		const ctx = this.ctx;
		const prey = [...ctx.players.values()].map((p) => ({ id: p.id, state: p.state }));
		for (const hit of ctx.creatures.step(prey)) {
			const player = ctx.players.get(hit.playerId);
			if (!player) continue;
			const s = player.state;
			if (s.flags.godMode || s.downed || s.dead) continue;
			const { through, broke } = absorbBlow(s.inventory, hit.damage * s.mods.blowSanity);
			if (broke) ctx.events.push({ kind: 'break', item: broke, position: [...s.position] });
			ctx.hurt(player, through);
			// For the one hit to feel it, and the rest to see it (docs/dev/combat.md#hit-feedback).
			ctx.events.push({
				kind: 'playerHit',
				player: player.id,
				creature: hit.creature,
				amount: through,
				from: hit.from
			});
			if (hit.condition && !s.dead) applyCondition(s, hit.condition.id, hit.condition.seconds);
		}
		// Bled to death: told like any other kill, to whoever opened the wound.
		for (const { id, by, position } of ctx.creatures.takeBled()) {
			ctx.events.push({ kind: 'creatureDie', id, position, by });
		}
	}

	admin = {
		spawnCreature: (player, command) =>
			this.ctx.creatures.spawnNear(
				player.state,
				command.creature ?? 'witch',
				command.fated,
				player.id
			),
		clearCreatures: () => this.ctx.creatures.clear(),
		fillAttraction: (_player, command) => this.ctx.creatures.attraction.fill(command.meter),
		resetAttraction: () => {
			this.ctx.creatures.attraction.reset('noise');
			this.ctx.creatures.attraction.reset('light');
		},
		killCreatures: () => this.ctx.creatures.killAll()
	} satisfies SessionSystem['admin'];
}
