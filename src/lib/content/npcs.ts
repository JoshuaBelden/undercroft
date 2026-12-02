/**
 * The people on the surface (docs/dev/quests.md#npcs): who they are, the quests they give, and
 * what they sell. They never go down. Shown on the Contacts page.
 */
import type { Condition, NpcDef } from '../shared/quests/types.ts';

const done = (quest: string): Condition => ({ kind: 'done', quest });

const LIST: NpcDef[] = [
	{
		id: 'fontaine',
		name: 'Fontaine',
		role: 'Dr. Margaux Fontaine: archaeologist, historian, and student of things that should stay buried',
		portrait: 'npc-margaux-fontaine',
		greeting: [],
		// One of her four greetings, no more than once every three and a half minutes.
		voice: { sound: 'fontaine.greeting', every: 210 },
		quests: [
			'fontaine',
			'lenoirs-tomb',
			'by-candle',
			'explorers-rope',
			'walls-of-bone',
			'salt-for-carts',
			'familys-request',
			'carters-road',
			'what-they-took',
			'last-procession'
		],
		// Crafting things the store doesn't carry and loot is mean with, as her quests need them
		// (docs/dev/quests.md#fontaines-stock): each from when the quest before it is done.
		sells: [
			{ item: 'wax', price: 6, when: done('lenoirs-tomb') },
			{ item: 'twine', price: 4, when: done('lenoirs-tomb') },
			{ item: 'pitons', price: 9, when: done('by-candle') },
			{ item: 'lamp-oil', price: 10, when: done('by-candle') },
			{ item: 'metal', price: 12, when: done('explorers-rope') },
			{ item: 'nails', price: 3, when: done('explorers-rope') },
			{ item: 'holy-water', price: 18, when: done('walls-of-bone') },
			{ item: 'rock-salt', price: 8, when: done('walls-of-bone') },
			{ item: 'powder-flask', price: 120, when: done('carters-road') },
			{ item: 'firecrackers', price: 20, when: done('carters-road') },
			{ item: 'grave-dirt', price: 25, when: done('carters-road') }
		]
	}
];

export const NPCS: Record<string, NpcDef> = Object.fromEntries(LIST.map((n) => [n.id, n]));

export const NPC_ORDER: string[] = LIST.map((n) => n.id);
