"""The Parish Walk (docs/handoff-pivot.md, depth 1): the grand lit hall at the heart of the Parish.

Grey box, for scale: flat colours named by use (texturing it later is a change to its materials).
Builds art/blender/rooms/parish-walk.blend (refusing to replace one that exists: from then on the
.blend is the source), bakes its light and exports art/export/rooms/parish-walk.glb. Headless:

    blender -b --factory-startup -P scripts/blender/map/parish_walk.py            # build, bake, save, export
    blender -b --factory-startup -P scripts/blender/map/parish_walk.py -- --force # rebuild over hand edits
    blender -b art/blender/rooms/parish-walk.blend -P scripts/blender/map/parish_walk.py -- --bake
    blender -b art/blender/rooms/parish-walk.blend -P scripts/blender/map/parish_walk.py -- --export

Layout, Blender axes (+Y north, Z up, metres). The origin is the floor in the middle of the
entrance, on the inside face of the north wall; the hall runs south from it:

    entrance (y = 0)  upper hall  first stairs  landing (halls east and west)  second stairs  lower hall  end (doorway on)

Wide and tall, its ceiling level all the way while the floor steps down, so the space opens up as
you go. Whitewashed walls under a barrel vault, electric cage lamps along both sides.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import kit  # noqa: E402

NAME = "parish-walk"

common.add_materials(
    {
        "mat-walk-wall": {"color": (0.78, 0.75, 0.68), "roughness": 0.9},  # whitewashed brick
        "mat-walk-vault": {"color": (0.72, 0.69, 0.62), "roughness": 0.9},
        "mat-walk-floor": {"color": (0.36, 0.34, 0.31), "roughness": 0.85},  # stone flags
        "mat-walk-stair": {"color": (0.44, 0.42, 0.38), "roughness": 0.85},
        "mat-walk-end": {"color": (0.01, 0.01, 0.01), "roughness": 1.0},  # on into the dark
        "mat-walk-lamp": {"color": (0.12, 0.11, 0.1), "roughness": 0.6},  # the cages
    }
)

HALF = 5.0  # 10 m wall to wall
SPRING = 7.0  # the walls' height over the upper hall's floor...
RISE = 3.0  # ...and the vault over them: 10 m to the crown, level all the way along
WALL_T = 0.6
APEX = SPRING + RISE

# The doorway in from the tunnel (tunnel-0's end), and the one on at the far end.
ENTRANCE = (2.0, 2.6)  # width, height
END_DOOR = (3.0, 4.0)

# Along the hall (y goes negative southward): each stretch's start and floor height.
UPPER = 22.0  # the upper hall's length
STAIR_1 = (8, 0.18, 0.42)  # risers, rise, tread
LANDING = 14.0
STAIR_2 = (12, 0.18, 0.42)
LOWER = 22.0

Y_STAIR_1 = -UPPER
Y_LANDING = Y_STAIR_1 - STAIR_1[0] * STAIR_1[2]
Y_STAIR_2 = Y_LANDING - LANDING
Y_LOWER = Y_STAIR_2 - STAIR_2[0] * STAIR_2[2]
Y_END = Y_LOWER - LOWER
Z_LANDING = -STAIR_1[0] * STAIR_1[1]
Z_LOWER = Z_LANDING - STAIR_2[0] * STAIR_2[1]

# The halls off the landing, east and west: an opening this wide and tall, in the middle of it.
SIDE_W = 4.0
SIDE_H = 5.0
SIDE_LEN = 8.0
SIDE_Y = (Y_LANDING + Y_STAIR_2) / 2
SIDE_DOOR = (2.4, 3.0)  # the doorway at each one's far end
SIDE_JOINED = {0, 1}  # the halls (0 east, 1 west) a hall in the assembly joins: the Charnel House's, the Priests' Crypt's

ARC = 16  # points across the vault


def vault_z(lateral):
    return SPRING + RISE * math.sqrt(max(0.0, 1 - (lateral / HALF) ** 2))


def arc():
    return [(HALF * math.cos(math.pi * k / ARC), vault_z(HALF * math.cos(math.pi * k / ARC))) for k in range(ARC + 1)]


def floor_runs():
    """The floor, north to south, as (y_north, y_south, z) flats: each tread a flat of its own."""
    runs = [(0.0, Y_STAIR_1, 0.0)]
    for (count, rise, tread), y0, z0 in ((STAIR_1, Y_STAIR_1, 0.0), (STAIR_2, Y_STAIR_2, Z_LANDING)):
        for k in range(count):
            runs.append((y0 - k * tread, y0 - (k + 1) * tread, z0 - (k + 1) * rise))
        if (count, rise, tread) == STAIR_1:
            runs.append((Y_LANDING, Y_STAIR_2, Z_LANDING))
    runs.append((Y_LOWER, Y_END, Z_LOWER))
    return runs


def side_wall(mb, x, inside):
    """A side wall (x = +-HALF), strip by strip down the floor's steps, the landing's hall cut out."""
    W = "mat-walk-wall"
    s0, s1 = SIDE_Y + SIDE_W / 2, SIDE_Y - SIDE_W / 2
    for yn, ys, z in floor_runs():
        cuts = sorted({yn, ys, *[c for c in (s0, s1) if ys < c < yn]}, reverse=True)
        for a, b in zip(cuts, cuts[1:]):
            opening = s1 - 1e-6 <= b and a <= s0 + 1e-6
            bottom = z + SIDE_H if opening else z
            mb.face([(x, a, bottom), (x, b, bottom), (x, b, SPRING), (x, a, SPRING)], W, facing=inside)


def floors(mb):
    prev = None
    for yn, ys, z in floor_runs():
        mat = "mat-walk-floor" if yn - ys > 1.0 else "mat-walk-stair"
        mb.face([(-HALF, ys, z), (HALF, ys, z), (HALF, yn, z), (-HALF, yn, z)], mat, facing=(0, 0, 1))
        if prev is not None and prev > z:
            # The riser down to this flat, facing back up the hall.
            mb.face([(-HALF, yn, z), (HALF, yn, z), (HALF, yn, prev), (-HALF, yn, prev)], "mat-walk-stair", facing=(0, 1, 0))
        prev = z


def end_wall(mb, y, z, door, inside):
    """A wall across the hall at y (its floor at z), a doorway through its middle, up into the vault."""
    W = "mat-walk-wall"
    dw, dh = door[0] / 2, door[1]
    mb.face([(-HALF, y, z), (-dw, y, z), (-dw, y, SPRING), (-HALF, y, SPRING)], W, facing=inside)
    mb.face([(dw, y, z), (HALF, y, z), (HALF, y, SPRING), (dw, y, SPRING)], W, facing=inside)
    mb.face([(-dw, y, z + dh), (dw, y, z + dh), (dw, y, SPRING), (-dw, y, SPRING)], W, facing=inside)
    mb.face([(lat, y, h) for lat, h in arc()], "mat-walk-vault", facing=inside)


def doorway(mb, coll, root, name, y, z, door, outward):
    """A doorway's reveal through the wall (WALL_T deep), dark at its far side until a room or a
    tunnel joins it, a wall standing in for that; and a socket marker there."""
    dw, dh = door[0] / 2, door[1]
    far = y + outward * WALL_T
    lo, hi = (min(y, far), max(y, far))
    common.inward_box(mb, (-dw, lo, z), (dw, hi, z + dh), "mat-walk-wall", skip={"+y", "-y"})
    common.marker(coll, root, f"socket-{name}", (0.0, far + outward * 0.05, z))


def vault(mb):
    pts = arc()
    for (l0, z0), (l1, z1) in zip(pts, pts[1:]):
        mb.face([(l0, 0.0, z0), (l1, 0.0, z1), (l1, Y_END, z1), (l0, Y_END, z0)], "mat-walk-vault", facing=(-(l0 + l1) / 2, 0, -(z0 + z1) / 2 + SPRING - 1))


def side_halls(mb, coll, root):
    """A hall off each side of the landing, ending in a wall with a doorway (SIDE_DOOR) through it.
    A doorway in SIDE_JOINED opens onto the hall joined there (the assembly's); any other is dark
    at its far side, a wall standing just past it, until one is."""
    W = "mat-walk-wall"
    z = Z_LANDING
    y0, y1 = SIDE_Y - SIDE_W / 2, SIDE_Y + SIDE_W / 2
    dw, dh = SIDE_DOOR[0] / 2, SIDE_DOOR[1]
    top = z + SIDE_H
    for k, s in enumerate((1, -1)):
        x0, x1 = sorted((s * HALF, s * (HALF + SIDE_LEN)))
        end = s * (HALF + SIDE_LEN)
        far = end + s * WALL_T
        common.inward_box(mb, (x0, y0, z), (x1, y1, top), W, skip={"-x", "+x"})
        # The end wall round its doorway, seen from the hall.
        inside = (-s, 0, 0)
        mb.face([(end, y0, z), (end, SIDE_Y - dw, z), (end, SIDE_Y - dw, top), (end, y0, top)], W, facing=inside)
        mb.face([(end, SIDE_Y + dw, z), (end, y1, z), (end, y1, top), (end, SIDE_Y + dw, top)], W, facing=inside)
        mb.face([(end, SIDE_Y - dw, z + dh), (end, SIDE_Y + dw, z + dh), (end, SIDE_Y + dw, top), (end, SIDE_Y - dw, top)], W, facing=inside)
        e0, e1 = sorted((end, far))
        common.inward_box(mb, (e0, SIDE_Y - dw, z), (e1, SIDE_Y + dw, z + dh), W, skip={"-x", "+x"})
        if k not in SIDE_JOINED:
            mb.face([(far, SIDE_Y - dw, z), (far, SIDE_Y + dw, z), (far, SIDE_Y + dw, z + dh), (far, SIDE_Y - dw, z + dh)], "mat-walk-end", facing=inside)
            f0, f1 = sorted((far, far + s * 0.3))
            common.col_span(coll, root, f"col-side-shut-{k}", (f0, SIDE_Y - dw, z - 0.3), (f1, SIDE_Y + dw, z + dh))
        common.col_span(coll, root, f"col-side-floor-{k}", (x0, y0, z - 0.3), (x1, y1, z))
        common.col_span(coll, root, f"col-side-roof-{k}", (x0, y0, top), (x1, y1, top + 0.4))
        common.col_span(coll, root, f"col-side-n-{k}", (x0, y1, z), (x1, y1 + WALL_T, top))
        common.col_span(coll, root, f"col-side-s-{k}", (x0, y0 - WALL_T, z), (x1, y0, top))
        common.col_span(coll, root, f"col-side-end-{k}-0", (e0, y0, z), (e1, SIDE_Y - dw, top))
        common.col_span(coll, root, f"col-side-end-{k}-1", (e0, SIDE_Y + dw, z), (e1, y1, top))
        common.col_span(coll, root, f"col-side-end-{k}-2", (e0, SIDE_Y - dw, z + dh), (e1, SIDE_Y + dw, top))
        common.marker(coll, root, f"socket-side-{k}", (far + s * 0.05, SIDE_Y, z))


def colliders(coll, root):
    top = APEX + 0.4
    low = Z_LOWER - 0.3
    span = common.col_span
    # Each flat floor runs on a little over the head of the flight below it, so no gap opens
    # between it and the flight's ramp (the nav grid's columns fall in one).
    over = 0.35
    span(coll, root, "col-upper", (-HALF, Y_STAIR_1 - over, -0.3), (HALF, 0.0, 0.0))
    span(coll, root, "col-landing", (-HALF, Y_STAIR_2 - over, Z_LANDING - 0.3), (HALF, Y_LANDING, Z_LANDING))
    span(coll, root, "col-lower", (-HALF, Y_END, Z_LOWER - 0.3), (HALF, Y_LOWER, Z_LOWER))
    for k, ((count, rise, tread), y0, z0) in enumerate(((STAIR_1, Y_STAIR_1, 0.0), (STAIR_2, Y_STAIR_2, Z_LANDING))):
        run, drop = count * tread, count * rise
        length = math.hypot(run, drop)
        common.col(coll, root, f"col-stair-{k}", (0.0, y0 - run / 2, z0 - drop / 2 - rise / 2 - 0.15), (2 * HALF, length, 0.3), pitch=math.atan2(drop, run))
    s0, s1 = SIDE_Y + SIDE_W / 2, SIDE_Y - SIDE_W / 2
    for side, x in (("e", HALF), ("w", -HALF - WALL_T)):
        span(coll, root, f"col-wall-{side}-0", (x, s0, low), (x + WALL_T, 0.0, top))
        span(coll, root, f"col-wall-{side}-1", (x, Y_END, low), (x + WALL_T, s1, top))
        span(coll, root, f"col-wall-{side}-2", (x, s1, Z_LANDING + SIDE_H), (x + WALL_T, s0, top))
    span(coll, root, "col-vault", (-HALF - WALL_T, Y_END, APEX), (HALF + WALL_T, 0.0, top))
    for name, y, z, door, out in (("n", 0.0, 0.0, ENTRANCE, 1), ("s", Y_END, Z_LOWER, END_DOOR, -1)):
        y0, y1 = sorted((y, y + out * WALL_T))
        dw, dh = door[0] / 2, door[1]
        span(coll, root, f"col-end-{name}-0", (-HALF - WALL_T, y0, z - 0.3), (-dw, y1, top))
        span(coll, root, f"col-end-{name}-1", (dw, y0, z - 0.3), (HALF + WALL_T, y1, top))
        span(coll, root, f"col-end-{name}-2", (-dw, y0, z + dh), (dw, y1, top))
    # The far doorway leads nowhere yet: a wall stands just past it.
    span(coll, root, "col-end-s-shut", (-HALF, Y_END - WALL_T - 0.3, Z_LOWER - 0.3), (HALF, Y_END - WALL_T, top))


LAMP_Z = 5.2  # cage lamps on brackets high on the walls, this far over the floor below
LAMP_EVERY = 8.0


def lamp_spots():
    """Where each cage lamp hangs: down both walls, every LAMP_EVERY m, and over the side halls' mouths."""
    spots = []
    y = -4.0
    while y > Y_END + 2.0:
        z = next(z for yn, ys, z in floor_runs() if ys <= y <= yn)
        if abs(y - SIDE_Y) > SIDE_W:
            for x in (HALF - 0.4, -HALF + 0.4):
                spots.append((x, y, z + LAMP_Z))
        y -= LAMP_EVERY
    return spots


def lamps(mb, coll, root):
    """Electric cage lamps: a small dark cage for each, and a bake lamp in it shining down and out
    (never exported: the game's light is the lightmap)."""
    import bpy

    for k, (x, y, z) in enumerate(lamp_spots()):
        mb.box((x - 0.15, y - 0.15, z - 0.2), (x + 0.15, y + 0.15, z + 0.2), "mat-walk-lamp")
        data = bpy.data.lights.new(f"bake-cage-{k}", "AREA")
        data.shape = "SQUARE"
        data.size = 0.3
        data.size_y = 0.3
        data.energy = 140.0
        data.color = (1.0, 0.86, 0.62)  # old filament bulbs, warm
        data.spread = math.radians(170)
        obj = bpy.data.objects.new(f"bake-cage-{k}", data)
        obj.location = (x, y, z - 0.25)
        coll.objects.link(obj)
        obj.parent = root


def build():
    common.empty_scene()
    coll, root = common.room_collection(NAME)
    mb = kit.MeshBuilder(NAME + "-mesh")
    floors(mb)
    side_wall(mb, HALF, (-1, 0, 0))
    side_wall(mb, -HALF, (1, 0, 0))
    vault(mb)
    end_wall(mb, 0.0, 0.0, ENTRANCE, (0, -1, 0))
    end_wall(mb, Y_END, Z_LOWER, END_DOOR, (0, 1, 0))
    doorway(mb, coll, root, "door-0", 0.0, 0.0, ENTRANCE, 1)
    doorway(mb, coll, root, "door-1", Y_END, Z_LOWER, END_DOOR, -1)
    far = Y_END - WALL_T
    dw, dh = END_DOOR[0] / 2, END_DOOR[1]
    mb.face([(-dw, far, Z_LOWER), (dw, far, Z_LOWER), (dw, far, Z_LOWER + dh), (-dw, far, Z_LOWER + dh)], "mat-walk-end", facing=(0, 1, 0))
    side_halls(mb, coll, root)
    lamps(mb, coll, root)
    # While the map is being built: somewhere to start (the map's start, under-parish.ts) and a
    # way out (stand by it and hold interact), so the room is checked without the walk here.
    for k, x in enumerate((-1.5, 1.5, -3.0, 3.0)):
        common.marker(coll, root, f"spawn-{k}", (x, -3.0, 0.0), toward=(0, -1))
    common.marker(coll, root, "extract-0", (0.0, -1.5, 0.0))
    common.lightmap_uv(mb.finish(coll, root))
    colliders(coll, root)
    return coll


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if "--export" not in args and "--bake" not in args:
        blend = os.path.join(common.BLEND_DIR, NAME + ".blend")
        if os.path.exists(blend) and "--force" not in args:
            raise SystemExit(f"{os.path.relpath(blend, common.REPO)} exists: export it (-- --export), or rebuild with -- --force")
        build()
    if "--bake" in args or "--export" not in args:
        import time

        import bpy
        import probes

        mesh = bpy.data.objects[NAME + "-mesh"]
        path, peak = common.bake_lightmap(mesh, os.path.join(common.EXPORT_DIR, NAME + ".lightmap.png"), samples=256)
        print(f"  {os.path.relpath(path, common.REPO)} (brightest {peak:.2f})")
        started = time.time()
        lamps_ = [o for o in bpy.data.objects if o.type == "LIGHT" and o.name.startswith("bake-")]
        probe_path = os.path.join(common.EXPORT_DIR, NAME + ".probes.bin")
        inside, total = probes.bake_probes(mesh, bpy.data.images[mesh.name + "-lightmap"], lamps_, probe_path)
        print(f"  {os.path.relpath(probe_path, common.REPO)}: {inside} of {total} probes in the room, {time.time() - started:.0f} s")
    if "--export" not in args:
        print("  " + os.path.relpath(common.save_blend(NAME), common.REPO))
    print("  " + os.path.relpath(common.export_room(NAME), common.REPO))


if __name__ == "__main__":
    main()
