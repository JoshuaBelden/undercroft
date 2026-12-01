/**
 * Play mode (docs/dev/room-viewer.md#play-mode): the room viewer's "Play this room" remembers the
 * room for this tab, the next expedition's arrival takes it (the play page) and the admin teleport
 * puts you in it, on the full map with its doors, lootables, ropes and creatures. Dev only.
 */

const KEY = 'undercroft.roomViewer.play';

/** Descend into this room (a piece id, as the viewer names it) on the next expedition. */
export function wantRoom(room: string): void {
	try {
		sessionStorage.setItem(KEY, room);
	} catch {
		// Storage blocked: play mode just doesn't carry over.
	}
}

/** The room the next expedition should put you in, if any. */
export function wantedRoom(): string | null {
	try {
		return sessionStorage.getItem(KEY);
	} catch {
		return null;
	}
}

/** Take the room wanted, once: the arrival that uses it. */
export function takeRoom(): string | null {
	const room = wantedRoom();
	forgetRoom();
	return room;
}

export function forgetRoom(): void {
	try {
		sessionStorage.removeItem(KEY);
	} catch {
		// Nothing to forget.
	}
}
