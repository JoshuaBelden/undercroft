/**
 * Fontaine's quests (docs/dev/quests.md): from the parish on depth 1 to the quarries on depth 3,
 * the story of Absalom a page at a time, crafting and climbing and keys on the way, what of the rite
 * each teaches (AFFLICTIONS.absalom.rite.clues) and what each opens in the map. One at a time, in
 * order: each opens when the one before it is done. (The engine allows several open at once: give them the same `requires`.) Read by the engine
 * (src/lib/shared/quests/engine.ts); checked by quests.test.ts.
 *
 * Every line has an id, so a voice can be added later: ids are `<quest>.<part>.<n>`, and a line
 * keeps its id when its text is changed. Add new lines at the end of a part, never in between.
 */
import type { Condition, Line, QuestDef } from '../shared/quests/types.ts';

/** Lines with ids `<prefix>.1`, `<prefix>.2`, ... */
function say(prefix: string, ...texts: string[]): Line[] {
	return texts.map((text, i) => ({ id: `${prefix}.${i + 1}`, text }));
}

function line(id: string, text: string): Line {
	return { id, text };
}

const done = (quest: string): Condition => ({ kind: 'done', quest });

/** The eight in the middle, in order: each opens once the one before it is done. */
export const MIDDLE = [
	'lenoirs-tomb',
	'by-candle',
	'explorers-rope',
	'walls-of-bone',
	'salt-for-carts',
	'familys-request',
	'carters-road',
	'what-they-took'
];

/**
 * The quest flags quests set when done (`QuestDef.sets`): what they open in the map for good
 * (docs/dev/quests.md#what-quests-open). Room markers name them (`quest = "<flag>"`).
 */
export const QUEST_FLAGS = {
	/** The Walls of Bone: the Bone Chute's hatch in the Charnel House, and its ladder down. */
	boneChute: 'quest.bone-chute',
	/** The Carters' Road: the Hoist Shaft's winch works again, a way out from depth 3. */
	hoistShaft: 'quest.hoist-shaft'
} as const;

const LIST: QuestDef[] = [
	{
		id: 'fontaine',
		npc: 'fontaine',
		title: 'Get into the Parish',
		teaches: 'Basics',
		offer: say(
			'fontaine.offer',
			"You came. Good. I'm Fontaine. I pay for what comes up from under the city, and for what anyone down there can tell me about it.",
			"Start small. The old sewer under the parish breaks into the church's storeroom, and the storeroom door is locked. Whoever went in before you had the key. Find it, and get through to the lit hall under the church: the Parish Walk.",
			'Mark your way as you go. Chalk is cheap; getting lost is not.'
		),
		objectives: [
			{
				kind: 'room',
				room: 'parish-walk',
				text: line('fontaine.obj.1', 'Find the storeroom key and get into the Parish Walk')
			}
		],
		commit: [],
		page: say(
			'fontaine.page',
			'The new hire found the storeroom key and got through to the Parish Walk, and came back with all their fingers. Worth keeping on.',
			'The storeroom stays open now. Whoever goes down next goes straight through.'
		),
		reward: { coins: 50, items: [{ item: 'chalk', count: 5 }] }
	},
	{
		id: 'lenoirs-tomb',
		npc: 'fontaine',
		title: "Lenoir's Tomb",
		teaches: 'Rummaging',
		requires: done('fontaine'),
		offer: say(
			'lenoirs-tomb.offer',
			'The dead are moving down there. Bones in the wrong niches, candles burning on tombs nobody tends. The parish priests carried those dead below for two hundred years. Their own crypt is off the Walk.',
			'Father Lenoir lies there, under the altar. Look at his tomb and tell me what you see. And search the place: every niche and coffer on the way. The dead keep notes, if you know how to read them.'
		),
		objectives: [
			{
				kind: 'task',
				task: 'lenoirs-tomb',
				text: line('lenoirs-tomb.obj.1', "Look into Father Lenoir's tomb in the Priests' Crypt")
			},
			{
				kind: 'loot',
				count: 6,
				text: line('lenoirs-tomb.obj.2', 'Search lootables on the way')
			}
		],
		commit: [],
		page: say(
			'lenoirs-tomb.page',
			"Lenoir's tomb was broken open from above, long ago. The body is there. The right hand is not.",
			'The parish books say he bound something with an oath, sworn on that hand. They call it Absalom: the one who moves the dead. Whoever means to bind it again will have to swear the oath again, on the same hand.',
			"I've given them a field kit. Wax is easy enough to come by; I'll sell it, if they can't find it."
		),
		reward: { coins: 80, xp: 60, items: [{ item: 'crafting-kit', count: 1 }] }
	},
	{
		id: 'by-candle',
		npc: 'fontaine',
		title: 'By Candle, Never Torch',
		teaches: 'Crafting',
		requires: done('lenoirs-tomb'),
		offer: say(
			'by-candle.offer',
			'The procession carried the dead by candlelight. Never a torch, never a lamp: the parish was firm on that, and I begin to see why.',
			"Make candles, below, with the kit: wax and twine, five of them. Bring me five. If Lenoir's oath is to be sworn again, it will be sworn by candle."
		),
		objectives: [
			{
				kind: 'craft',
				recipe: 'candle',
				count: 5,
				text: line('by-candle.obj.1', 'Make candles below with the field kit')
			}
		],
		commit: [{ item: 'candle', count: 5 }],
		page: say(
			'by-candle.page',
			'Five candles, made by hand below. The binding wants five, lit by hand: no torch, no lamp.',
			"The parish's old crack down to the Ossuary is past the Explorers' Camp. I've given them pitons, and I'll sell more. Rope they can buy anywhere."
		),
		reward: { coins: 80, xp: 60, items: [{ item: 'pitons', count: 3 }] }
	},
	{
		id: 'explorers-rope',
		npc: 'fontaine',
		title: "The Explorers' Rope",
		teaches: 'Climbing',
		requires: done('by-candle'),
		offer: say(
			'explorers-rope.offer',
			"Before you, there was a crew of mine. They camped at the edge of the parish and went down the crack beyond it, to the Ossuary. They didn't come back up.",
			"Their survey was in a satchel they kept on a rope. Go down the Explorers' Crack: hammer a piton at the edge, tie on, climb down. Find the satchel at the bottom and bring me what's in it."
		),
		objectives: [
			{
				kind: 'task',
				task: 'explorers-survey',
				text: line(
					'explorers-rope.obj.1',
					"Climb down the Explorers' Crack and take the survey from the satchel"
				)
			}
		],
		commit: [],
		page: say(
			'explorers-rope.page',
			"The crew's survey: the second depth, the Ossuary, where the parish laid its dead in order, skulls to the wall. The crew's rope still hangs if you left yours.",
			'Their last line: "Something walks the bone halls at dusk. It moves them." I sell metal and nails now, for anyone who wants to make their own pitons.'
		),
		reward: { coins: 100, xp: 80, items: [{ item: 'gloves', count: 1 }] }
	},
	{
		id: 'walls-of-bone',
		npc: 'fontaine',
		title: 'The Walls of Bone',
		teaches: 'Room tasks',
		requires: done('explorers-rope'),
		offer: say(
			'walls-of-bone.offer',
			"The crew's survey marks a tablet in the Ossuary Hall, set into the wall of skulls. The parish cut Lenoir's oath into it, so the dead would hear it every day.",
			'Take a rubbing of it and bring it up. It will be loud work in a quiet room.'
		),
		objectives: [
			{
				kind: 'task',
				task: 'oath-rubbing',
				text: line('walls-of-bone.obj.1', 'Take a rubbing of the oath in the Ossuary Hall')
			}
		],
		commit: [{ item: 'oath-rubbing', count: 1 }],
		page: say(
			'walls-of-bone.page',
			'The oath, word for word. It begins with a circle: "drawn in chalk, unbroken, before a word is said."',
			"The parish had a quicker way down to the Ossuary than the Bone Well's stair: a chute in the Charnel House for the bones. I've had the hatch over it opened, and a ladder put down it."
		),
		reward: { coins: 120, xp: 80, items: [{ item: 'oil-bottle', count: 2 }] },
		sets: [QUEST_FLAGS.boneChute]
	},
	{
		id: 'salt-for-carts',
		npc: 'fontaine',
		title: 'Salt for the Carts',
		teaches: 'Crafting',
		requires: done('walls-of-bone'),
		offer: say(
			'salt-for-carts.offer',
			"The carters who hauled the parish's bones salted their carts, so the dead wouldn't rise off the road. The Plague Pit is thick with rock salt; holy water I can sell you.",
			'Bless the salt, below, with the kit. Make two measures. Bring me one.'
		),
		objectives: [
			{
				kind: 'craft',
				recipe: 'blessed-salt',
				count: 2,
				text: line('salt-for-carts.obj.1', 'Make blessed salt below with the field kit')
			}
		],
		commit: [{ item: 'blessed-salt', count: 1 }],
		page: say(
			'salt-for-carts.page',
			'Blessed salt: two measures, laid along the road, and the carried dead stay where they are put. The binding wants two.',
			"A family came to me with a key to their mausoleum on the second depth. Nobody has gone in since the carters' day. I've given the key to my explorers, and a crossbow: something quieter than a pistol for the dark."
		),
		reward: {
			coins: 120,
			xp: 90,
			items: [
				{ item: 'mausoleum-key', count: 1 },
				{ item: 'crossbow', count: 1 },
				{ item: 'bolts', count: 6 }
			]
		}
	},
	{
		id: 'familys-request',
		npc: 'fontaine',
		title: "The Family's Request",
		teaches: 'Keys',
		requires: done('salt-for-carts'),
		offer: say(
			'familys-request.offer',
			"The family's mausoleum is off the Mourners' passage in the Ossuary. Their key opens its door: nothing else will. They say the carters kept a strongbox in there, among the family's own dead.",
			'Open the door, prise open the strongbox, and bring me what the carters wrote down.'
		),
		objectives: [
			{
				kind: 'task',
				task: 'mausoleum-ledger',
				text: line('familys-request.obj.1', "Open the Family Mausoleum and the carters' strongbox")
			}
		],
		commit: [{ item: 'carters-ledger', count: 1 }],
		page: say(
			'familys-request.page',
			'The Night Carters\' ledger: goods hauled, and what they were paid. One entry has no price, only a mark: a hand, and "the Saints\' Crypt, behind the bricks."',
			"They took the road through the quarries on the third depth. The family's door stays open now, and beyond it the Broken Stair goes down, for anyone with a rope for its last drop."
		),
		reward: { coins: 150, xp: 100, items: [{ item: 'lockpicks', count: 1 }] }
	},
	{
		id: 'carters-road',
		npc: 'fontaine',
		title: "The Carters' Road",
		teaches: 'Going deeper',
		requires: done('familys-request'),
		offer: say(
			'carters-road.offer',
			'The carters rang a bell in the Quarry Gallery, on the third depth, to call the procession down. Something answers it still: a woman, bent, walking the galleries.',
			"Ring the bell. Put down whatever answers. Then the quarrymen's lodge, off the gallery: they left a pick on its hooks. You'll need it."
		),
		objectives: [
			{
				kind: 'reach',
				level: 3,
				text: line('carters-road.obj.1', 'Go down to the third depth, the Quarries')
			},
			{
				kind: 'task',
				task: 'carters-bell',
				text: line('carters-road.obj.2', "Ring the carters' bell in the Quarry Gallery")
			},
			{
				kind: 'kill',
				creature: 'witch',
				count: 1,
				text: line('carters-road.obj.3', 'Put down what answers the bell')
			},
			{
				kind: 'task',
				task: 'quarrymens-pick',
				text: line('carters-road.obj.4', "Take the quarrymen's pick from the lodge")
			}
		],
		commit: [],
		page: say(
			'carters-road.page',
			'The bell still carries across the whole depth. What answered it walked bent, as if under a weight: carrying something that is no longer there. The procession, still walking.',
			"The quarrymen's hoist works again: its winch, at the shaft past the gallery, will lift anyone up to the street. I sell powder and firecrackers too, now."
		),
		reward: { coins: 200, xp: 120 },
		sets: [QUEST_FLAGS.hoistShaft]
	},
	{
		id: 'what-they-took',
		npc: 'fontaine',
		title: 'What They Took',
		teaches: 'Breaking through',
		requires: done('carters-road'),
		teachesRecipes: ['oath-candle', 'quarrymans-charge'],
		offer: say(
			'what-they-took.offer',
			"\"The Saints' Crypt, behind the bricks.\" The way in from the Bone Well's floor is choked with fallen rock: break it with the pick, or bring it down with a charge. My father's recipe for one is in your notes now.",
			"Behind the bricked niche is what the carters took. Bring it out, and keep it: you'll need it. Then make an oath candle, the way the parish did; that recipe is in your notes too."
		),
		objectives: [
			{
				kind: 'task',
				task: 'bricked-niche',
				text: line('what-they-took.obj.1', "Break open the bricked niche in the Saints' Crypt")
			},
			{
				kind: 'craft',
				recipe: 'oath-candle',
				count: 1,
				text: line('what-they-took.obj.2', 'Make an oath candle with the field kit')
			}
		],
		commit: [],
		page: say(
			'what-they-took.page',
			"Lenoir's hand, made into a Hand of Glory: a thieves' candle. The carters burned its fingers down to open his tomb's locks and keep the sexton sleeping.",
			'The binding wants it back, burning for the oath, lit from an oath candle made by hand. Five candles, a ring of chalk, two measures of salt, the candle and the hand: everything. Take them to any consecrated place below, a chapel or a crypt, and swear it.'
		),
		reward: { coins: 250, xp: 150 }
	},
	{
		id: 'last-procession',
		npc: 'fontaine',
		title: 'The Last Procession',
		teaches: 'Everything',
		requires: done('what-they-took'),
		offer: say(
			'last-procession.offer',
			'Here it is, then, all of it. Absalom moves the dead. Lenoir bound it with his oath and his hand; the carters took the hand and the oath broke.',
			'Carry everything to a rite site, a chapel or a crypt, and begin the rite. It will come to stop you. Put it down, and the binding holds again.'
		),
		objectives: [
			{
				kind: 'resolve',
				affliction: 'absalom',
				text: line('last-procession.obj.1', 'Perform the rite at a rite site and put Absalom down')
			}
		],
		commit: [],
		page: say(
			'last-procession.page',
			'The oath is sworn again, on the hand it was sworn on first. Absalom is bound. The dead lie where they were laid.',
			'It will not stay bound for ever: these things never do. Whoever knows the rite can bind it again. I owe the ones who went down more than I can pay.'
		),
		reward: { coins: 1000, xp: 500 }
	}
];

export const QUESTS: Record<string, QuestDef> = Object.fromEntries(LIST.map((q) => [q.id, q]));

/** Every quest's id, in the order listed. */
export const QUEST_ORDER: string[] = LIST.map((q) => q.id);

/** The quest whose rite it is: open, the rite can be begun; its `resolve` objective finishes it. */
export const RITE_QUEST: Record<string, string> = { absalom: 'last-procession' };
