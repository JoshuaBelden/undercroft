import { MARK_SYMBOLS } from '#lib/content/marks.ts';
import type { MarkSnapshot } from '#lib/shared/items/types.ts';
import {
	BLOCK,
	PLAN_CELL,
	ROCK,
	WATER,
	type DepthPlan,
	type PlanLabel,
	type SketchMap
} from '#lib/shared/map/plan.ts';

/**
 * The map page (docs/dev/map.md): what an explorer has drawn in their sketchbook, in pencil on
 * squared paper, north up, a depth at a time. Each drawn block of the floor plan has its floor
 * washed in, and the walls are traced along the edge of the floor; water is washed blue-grey with
 * a few waves. Names, ways out and ropes show once their block is drawn. Every line wobbles a
 * little, the same way each time (seeded by where it is). The minimap draws the same, smaller.
 */

/** What part of the map is on the page, and how big. */
export interface SketchView {
	/** World position (m) at the middle of the page. */
	x: number;
	z: number;
	/** Pixels per metre. */
	zoom: number;
	/** The depth shown (1-3). */
	depth: number;
}

export interface SketchContent {
	map: SketchMap;
	/** A byte per block of the plan, 1 where drawn. */
	drawn: Uint8Array;
	/** Where you are, if on the map: world position (m), its depth and the way you face. */
	self: { x: number; z: number; depth: number; yaw: number } | null;
	/** Chalk marks, each with the depth it is on. */
	marks: readonly { mark: MarkSnapshot; depth: number | null }[];
	/**
	 * Small (the minimap): no paper, compass or squared paper, fewer words, and drawn in white
	 * over what is behind it (its frame dims the view).
	 */
	small?: boolean;
	/** False: leave rooms' and junctions' names off (the room viewer's map puts links there). */
	names?: boolean;
	/** A room's footprint to outline in red, world x and z (m): the one under the pointer. */
	highlight?: [number, number, number, number] | null;
}

/** What the drawing is in: pencil on paper (the page), or white over the game (the minimap). */
interface Palette {
	/** Null: nothing behind the drawing. */
	paper: string | null;
	wash: string;
	water: string;
	grid: string;
	ink: string;
	red: string;
	/** Round you, the arrowhead. */
	outline: string;
}

const PAGE: Palette = {
	paper: '#e6dbc1',
	wash: '#d6c59f',
	water: '#b7bfbd',
	grid: 'rgb(90 110 140 / 0.16)',
	ink: '#3b2f24',
	red: '#8c2f22',
	outline: '#e6dbc1'
};

const OVERLAY: Palette = {
	paper: null,
	wash: 'rgb(255 255 255 / 0.08)',
	water: 'rgb(150 190 230 / 0.22)',
	grid: 'transparent',
	ink: 'rgb(255 255 255 / 0.9)',
	red: '#ef6a4f',
	outline: 'rgb(0 0 0 / 0.7)'
};

/** The palette of the drawing being made (drawSketch sets it; drawing is synchronous). */
let C: Palette = PAGE;

/** What a depth's drawn blocks come to, in world metres: worked out once per sketch. */
interface Drawing {
	floor: [number, number, number, number][];
	water: [number, number, number, number][];
	walls: [[number, number], [number, number]][];
}

const drawings = new WeakMap<Uint8Array, Map<number, Drawing>>();

export function drawSketch(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	view: SketchView,
	content: SketchContent
): void {
	const toScreen = (x: number, z: number): [number, number] => [
		(x - view.x) * view.zoom + width / 2,
		(z - view.z) * view.zoom + height / 2
	];
	// What is on the page, in world metres (with a little over).
	const half = [width / 2 / view.zoom + 2, height / 2 / view.zoom + 2];
	const inView = (x0: number, z0: number, x1: number, z1: number): boolean =>
		x1 >= view.x - half[0] &&
		x0 <= view.x + half[0] &&
		z1 >= view.z - half[1] &&
		z0 <= view.z + half[1];
	C = content.small ? OVERLAY : PAGE;
	if (C.paper) {
		ctx.fillStyle = C.paper;
		ctx.fillRect(0, 0, width, height);
	} else ctx.clearRect(0, 0, width, height);
	if (!content.small) drawGrid(ctx, width, height, view, toScreen);
	const pen = new Pen(ctx, toScreen, view.zoom);
	const drawing = drawingOf(content, view.depth);
	ctx.fillStyle = C.wash;
	for (const r of drawing.floor) if (inView(...r)) pen.fill(...r);
	ctx.fillStyle = C.water;
	for (const r of drawing.water) if (inView(...r)) pen.fill(...r);
	for (const [x0, z0, x1, z1] of drawing.water) {
		if (!inView(x0, z0, x1, z1) || x1 - x0 < 2) continue;
		for (let x = x0 + 0.4; x + 1.4 <= x1; x += 3) pen.wave([x, (z0 + z1) / 2], 1.2);
	}
	for (const [a, b] of drawing.walls) {
		if (
			inView(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))
		)
			pen.line(a, b);
	}
	if (content.highlight) outline(ctx, toScreen, content.highlight);
	for (const label of content.map.labels) {
		if (label.depth !== view.depth || label.block < 0 || !content.drawn[label.block]) continue;
		if (content.names === false && (label.kind === 'room' || label.kind === 'minor')) continue;
		if (!inView(label.at[0], label.at[1], label.at[0], label.at[1])) continue;
		mark(pen, ctx, toScreen, label, view.zoom, !!content.small);
	}
	for (const { mark: chalkMark, depth } of content.marks) {
		if (depth === view.depth) chalk(pen, chalkMark, content, view.depth);
	}
	if (content.self && content.self.depth === view.depth) you(ctx, toScreen, content.self);
	if (!content.small) compass(ctx, width);
}

/** The floor, water and walls of a depth's drawn blocks (cached for each sketch). */
function drawingOf(content: SketchContent, depth: number): Drawing {
	let byDepth = drawings.get(content.drawn);
	if (!byDepth) {
		byDepth = new Map();
		drawings.set(content.drawn, byDepth);
	}
	let drawing = byDepth.get(depth);
	if (!drawing) {
		drawing = trace(content, depth);
		byDepth.set(depth, drawing);
	}
	return drawing;
}

function trace({ map, drawn }: SketchContent, depth: number): Drawing {
	const out: Drawing = { floor: [], water: [], walls: [] };
	const d = map.plan.depths.get(depth);
	if (!d) return out;
	// Which plan cells are in a drawn block.
	const shown = new Uint8Array(d.w * d.h);
	map.plan.blocks.forEach((block, index) => {
		if (block.depth !== depth || !drawn[index]) return;
		const i0 = Math.round((block.bx * BLOCK - d.x0) / PLAN_CELL);
		const j0 = Math.round((block.bz * BLOCK - d.z0) / PLAN_CELL);
		const n = BLOCK / PLAN_CELL;
		for (let j = Math.max(0, j0); j < Math.min(d.h, j0 + n); j++) {
			for (let i = Math.max(0, i0); i < Math.min(d.w, i0 + n); i++) shown[j * d.w + i] = 1;
		}
	});
	const at = (i: number, j: number): number =>
		i < 0 || j < 0 || i >= d.w || j >= d.h ? ROCK : d.cells[j * d.w + i];
	const isShown = (i: number, j: number): boolean =>
		i >= 0 && j >= 0 && i < d.w && j < d.h && shown[j * d.w + i] === 1 && at(i, j) !== ROCK;
	const x = (i: number) => d.x0 + i * PLAN_CELL;
	const z = (j: number) => d.z0 + j * PLAN_CELL;
	// Floor and water, a row at a time, in runs.
	for (let j = 0; j < d.h; j++) {
		let start = -1;
		let kind = ROCK;
		for (let i = 0; i <= d.w; i++) {
			const here = i < d.w && isShown(i, j) ? at(i, j) : ROCK;
			if (here === kind) continue;
			if (kind !== ROCK)
				(kind === WATER ? out.water : out.floor).push([x(start), z(j), x(i), z(j + 1)]);
			kind = here;
			start = i;
		}
	}
	// Walls: a shown cell's side against rock, in straight runs.
	edges(d, out, isShown, at, x, z);
	return out;
}

function edges(
	d: DepthPlan,
	out: Drawing,
	isShown: (i: number, j: number) => boolean,
	at: (i: number, j: number) => number,
	x: (i: number) => number,
	z: (j: number) => number
): void {
	const wall = (i: number, j: number, ni: number, nj: number) =>
		isShown(i, j) && at(ni, nj) === ROCK;
	// Along rows: the north and south sides of each cell.
	for (let j = 0; j <= d.h; j++) {
		let start = -1;
		for (let i = 0; i <= d.w; i++) {
			const on = i < d.w && (wall(i, j, i, j - 1) || wall(i, j - 1, i, j));
			if (on && start < 0) start = i;
			if (!on && start >= 0) {
				out.walls.push([
					[x(start), z(j)],
					[x(i), z(j)]
				]);
				start = -1;
			}
		}
	}
	// Down columns: the west and east sides.
	for (let i = 0; i <= d.w; i++) {
		let start = -1;
		for (let j = 0; j <= d.h; j++) {
			const on = j < d.h && (wall(i, j, i - 1, j) || wall(i - 1, j, i, j));
			if (on && start < 0) start = j;
			if (!on && start >= 0) {
				out.walls.push([
					[x(i), z(start)],
					[x(i), z(j)]
				]);
				start = -1;
			}
		}
	}
}

/** The squared paper: a square a block. */
function drawGrid(
	ctx: CanvasRenderingContext2D,
	width: number,
	height: number,
	view: SketchView,
	toScreen: (x: number, z: number) => [number, number]
): void {
	const step = BLOCK * view.zoom;
	const [ox, oy] = toScreen(0, 0);
	ctx.strokeStyle = C.grid;
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (let x = ((ox % step) + step) % step; x < width; x += step) {
		ctx.moveTo(Math.round(x) + 0.5, 0);
		ctx.lineTo(Math.round(x) + 0.5, height);
	}
	for (let y = ((oy % step) + step) % step; y < height; y += step) {
		ctx.moveTo(0, Math.round(y) + 0.5);
		ctx.lineTo(width, Math.round(y) + 0.5);
	}
	ctx.stroke();
}

/** A room's name, a way out (a ladder in a ring) or a rope (a line with an arrow), with its words. */
function mark(
	pen: Pen,
	ctx: CanvasRenderingContext2D,
	toScreen: (x: number, z: number) => [number, number],
	label: PlanLabel,
	zoom: number,
	small: boolean
): void {
	const [x, z] = label.at;
	if (label.kind === 'room' || label.kind === 'minor') {
		if (small && label.kind === 'minor') return;
		const [sx, sy] = toScreen(x, z);
		const size = label.kind === 'minor' ? zoom * 1.1 : zoom * 1.6;
		ctx.fillStyle = C.ink;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.font = `${label.kind === 'minor' ? 'italic ' : ''}${Math.round(Math.max(small ? 9 : 11, Math.min(18, size)))}px Cinzel, serif`;
		ctx.fillText(label.text, sx, sy);
		return;
	}
	if (label.kind === 'out') {
		pen.ring([x, z], 1.4, C.red);
		pen.line([x - 0.4, z - 1], [x - 0.4, z + 1], C.red);
		pen.line([x + 0.4, z - 1], [x + 0.4, z + 1], C.red);
		for (const t of [-0.5, 0, 0.5]) pen.line([x - 0.4, z + t], [x + 0.4, z + t], C.red);
		if (!small) pen.label(label.text, [x, z + 2.2], C.red);
		return;
	}
	// A rope: a line down the page with an arrow the way it goes.
	const tip = label.kind === 'down' ? 1.4 : -1.4;
	pen.ring([x, z], 0.5, C.red);
	pen.line([x, z - tip], [x, z + tip], C.red);
	pen.line([x - 0.5, z + tip * 0.6], [x, z + tip], C.red);
	pen.line([x + 0.5, z + tip * 0.6], [x, z + tip], C.red);
	if (!small) pen.label(label.text, [x, z + 2.4], C.red);
}

/** A chalk mark in a drawn block, as its symbol, small. */
function chalk(pen: Pen, mark: MarkSnapshot, content: SketchContent, depth: number): void {
	const [x, , z] = mark.position;
	const block = content.map.plan.index.get(
		`${depth},${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`
	);
	if (block === undefined || !content.drawn[block]) return;
	const strokes = MARK_SYMBOLS[mark.symbol]?.strokes;
	if (!strokes) return;
	const size = 1.2;
	for (const stroke of strokes) {
		const points = stroke.map(([u, v]): [number, number] => [
			x + (u - 0.5) * size,
			z + (v - 0.5) * size
		]);
		if (points.length === 1) points.push([points[0][0] + 0.05, points[0][1]]);
		for (let i = 1; i < points.length; i++) pen.line(points[i - 1], points[i], C.red, 0);
	}
}

/** You: an arrowhead where you stand, pointing the way you face. */
function you(
	ctx: CanvasRenderingContext2D,
	toScreen: (x: number, z: number) => [number, number],
	self: NonNullable<SketchContent['self']>
): void {
	const [sx, sy] = toScreen(self.x, self.z);
	// Facing yaw looks along (-sin yaw, -cos yaw) in x and z; north (-z) is up the page.
	const fx = -Math.sin(self.yaw);
	const fy = -Math.cos(self.yaw);
	const r = 9;
	ctx.fillStyle = C.red;
	ctx.strokeStyle = C.outline;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.moveTo(sx + fx * r * 1.4, sy + fy * r * 1.4);
	ctx.lineTo(sx - fx * r + fy * r * 0.8, sy - fy * r - fx * r * 0.8);
	ctx.lineTo(sx - fx * r * 0.4, sy - fy * r * 0.4);
	ctx.lineTo(sx - fx * r - fy * r * 0.8, sy - fy * r + fx * r * 0.8);
	ctx.closePath();
	ctx.stroke();
	ctx.fill();
}

/** A room's footprint, a dashed red box. */
function outline(
	ctx: CanvasRenderingContext2D,
	toScreen: (x: number, z: number) => [number, number],
	[x0, z0, x1, z1]: [number, number, number, number]
): void {
	const [ax, ay] = toScreen(x0, z0);
	const [bx, by] = toScreen(x1, z1);
	ctx.save();
	ctx.strokeStyle = C.red;
	ctx.lineWidth = 2;
	ctx.setLineDash([6, 4]);
	ctx.strokeRect(ax, ay, bx - ax, by - ay);
	ctx.restore();
}

/** North, in the top right corner. */
function compass(ctx: CanvasRenderingContext2D, width: number): void {
	const [x, y] = [width - 36, 44];
	ctx.strokeStyle = C.ink;
	ctx.fillStyle = C.ink;
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.arc(x, y, 16, 0, Math.PI * 2);
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(x, y - 14);
	ctx.lineTo(x + 5, y + 2);
	ctx.lineTo(x, y - 2);
	ctx.lineTo(x - 5, y + 2);
	ctx.closePath();
	ctx.fill();
	ctx.font = '13px Cinzel, serif';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'bottom';
	ctx.fillText('N', x, y - 18);
}

/** A pencil that wobbles: lines a little uneven, the same each time for the same line. */
class Pen {
	constructor(
		private ctx: CanvasRenderingContext2D,
		private toScreen: (x: number, z: number) => [number, number],
		private zoom: number
	) {}

	fill(x0: number, z0: number, x1: number, z1: number): void {
		const [ax, ay] = this.toScreen(x0, z0);
		const [bx, by] = this.toScreen(x1, z1);
		this.ctx.fillRect(ax, ay, bx - ax + 0.5, by - ay + 0.5);
	}

	/** From a to b (metres), in two light passes. `wobble` is how much it strays, in metres. */
	line(a: [number, number], b: [number, number], color = C.ink, wobble = 0.12): void {
		const ctx = this.ctx;
		ctx.strokeStyle = color;
		ctx.lineCap = 'round';
		const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const steps = Math.max(1, Math.round(length / 0.8));
		const [nx, nz] = length ? [-(b[1] - a[1]) / length, (b[0] - a[0]) / length] : [0, 0];
		for (let pass = 0; pass < 2; pass++) {
			ctx.lineWidth = pass ? 1 : 1.7;
			ctx.beginPath();
			for (let i = 0; i <= steps; i++) {
				const t = i / steps;
				// The ends stay put, so traced walls meet at their corners.
				const stray =
					i === 0 || i === steps
						? 0
						: (noise(a[0] + b[0] * 3, a[1] + b[1] * 3, i + pass * 17) - 0.5) * 2 * wobble;
				const [sx, sy] = this.toScreen(
					a[0] + (b[0] - a[0]) * t + nx * stray,
					a[1] + (b[1] - a[1]) * t + nz * stray
				);
				if (i === 0) ctx.moveTo(sx, sy);
				else ctx.lineTo(sx, sy);
			}
			ctx.stroke();
		}
	}

	ring(at: [number, number], radius: number, color: string): void {
		const [sx, sy] = this.toScreen(at[0], at[1]);
		this.ctx.strokeStyle = color;
		this.ctx.lineWidth = 1.5;
		this.ctx.beginPath();
		this.ctx.arc(sx, sy, radius * this.zoom, 0, Math.PI * 2);
		this.ctx.stroke();
	}

	/** A wavy line from `from`, `length` metres east: water. */
	wave(from: [number, number], length: number): void {
		const ctx = this.ctx;
		ctx.strokeStyle = C.ink;
		ctx.lineWidth = 1;
		ctx.beginPath();
		for (let i = 0; i <= 12; i++) {
			const t = i / 12;
			const [sx, sy] = this.toScreen(
				from[0] + t * length,
				from[1] + Math.sin(t * Math.PI * 4) * 0.15
			);
			if (i === 0) ctx.moveTo(sx, sy);
			else ctx.lineTo(sx, sy);
		}
		ctx.stroke();
	}

	label(text: string, at: [number, number], color: string): void {
		const [sx, sy] = this.toScreen(at[0], at[1]);
		this.ctx.fillStyle = color;
		this.ctx.font = `italic ${Math.round(Math.max(10, Math.min(15, this.zoom * 1.2)))}px Cinzel, serif`;
		this.ctx.textAlign = 'center';
		this.ctx.textBaseline = 'middle';
		this.ctx.fillText(text, sx, sy);
	}
}

/** A repeatable 0..1 from three numbers. */
function noise(a: number, b: number, c: number): number {
	const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
	return s - Math.floor(s);
}
