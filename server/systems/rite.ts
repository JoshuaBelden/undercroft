import { achievementsForRite } from '../../src/lib/content/achievements.ts';
import { test } from '../../src/lib/shared/quests/engine.ts';
import { log } from '../log.ts';
import { TICK_DT, type Player, type SessionContext, type SessionSystem } from './system.ts';

/**
 * The rite (docs/dev/rite.md). What it needs is taught by Fontaine's quests: a party knows what the
 * quests done by anyone down there have taught (`RiteDirector.taught`). Whoever carries everything
 * it needs, at any rite site, holds interact; when it is done it summons the manifestation there
 * (AfflictionSystem.summon). A rite with `begin` (docs/dev/quests.md#the-rite) can only be begun by
 * those it holds for, and is resolved only for them.
 */
export class RiteSystem implements SessionSystem {
	/** Admin: everything taught, whatever the quests say. */
	private everything = false;

	constructor(private ctx: SessionContext) {}

	step(): void {
		const ctx = this.ctx;
		this.learn();
		const seconds = ctx.affliction.def.rite.seconds;
		for (const player of ctx.players.values()) {
			const s = player.state;
			const able = !s.downed && !s.dead && !s.extracted && !!player.lastInput?.interact;
			if (!able || !ctx.rite.canPerform(s) || !this.mayBegin(player)) {
				s.performing = 0;
				continue;
			}
			s.performing += TICK_DT;
			if (s.performing < seconds || ctx.rite.performed) continue;
			s.performing = 0;
			const site = ctx.rite.siteAt(s.position) ?? s.position;
			ctx.rite.take(s);
			ctx.rite.performed = true;
			ctx.rite.performedAt = [...site];
			ctx.events.push({ kind: 'rite', player: player.id, position: [...s.position] });
			ctx.awardEveryoneDown(achievementsForRite());
			log.info(`${player.name} performed the rite in ${ctx.id.slice(0, 8)}`);
			ctx.systems.affliction.summon(site);
		}
	}

	/** What the party knows: the quests done by anyone down here (and not out or gone). */
	private learn(): void {
		const ctx = this.ctx;
		const clues = ctx.affliction.def.rite.clues;
		const taught = new Set<string>();
		for (const clue of clues) {
			if (this.everything) taught.add(clue.quest);
			for (const player of ctx.players.values()) {
				if (player.state.extracted) continue;
				if (ctx.systems.quests.of(player)?.record.quests[clue.quest]?.done) taught.add(clue.quest);
			}
		}
		const before = ctx.rite.taught;
		if (taught.size !== before.size || [...taught].some((q) => !before.has(q))) {
			ctx.rite.taught = taught;
		}
	}

	/** Whether this player may begin the rite (RiteSpec.begin, from their quests). */
	mayBegin(player: Player): boolean {
		const begin = this.ctx.affliction.def.rite.begin;
		if (!begin) return true;
		const quests = this.ctx.systems.quests.of(player);
		return !!quests && test(begin, quests.record, this.ctx.systems.quests.context(player));
	}

	/** Those down here who may begin it: who it is resolved for. */
	eligible(): Player[] {
		return [...this.ctx.players.values()].filter(
			(p) => !p.state.dead && !p.state.extracted && this.mayBegin(p)
		);
	}

	admin = {
		revealClues: () => {
			this.everything = true;
			this.learn();
		},
		resetRite: () => {
			this.everything = false;
			this.ctx.rite.performed = false;
			this.ctx.rite.performedAt = null;
			this.ctx.hooks.onRiteReset?.();
		}
	} satisfies SessionSystem['admin'];
}
