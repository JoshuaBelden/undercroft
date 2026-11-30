"""Grey-box rooms from a short description (docs/dev/fixed-map.md#grey-boxes).

A `Room` is a box of a room: its size, its walls' height, a barrel vault or a flat ceiling, its
doorways, and a list of parts added inside (pillars, stairs, pits, water, niches, lamps, ropes,
props). Building one makes the room's collection, mesh, colliders and markers in the empty scene;
`build_room` bakes its light (when it has lamps), saves art/blender/rooms/<room>.blend and exports
art/export/rooms/<room>.glb, as each hand-written room script does.

Room space (Blender axes, metres): the origin is the middle of the floor, x across (`w`), y along
(`d`), the floor at z = 0. Every room gets spawn markers by its first doorway (the admin teleport
goes to each; a junction has none), and a way out (`extract-0`) only where the map has one.

The spec half (Room, Door, the door's far side) uses no Blender, so the layout (catalogue.py) can
place rooms from it without building them.
"""

import math

WALL_T = 0.6
# Doorways by the passage that joins them (layout.py's PASSAGES): width, height.
DOOR = (2.4, 3.0)  # a hall: 3.2 m wide, 3 m to its springing
ROAD = (4.0, 4.0)  # a quarry road or processional way, 5 m wide
SQUEEZE = (1.2, 2.0)  # a crack, 1.4 m wide (1.2: a creature fits the nav lattice through it)
CRAWL = (1.2, 1.0)  # a low culvert or burrow, 1.6 m wide, 1.15 m high: crawled, not crouched
OUT = {"n": (0, 1), "s": (0, -1), "e": (1, 0), "w": (-1, 0)}


class Door:
    """A doorway in a wall (`n`, `s`, `e` or `w`), `at` along it from the wall's middle (x for the
    north and south walls, y for the east and west), its floor `z` over the room's floor. `joined`:
    a hall joins it; one that isn't is dark past its doorway, a wall standing there."""

    def __init__(self, name, wall, at=0.0, z=0.0, size=DOOR, joined=True):
        self.name, self.wall, self.at, self.z, self.size, self.joined = name, wall, at, z, size, joined


class Room:
    """`extract`: where its way out is (room space), if it has one. `spawns`: somewhere to start, by
    its first doorway (not in a junction). A room stacked on another (the Bone Well's) has its
    ceiling's faces but no collider there (`ceiling_solid`), the floor above being the room
    above's, and no shaft up through the rock round a ceiling hole (`ceiling_shaft`)."""

    def __init__(self, name, w, d, h, rise=0.0, axis="y", colours=None, doors=(), parts=(), lit=False,
                 extract=None, spawns=True, ceiling_solid=True, ceiling_shaft=0.6, sets=None, loot=()):
        self.name = name
        # Its lootables (`Builder.loot`): (type, wall, at) against a wall, or (type, (x, y, z),
        # (toward x, toward y)) standing where it is put.
        self.loot = list(loot)
        # Texture sets by use over its depth's (common.DEPTH_SETS); None keeps that use's colour.
        self.sets = sets or {}
        self.depth = None  # set from the layout before a build
        self.w, self.d, self.h, self.rise, self.axis = w, d, h, rise, axis
        self.colours = colours or {}
        self.doors = list(doors)
        self.parts = list(parts)
        # Floor holes (pits, wells) cut by parts: (x0, y0, x1, y1).
        self.holes = []
        # Ceiling holes (a shaft down from the room above): (x0, y0, x1, y1).
        self.ceiling_holes = []
        self.lit = lit
        self.extract = extract
        self.spawns = spawns
        self.ceiling_solid = ceiling_solid
        self.ceiling_shaft = ceiling_shaft

    def door(self, name):
        return next(d for d in self.doors if d.name == name)

    def far(self, name):
        """A doorway's far side, where a hall starts (room space), and the way out of the room."""
        d = self.door(name)
        ox, oy = OUT[d.wall]
        if d.wall in "ns":
            return (d.at, oy * (self.d / 2 + WALL_T), d.z), (ox, oy)
        return (ox * (self.w / 2 + WALL_T), d.at, d.z), (ox, oy)

    @property
    def top(self):
        return self.h + self.rise

    def bounds(self):
        """Its extent in room space, walls and all: (lo, hi)."""
        t = WALL_T
        return (-self.w / 2 - t, -self.d / 2 - t, -0.5), (self.w / 2 + t, self.d / 2 + t, self.top + 0.5)


# Lootables' footprints, across (along its wall), high, deep (out from it), m: as `size` in
# src/lib/content/lootables.ts (fixed.test.ts checks each one placed fits where it stands).
LOOT_SIZE = {
    "crate": (0.94, 0.55, 0.64),
    "corpse": (1.3, 0.52, 1.05),
    "trunk": (0.9, 0.73, 0.67),
    "niche": (0.7, 0.45, 0.35),
    "bonePile": (0.91, 0.21, 0.88),
    "sarcophagus": (2.0, 0.8, 0.9),
    "toolChest": (1.0, 0.6, 0.55),
    "locker": (0.6, 1.8, 0.5),
    "satchel": (0.45, 0.3, 0.3),
    "offeringBox": (0.4, 0.5, 0.3),
    "vestryCabinet": (1.0, 1.6, 0.5),
    "ratNest": (0.9, 0.35, 0.8),
    "cocoon": (1.8, 0.6, 0.6),
    "stash": (0.4, 0.3, 0.3),
    "cache": (0.5, 0.35, 0.35),
    "alcove": (0.8, 1.2, 0.4),
    "font": (0.7, 1.0, 0.7),
}


def _footprint(centre, w, d, toward):
    """A lootable's footprint (x0, y0, x1, y1), `w` across and `d` deep, facing `toward`."""
    x, y = centre
    across_x = abs(toward[1]) > abs(toward[0])
    hx, hy = (w / 2, d / 2) if across_x else (d / 2, w / 2)
    return (x - hx, y - hy, x + hx, y + hy)


def _overlaps(a, b, pad):
    return a[0] < b[2] + pad and b[0] < a[2] + pad and a[1] < b[3] + pad and b[1] < a[3] + pad


def _apron(room, door):
    """The floor in front of a doorway, kept clear: its width and a bit, 1.6 m into the room."""
    hw, hd = room.w / 2, room.d / 2
    half = door.size[0] / 2 + 0.3
    return {
        "n": (door.at - half, hd - 1.6, door.at + half, hd),
        "s": (door.at - half, -hd, door.at + half, -hd + 1.6),
        "e": (hw - 1.6, door.at - half, hw, door.at + half),
        "w": (-hw, door.at - half, -hw + 1.6, door.at + half),
    }[door.wall]


# --------------------------------------------------------------------------------------------
# Building (Blender from here on)


class Builder:
    """What a part builds with: the mesh, the collection, materials by use (`self.m("wall")`)."""

    def __init__(self, room, common, kit):
        self.room, self.common, self.kit = room, common, kit
        self.coll, self.root = common.room_collection(room.name)
        self.mb = kit.MeshBuilder(room.name + "-mesh")
        self.prefix = "mat-" + room.name
        palette = {
            "wall": (0.6, 0.58, 0.54),
            "vault": (0.55, 0.53, 0.5),
            "floor": (0.42, 0.4, 0.37),
            "accent": (0.5, 0.47, 0.42),
            "stone": (0.5, 0.48, 0.44),  # stairs, landings, ledges, pillars: cut stone
            "dark": (0.01, 0.01, 0.01),
            "metal": (0.14, 0.12, 0.1),
            "wood": (0.3, 0.2, 0.12),
            "bone": (0.78, 0.74, 0.62),
            "water": (0.035, 0.045, 0.05),
            "lamp": (0.12, 0.11, 0.1),
        }
        palette.update(room.colours)
        # Textured where its depth (or the room) has a set for that use; a flat colour otherwise.
        sets = {**common.DEPTH_SETS.get(room.depth, {}), **room.sets}
        common.add_materials(
            {
                f"{self.prefix}-{k}": dict(sets[k]) if sets.get(k) else {"color": c, "roughness": 0.08 if k == "water" else 0.85}
                for k, c in palette.items()
            }
        )
        self.lamps = 0
        self.markers = 0
        # Solid things standing on the floor (lo, hi): nobody is spawned inside one.
        self.solids = []

    def m(self, use):
        return f"{self.prefix}-{use}"

    def loot(self, kind, where, at):
        """A lootable (a `lootable-<kind>-<n>` marker: what it is and holds is the game's).

        `where` a wall ("n", "e", "s", "w"): against it, its back to the wall, facing in, at `at`
        along it, or the nearest place to that along it clear of the doorways, the holes in the
        floor, solid parts and the other lootables (raises if there is none). Or `where` an
        (x, y, z) and `at` the way it faces: just there (on a plinth, under the water)."""
        w, _, d = LOOT_SIZE[kind]
        hw, hd = self.room.w / 2, self.room.d / 2
        taken = getattr(self, "looted", [])
        self.looted = taken
        if not isinstance(where, str):
            x, y, z = where
            self._loot_marker(kind, (x, y, z), at)
            taken.append(_footprint((x, y), w, d, at))
            return
        inward = {"n": (0, -1), "s": (0, 1), "e": (-1, 0), "w": (1, 0)}[where]
        span = self.room.w if where in "ns" else self.room.d
        for k in range(0, 41):
            along = at + (k + 1) // 2 * 0.5 * (1 if k % 2 else -1)
            if abs(along) > span / 2 - w / 2 - 0.3:
                continue
            gap = d / 2 + 0.05
            x, y = {"n": (along, hd - gap), "s": (along, -hd + gap), "e": (hw - gap, along), "w": (-hw + gap, along)}[where]
            box = _footprint((x, y), w, d, inward)
            if any(_overlaps(box, other, 0.3) for other in taken):
                continue
            if any(_overlaps(box, (h[0], h[1], h[2], h[3]), 0.3) for h in self.room.holes):
                continue
            if any(lo[2] < 1.8 and _overlaps(box, (lo[0], lo[1], hi[0], hi[1]), 0.2) for lo, hi in self.solids):
                continue
            if any(_overlaps(box, _apron(self.room, door), 0.0) for door in self.room.doors if door.z < 1.5):
                continue
            self._loot_marker(kind, (x, y, 0.0), inward)
            taken.append(box)
            return
        raise SystemExit(f"{self.room.name}: nowhere on its {where} wall near {at} for a {kind}")

    def _loot_marker(self, kind, at, toward):
        k = sum(1 for o in self.coll.objects if o.name.startswith(f"lootable-{kind}-"))
        self.marker(f"lootable-{kind}-{k}", at, toward=toward)

    def col(self, name, lo, hi):
        return self.common.col_span(self.coll, self.root, f"col-{name}", lo, hi)

    def marker(self, name, loc, toward=None, **props):
        return self.common.marker(self.coll, self.root, name, loc, toward, **props)

    # Parts' helpers --------------------------------------------------------------------------

    def block(self, name, lo, hi, use="accent", solid=True, skip=()):
        """A box of a thing (a table, a pump, a sarcophagus), solid unless told."""
        self.mb.box(lo, hi, self.m(use), skip=set(skip) | ({"-z"} if lo[2] <= 1e-6 else set()))
        if solid:
            self.col(name, lo, hi)
            self.solids.append((lo, hi))

    def lamp(self, x, y, z, watts=120.0, colour=(1.0, 0.86, 0.62), size=0.3, cage=True):
        """A bake lamp (never exported: the game's light is the lightmap), in a little dark cage."""
        import bpy

        if cage:
            self.mb.box((x - 0.12, y - 0.12, z - 0.15), (x + 0.12, y + 0.12, z + 0.15), self.m("lamp"))
        k = self.lamps
        self.lamps += 1
        data = bpy.data.lights.new(f"bake-lamp-{k}", "AREA")
        data.shape = "SQUARE"
        data.size = data.size_y = size
        data.energy = watts
        data.color = colour
        data.spread = math.radians(175)
        obj = bpy.data.objects.new(f"bake-lamp-{k}", data)
        obj.location = (x, y, z - 0.2)
        self.coll.objects.link(obj)
        obj.parent = self.root

    def stair(self, name, x0, y0, along, width, risers, rise=0.18, tread=0.32, z0=0.0, solid=True, use="stone"):
        """A straight flight: its foot's near corner-middle at (x0, y0) on z0, rising `along` (one of
        OUT's ways), `width` across. Solid beneath (`solid`), or a hanging flight 0.4 m thick."""
        ax, ay = OUT[along]
        lx, ly = -ay, ax  # across, to its left
        mat = self.m(use)
        half = width / 2

        def at(s, t, z):
            return (x0 + ax * s + lx * t, y0 + ay * s + ly * t, z)

        for k in range(risers):
            s, z_lo, z_hi = k * tread, z0 + k * rise, z0 + (k + 1) * rise
            self.mb.face([at(s, -half, z_lo), at(s, half, z_lo), at(s, half, z_hi), at(s, -half, z_hi)], mat, facing=(-ax, -ay, 0))
            self.mb.face([at(s, -half, z_hi), at(s, half, z_hi), at(s + tread, half, z_hi), at(s + tread, -half, z_hi)], mat, facing=(0, 0, 1))
            bottom = z0 if solid else max(z0, z_hi - 0.5)
            for t, side in ((-half, -1), (half, 1)):
                self.mb.face([at(s, t, bottom), at(s + tread, t, bottom), at(s + tread, t, z_hi), at(s, t, z_hi)], mat, facing=(lx * side, ly * side, 0))
            if not solid:
                self.mb.face([at(s, -half, bottom), at(s + tread, -half, bottom), at(s + tread, half, bottom), at(s, half, bottom)], mat, facing=(0, 0, -1))
        run, drop = risers * tread, risers * rise
        length = math.hypot(run, drop)
        pitch = math.atan2(drop, run)
        thick = 2.5 if solid else 0.4
        # The top runs from the foot to the head, a quarter step up; the slab under it.
        cs = run / 2 + math.sin(pitch) * thick / 2
        cz = z0 + drop / 2 + rise / 4 - math.cos(pitch) * thick / 2
        cx, cy, _ = at(cs, 0.0, 0.0)
        obj = self.common.col(self.coll, self.root, f"col-stair-{name}", (cx, cy, cz), (width, length, thick))
        obj.rotation_euler = (pitch, 0, math.atan2(ay, ax) - math.pi / 2)
        return at(run, 0.0, z0 + drop)

    def platform(self, name, lo, hi, use="stone"):
        """A raised floor, solid to the room's floor (a dais, a landing, a ledge)."""
        self.block(name, lo, hi, use)

    def pit(self, name, x0, y0, x1, y1, depth, use="dark", bottom=True):
        """A hole in the floor down a shaft `depth` deep; with `bottom`, a floor at its foot."""
        self.room.holes.append((x0, y0, x1, y1))
        self.common.inward_box(self.mb, (x0, y0, -depth), (x1, y1, 0.0), self.m("wall"), skip={"+z", "-z"} if not bottom else {"+z"})
        if bottom:
            self.mb.face([(x0, y0, -depth + 0.01), (x1, y0, -depth + 0.01), (x1, y1, -depth + 0.01), (x0, y1, -depth + 0.01)], self.m(use), facing=(0, 0, 1))
            self.col(f"{name}-bottom", (x0, y0, -depth - 0.3), (x1, y1, -depth))
        t = 0.3
        self.col(f"{name}-w", (x0 - t, y0, -depth), (x0, y1, 0.0))
        self.col(f"{name}-e", (x1, y0, -depth), (x1 + t, y1, 0.0))
        self.col(f"{name}-s", (x0 - t, y0 - t, -depth), (x1 + t, y0, 0.0))
        self.col(f"{name}-n", (x0 - t, y1, -depth), (x1 + t, y1 + t, 0.0))

    def water(self, name, x0, y0, x1, y1, z_floor, z_surface):
        """Water over a sunken floor: a dark sheet on top, and a swimmable volume under it."""
        self.mb.face([(x0, y0, z_surface), (x1, y0, z_surface), (x1, y1, z_surface), (x0, y1, z_surface)], self.m("water"), facing=(0, 0, 1))
        vol = self.kit.vol_box(self.coll, self.root, f"vol-water-{name}", (x0, y0, z_floor), (x1, y1, z_surface))
        return vol

    def basin(self, name, x0, y0, x1, y1, depth, surface=None):
        """A sunken floor (a pool, a flooded nave): the room's floor cut away, walls round it, its
        floor `depth` down; water to `surface` (z, room space) if given."""
        self.room.holes.append((x0, y0, x1, y1))
        self.common.inward_box(self.mb, (x0, y0, -depth), (x1, y1, 0.0), self.m("wall"), skip={"+z", "-z"})
        self.mb.face([(x0, y0, -depth), (x1, y0, -depth), (x1, y1, -depth), (x0, y1, -depth)], self.m("floor"), facing=(0, 0, 1))
        self.col(f"{name}-floor", (x0, y0, -depth - 0.3), (x1, y1, -depth))
        self.sides(name, x0, y0, x1, y1, -depth)
        if surface is not None:
            self.water(name, x0, y0, x1, y1, -depth, surface)

    def sides(self, name, x0, y0, x1, y1, bottom):
        """Solid sides round a hole in the floor, down to `bottom`: what a swimmer, or someone at
        the foot of a pit, mantles out against (the floor round it is only a thin slab)."""
        t = 0.3
        hw, hd = self.room.w / 2, self.room.d / 2
        for side, lo, hi in (
            ("w", (x0 - t, y0, bottom), (x0, y1, 0.0)),
            ("e", (x1, y0, bottom), (x1 + t, y1, 0.0)),
            ("s", (x0 - t, y0 - t, bottom), (x1 + t, y0, 0.0)),
            ("n", (x0 - t, y1, bottom), (x1 + t, y1 + t, 0.0)),
        ):
            # A side on the room's wall is the wall already.
            if lo[0] >= hw - 1e-6 or hi[0] <= -hw + 1e-6 or lo[1] >= hd - 1e-6 or hi[1] <= -hd + 1e-6:
                continue
            self.col(f"{name}-side-{side}", lo, hi)

    def pillars(self, name, xs, ys, size=1.0, use="stone"):
        h = size / 2
        k = 0
        for x in xs:
            for y in ys:
                top = self.room.h + self.room.rise + 0.1
                self.mb.box((x - h, y - h, 0.0), (x + h, y + h, top), self.m(use), skip={"-z", "+z"})
                self.col(f"{name}-{k}", (x - h, y - h, 0.0), (x + h, y + h, top))
                k += 1

    def rope(self, x, y, z_top, length):
        """A rope hanging from (x, y, z_top), `length` down: climbed (docs/dev/rope.md)."""
        k = self.markers
        self.markers += 1
        self.marker(f"rope-{k}", (x, y, z_top), length=length)


def niche_holes(room, wall, xs, zs, size):
    """Holes for burial niches in a wall: (wall, [(s0, s1, z0, z1)]) as wall_with_hole measures."""
    long, tall = size
    span = room.w if wall in "ns" else room.d
    return [(x + span / 2, x + span / 2 + long, z, z + tall) for x in xs for z in zs]


def build(room, common, kit):
    """Build `room` into the empty scene: shell, doorways, parts, colliders, markers."""
    common.empty_scene()
    b = Builder(room, common, kit)
    # Parts first: they cut the floor (pits, basins) and add niches to the walls.
    niches = {"n": [], "s": [], "e": [], "w": []}
    b.niches = niches
    for part in room.parts:
        part(b)
    # The lootables, once the parts are in (they keep clear of them).
    for spec in room.loot:
        b.loot(*spec)
    shell(b, niches)
    lightmap = b.mb.finish(b.coll, b.root)
    common.lightmap_uv(lightmap)
    # Somewhere to start (the admin teleport), by the first doorway; in a room with no doorway
    # (reached by rope), in its middle. A way out only where the map has one.
    if room.doors:
        (fx, fy, fz), (ox, oy) = room.far(room.doors[0].name)
    else:
        (fx, fy, fz), (ox, oy) = (0.0, room.d / 2 + WALL_T - 3.5, 0.0), (0, 1)
    if room.spawns:
        inside = 3.0 + WALL_T
        sx, sy = fx - ox * inside, fy - oy * inside
        lx, ly = -oy, ox
        # Four along the wall either side of the doorway's line, each well inside the walls and
        # clear of the holes in the floor (a well, a chute, a basin): the first places that are.
        k = 0
        for t in (-1.5, 1.5, -3.0, 3.0, 0.0, -4.5, 4.5, -6.0, 6.0):
            x, y = sx + lx * t, sy + ly * t
            if abs(x) > room.w / 2 - 0.8 or abs(y) > room.d / 2 - 0.8:
                continue
            if any(h[0] - 0.8 < x < h[2] + 0.8 and h[1] - 0.8 < y < h[3] + 0.8 for h in room.holes):
                continue
            if any(lo[0] - 0.6 < x < hi[0] + 0.6 and lo[1] - 0.6 < y < hi[1] + 0.6 and lo[2] < fz + 1.8 for lo, hi in b.solids):
                continue
            if any(_overlaps((x, y, x, y), box, 0.6) for box in getattr(b, "looted", [])):
                continue
            b.marker(f"spawn-{k}", (x, y, fz), toward=(-ox, -oy))
            k += 1
            if k == 4:
                break
    if room.extract:
        b.marker("extract-0", room.extract)
    for d in room.doors:
        (dx, dy, dz), (ox, oy) = room.far(d.name)
        b.marker(f"socket-{d.name}", (dx + ox * 0.05, dy + oy * 0.05, dz))
    return b


def floor_cells(room):
    """The floor as rectangles, round the holes: the plan cut on every hole's edges."""
    xs = sorted({-room.w / 2, room.w / 2, *[h[0] for h in room.holes], *[h[2] for h in room.holes]})
    ys = sorted({-room.d / 2, room.d / 2, *[h[1] for h in room.holes], *[h[3] for h in room.holes]})
    cells = []
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            if any(h[0] < cx < h[2] and h[1] < cy < h[3] for h in room.holes):
                continue
            cells.append((x0, y0, x1, y1))
    return cells


def ceiling_cells(room):
    xs = sorted({-room.w / 2, room.w / 2, *[h[0] for h in room.ceiling_holes], *[h[2] for h in room.ceiling_holes]})
    ys = sorted({-room.d / 2, room.d / 2, *[h[1] for h in room.ceiling_holes], *[h[3] for h in room.ceiling_holes]})
    cells = []
    for x0, x1 in zip(xs, xs[1:]):
        for y0, y1 in zip(ys, ys[1:]):
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            if any(h[0] < cx < h[2] and h[1] < cy < h[3] for h in room.ceiling_holes):
                continue
            cells.append((x0, y0, x1, y1))
    return cells


def shell(b, niches):
    room, mb, common = b.room, b.mb, b.common
    hw, hd, h, t = room.w / 2, room.d / 2, room.h, WALL_T
    W, V, F = b.m("wall"), b.m("vault"), b.m("floor")
    for k, (x0, y0, x1, y1) in enumerate(floor_cells(room)):
        mb.face([(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], F, facing=(0, 0, 1))
        b.col(f"floor-{k}", (x0, y0, -0.3), (x1, y1, 0.0))
    # Walls: (wall, a, b, inside), measured from a.
    walls = {
        "s": ((-hw, -hd), (hw, -hd), (0, 1, 0)),
        "n": ((-hw, hd), (hw, hd), (0, -1, 0)),
        "w": ((-hw, -hd), (-hw, hd), (1, 0, 0)),
        "e": ((hw, -hd), (hw, hd), (-1, 0, 0)),
    }
    # The walls' colliders reach over the ceiling's, unless it is the floor of the room above (open,
    # a shaft room's): there they stop at its floor, or they stand up through it as a lip.
    top = room.top + (0.4 if room.ceiling_solid else 0.0)
    for wall, (a, bb, inside) in walls.items():
        span = room.w if wall in "ns" else room.d
        doors = [d for d in room.doors if d.wall == wall]
        holes = [(d.at - d.size[0] / 2 + span / 2, d.at + d.size[0] / 2 + span / 2, d.z, d.z + d.size[1]) for d in doors]
        common.wall_with_hole(mb, a, bb, 0.0, h, W, inside, holes + niches[wall])
        for k, (s0, s1, z0, z1) in enumerate(niches[wall]):
            # A niche's recess, 0.7 m into the wall.
            p0 = _along(a, bb, s0)
            p1 = _along(a, bb, s1)
            out = (-inside[0], -inside[1])
            lo = (min(p0[0], p1[0], p0[0] + out[0] * 0.7), min(p0[1], p1[1], p0[1] + out[1] * 0.7), z0)
            hi = (max(p0[0], p1[0], p0[0] + out[0] * 0.7), max(p0[1], p1[1], p0[1] + out[1] * 0.7), z1)
            face = {"s": "+y", "n": "-y", "w": "+x", "e": "-x"}[wall]
            common.inward_box(mb, lo, hi, W, skip={face})
        # The wall's collider, but where its doorways go through.
        cuts = sorted({0.0, span, *[x for hole in holes for x in hole[:2]]})
        for k, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
            door = next((d for d, hole in zip(doors, holes) if hole[0] <= s0 + 1e-6 and s1 <= hole[1] + 1e-6), None)
            bands = [(-0.3, top)] if door is None else [(-0.3, door.z), (door.z + door.size[1], top)]
            for j, (z0, z1) in enumerate(bands):
                if z1 - z0 < 1e-3:
                    continue
                lo, hi = _slab(wall, a, bb, s0, s1, t, z0, z1)
                b.col(f"wall-{wall}-{k}-{j}", lo, hi)
        for d in doors:
            (fx, fy, fz), (ox, oy) = room.far(d.name)
            dw, dh = d.size[0] / 2, d.size[1]
            if wall in "ns":
                y0, y1 = sorted((fy, fy - oy * t))
                common.inward_box(mb, (d.at - dw, y0, d.z), (d.at + dw, y1, d.z + dh), W, skip={"-y", "+y"})
                plug = [(d.at - dw, fy, d.z), (d.at + dw, fy, d.z), (d.at + dw, fy, d.z + dh), (d.at - dw, fy, d.z + dh)]
                shut = ((d.at - dw, min(fy, fy + oy * 0.3), d.z - 0.3), (d.at + dw, max(fy, fy + oy * 0.3), d.z + dh))
            else:
                x0, x1 = sorted((fx, fx - ox * t))
                common.inward_box(mb, (x0, d.at - dw, d.z), (x1, d.at + dw, d.z + dh), W, skip={"-x", "+x"})
                plug = [(fx, d.at - dw, d.z), (fx, d.at + dw, d.z), (fx, d.at + dw, d.z + dh), (fx, d.at - dw, d.z + dh)]
                shut = ((min(fx, fx + ox * 0.3), d.at - dw, d.z - 0.3), (max(fx, fx + ox * 0.3), d.at + dw, d.z + dh))
            if d.z > 1e-6:
                # A doorway up the wall: a sill to stand on, its reveal's floor.
                b.col(f"sill-{d.name}", (min(fx, fx - ox * t) if wall in "ew" else d.at - dw, min(fy, fy - oy * t) if wall in "ns" else d.at - dw, d.z - 0.3),
                      (max(fx, fx - ox * t) if wall in "ew" else d.at + dw, max(fy, fy - oy * t) if wall in "ns" else d.at + dw, d.z))
            if not d.joined:
                mb.face(plug, b.m("dark"), facing=(-ox, -oy, 0))
                b.col(f"shut-{d.name}", *shut)
    # The ceiling: a barrel vault along `axis`, or flat (with any holes a shaft comes down through).
    if room.rise > 0:
        n = 18
        across = hw if room.axis == "y" else hd
        pts = [(across * math.cos(math.pi * k / n), h + room.rise * math.sqrt(max(0.0, 1 - math.cos(math.pi * k / n) ** 2))) for k in range(n + 1)]
        for (l0, z0), (l1, z1) in zip(pts, pts[1:]):
            mid = (l0 + l1) / 2
            if room.axis == "y":
                mb.face([(l0, -hd, z0), (l1, -hd, z1), (l1, hd, z1), (l0, hd, z0)], V, facing=(-mid, 0, h - (z0 + z1) / 2 - 1))
            else:
                mb.face([(-hw, l0, z0), (-hw, l1, z1), (hw, l1, z1), (hw, l0, z0)], V, facing=(0, -mid, h - (z0 + z1) / 2 - 1))
        for sgn in (-1, 1):
            if room.axis == "y":
                mb.face([(l, sgn * hd, z) for l, z in pts], V, facing=(0, -sgn, 0))
            else:
                mb.face([(sgn * hw, l, z) for l, z in pts], V, facing=(-sgn, 0, 0))
        b.col("ceiling", (-hw - t, -hd - t, room.top), (hw + t, hd + t, room.top + 0.4))
    else:
        for k, (x0, y0, x1, y1) in enumerate(ceiling_cells(room)):
            mb.face([(x0, y0, h), (x1, y0, h), (x1, y1, h), (x0, y1, h)], V, facing=(0, 0, -1))
            if room.ceiling_solid:
                b.col(f"ceiling-{k}", (x0, y0, h), (x1, y1, h + 0.4))
        for x0, y0, x1, y1 in room.ceiling_holes if room.ceiling_shaft else ():
            # The shaft up through the rock to the room above.
            common.inward_box(mb, (x0, y0, h), (x1, y1, h + room.ceiling_shaft), W, skip={"-z", "+z"})


def _along(a, b, s):
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy)
    return (a[0] + dx / n * s, a[1] + dy / n * s)


def _slab(wall, a, b, s0, s1, t, z0, z1):
    p0, p1 = _along(a, b, s0), _along(a, b, s1)
    if wall == "s":
        return (p0[0], a[1] - t, z0), (p1[0], a[1], z1)
    if wall == "n":
        return (p0[0], a[1], z0), (p1[0], a[1] + t, z1)
    if wall == "w":
        return (a[0] - t, p0[1], z0), (a[0], p1[1], z1)
    return (a[0], p0[1], z0), (a[0] + t, p1[1], z1)


def build_room(room, common, kit, probes, force=False):
    """Build, bake (if it has lamps), save and export a grey-box room."""
    import os

    import bpy

    blend = os.path.join(common.BLEND_DIR, room.name + ".blend")
    if os.path.exists(blend) and not force:
        raise SystemExit(f"{os.path.relpath(blend, common.REPO)} exists: rebuild with -- --force")
    b = build(room, common, kit)
    mesh = bpy.data.objects[room.name + "-mesh"]
    lightmap = os.path.join(common.EXPORT_DIR, room.name + ".lightmap.png")
    probe_path = os.path.join(common.EXPORT_DIR, room.name + ".probes.bin")
    if b.lamps:
        path, peak = common.bake_lightmap(mesh, lightmap, samples=192)
        print(f"  {os.path.relpath(path, common.REPO)} (brightest {peak:.2f})")
        lamps = [o for o in bpy.data.objects if o.type == "LIGHT" and o.name.startswith("bake-")]
        inside, total = probes.bake_probes(mesh, bpy.data.images[mesh.name + "-lightmap"], lamps, probe_path)
        print(f"  {os.path.relpath(probe_path, common.REPO)}: {inside} of {total} probes")
    else:
        # Dark: no lamps, nothing baked; the headlamp lights it. Files from before go.
        for stale in (lightmap, probe_path):
            if os.path.exists(stale):
                os.remove(stale)
    print("  " + os.path.relpath(common.save_blend(room.name), common.REPO))
    print("  " + os.path.relpath(common.export_room(room.name), common.REPO))
