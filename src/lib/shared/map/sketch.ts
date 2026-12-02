import { ITEMS } from '../../content/items.ts';
import { allStacks, allStacksLive } from '../items/inventory.ts';
import type { Inventory, ItemStack } from '../player/types.ts';
import type { FloorPlan } from './plan.ts';

/**
 * What a sketchbook holds (docs/dev/map.md#the-sketchbook): the map it is of, and which of that
 * map's blocks have been drawn. It is part of the item, so it goes where the sketchbook goes: the
 * stash between expeditions, the floor when dropped, a teammate's pack when picked up. Lost with
 * the sketchbook.
 *
 * A block is kept by where it is, not by its place in the plan's list, so a sketch survives the
 * map being rebuilt: a bit for each block of the map's frame (`SketchFrame`: a square of blocks,
 * the same on every depth), depth 1's square first. The bits go as runs, off and on in turn from
 * off, each a varint, in base64: a whole Under-Parish is about a kilobyte.
 */
export type Sketch = NonNullable<ItemStack['sketch']>;

/** The most a sketch's text may be (`sanitizeStack`). */
export const SKETCH_MAX = 4096;

/**
 * Where a map's sketches keep their blocks: a square `size` blocks across from block (bx, bz),
 * the same on each of `depths` depths (`MapDef.frame`). Every block the map has is inside it
 * (tested), so it never has to move.
 */
export interface SketchFrame {
	bx: number;
	bz: number;
	size: number;
	depths: number;
}

/** A map's plan and frame together, and each plan block's bit in the frame. */
export interface SketchSpace {
	plan: FloorPlan;
	frame: SketchFrame;
	/** For each of `plan.blocks`, its bit (-1: outside the frame). */
	bit: Int32Array;
}

export function sketchSpace(plan: FloorPlan, frame: SketchFrame): SketchSpace {
	const bit = new Int32Array(plan.blocks.length);
	plan.blocks.forEach(({ depth, bx, bz }, i) => {
		const x = bx - frame.bx;
		const z = bz - frame.bz;
		const inside = x >= 0 && z >= 0 && x < frame.size && z < frame.size;
		bit[i] =
			inside && depth >= 1 && depth <= frame.depths
				? ((depth - 1) * frame.size + z) * frame.size + x
				: -1;
	});
	return { plan, frame, bit };
}

/** Something to draw a map in (`ItemDef.survey`). */
export function isSketchbook(stack: ItemStack | null | undefined): stack is ItemStack {
	return !!stack && ITEMS[stack.item]?.survey === true;
}

/**
 * The sketchbook a player draws `map` in: the first one carried that is already of it, or else
 * the first blank one. Null if they carry none that will do (none, or only ones of other maps).
 */
export function sketchbookFor(inventory: Inventory, map: string): ItemStack | null {
	const books = allStacksLive(inventory).filter(isSketchbook);
	return books.find((s) => s.sketch?.map === map) ?? books.find((s) => !s.sketch) ?? null;
}

/** A sketch's frame bits, set where drawn (empty for a blank or unreadable one). */
function frameBits(drawn: string | undefined, frame: SketchFrame): Uint8Array {
	const bits = new Uint8Array(frame.size * frame.size * frame.depths);
	if (!drawn) return bits;
	let bytes: string;
	try {
		bytes = atob(drawn);
	} catch {
		return bits;
	}
	let at = 0;
	let on = false;
	let i = 0;
	while (i < bytes.length && at < bits.length) {
		// A varint: seven bits a byte, low first, the top bit set on all but the last.
		let run = 0;
		for (let shift = 0; i < bytes.length; shift += 7) {
			const byte = bytes.charCodeAt(i++);
			run += (byte & 0x7f) * 2 ** shift;
			if (!(byte & 0x80)) break;
		}
		if (on) bits.fill(1, at, Math.min(bits.length, at + run));
		at += run;
		on = !on;
	}
	return bits;
}

/** Frame bits as a sketch's text. */
function encodeBits(bits: Uint8Array): string {
	let text = '';
	const put = (run: number): void => {
		while (run >= 0x80) {
			text += String.fromCharCode((run & 0x7f) | 0x80);
			run = Math.floor(run / 0x80);
		}
		text += String.fromCharCode(run);
	};
	let on = 0;
	let run = 0;
	for (const bit of bits) {
		if (bit === on) {
			run++;
			continue;
		}
		put(run);
		on = bit;
		run = 1;
	}
	// The last run of blocks drawn; a trailing run of undrawn ones says nothing.
	if (on) put(run);
	return btoa(text);
}

/** The blocks drawn in a sketch, a byte per block of the plan (1 drawn). */
export function drawnBlocks(sketch: Sketch | undefined, space: SketchSpace): Uint8Array {
	const bits = frameBits(sketch?.drawn, space.frame);
	return Uint8Array.from(space.bit, (b) => (b >= 0 ? bits[b] : 0));
}

/** Drawn blocks of the plan (a byte each) as a sketch's text. */
export function encodeDrawn(drawn: Uint8Array, space: SketchSpace): string {
	const bits = new Uint8Array(space.frame.size * space.frame.size * space.frame.depths);
	drawn.forEach((on, i) => {
		if (on && space.bit[i] >= 0) bits[space.bit[i]] = 1;
	});
	return encodeBits(bits);
}

/**
 * Draw blocks of the plan into a sketchbook of `map` (making it that map's if it was blank).
 * What it has of blocks the plan no longer has is kept. Returns how many were new.
 */
export function drawInto(
	book: ItemStack,
	map: string,
	blocks: Iterable<number>,
	space: SketchSpace
): number {
	if (book.sketch && book.sketch.map !== map) return 0;
	const bits = frameBits(book.sketch?.drawn, space.frame);
	let added = 0;
	for (const block of blocks) {
		const bit = space.bit[block] ?? -1;
		if (bit < 0 || bits[bit]) continue;
		bits[bit] = 1;
		added++;
	}
	if (added > 0 || !book.sketch) book.sketch = { map, drawn: encodeBits(bits) };
	return added;
}

/** Every block drawn in either sketchbook goes into both (they show each other). */
export function shareSketches(
	a: ItemStack,
	b: ItemStack,
	map: string,
	space: SketchSpace
): boolean {
	if (a.sketch?.map && a.sketch.map !== map) return false;
	if (b.sketch?.map && b.sketch.map !== map) return false;
	const bitsA = frameBits(a.sketch?.drawn, space.frame);
	const bitsB = frameBits(b.sketch?.drawn, space.frame);
	let grew = false;
	for (let i = 0; i < bitsA.length; i++) {
		if (bitsA[i] !== bitsB[i]) {
			bitsA[i] = bitsB[i] = 1;
			grew = true;
		}
	}
	if (grew || !a.sketch) a.sketch = { map, drawn: encodeBits(bitsA) };
	if (grew || !b.sketch) b.sketch = { map, drawn: encodeBits(bitsB) };
	return grew;
}

/**
 * The inventory as everyone else is sent it each tick: with what is drawn in its sketchbooks left
 * out (each player is sent their own, as it changes). The same object when there is none.
 */
export function withoutSketches(inventory: Inventory): Inventory {
	const strip = (stack: ItemStack | null): ItemStack | null => {
		if (!stack?.sketch) return stack;
		const rest = { ...stack };
		delete rest.sketch;
		return rest;
	};
	if (!allStacks(inventory).some((stack) => stack.sketch)) return inventory;
	return {
		...inventory,
		equipment: Object.fromEntries(
			Object.entries(inventory.equipment).map(([slot, stack]) => [slot, strip(stack)])
		) as Inventory['equipment'],
		backpack: inventory.backpack.map(strip),
		quick: inventory.quick.map(strip)
	};
}
