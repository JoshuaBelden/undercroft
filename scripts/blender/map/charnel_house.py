"""The Charnel House (docs/handoff-pivot.md, depth 1): where the dead were prepared before going below.

Grey box, for scale: flat colours named by use. Builds art/blender/rooms/charnel-house.blend
(refusing to replace one that exists: from then on the .blend is the source), bakes its light and
exports art/export/rooms/charnel-house.glb. Headless:

    blender -b --factory-startup -P scripts/blender/map/charnel_house.py            # build, bake, save, export
    blender -b --factory-startup -P scripts/blender/map/charnel_house.py -- --force # rebuild over hand edits
    blender -b art/blender/rooms/charnel-house.blend -P scripts/blender/map/charnel_house.py -- --bake
    blender -b art/blender/rooms/charnel-house.blend -P scripts/blender/map/charnel_house.py -- --export

Layout, Blender axes (+Y north, Z up, metres). The origin is the floor in the middle of the
entrance, on the inside face of the west wall; the hall is 22 m east to west by 32 m north to
south, under a vault running north-south:

    west wall: the entrance (from the Parish Walk)
    the middle: stone slab tables in rows, floor drains between
    the south-west: the Bone Chute, a shaft (its grate long gone) down to the Sorting Vault on
                    depth 2: a drop, for your own rope and a piton
    the east wall: the church stair, rising south to a landing 5 m up and the bricked-up arch
                   where it once went on up into the church: depth 1's way out there
    the north and south walls: doorways on to Pump Lane and the Bearers' passage (layout.py)

Partly lit: cage lamps hang over the tables; the chute, the stair and the corners are dark.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import kit  # noqa: E402

NAME = "charnel-house"

common.add_materials(
    {
        "mat-charnel-wall": {"set": "Road015C", "tile": 2.5},  # stone
        "mat-charnel-vault": {"set": "Road015C", "tile": 2.5},
        "mat-charnel-floor": {"set": "Tiles133D", "tile": 1.5},  # tiled, to be washed down
        "mat-charnel-slab": {"set": "Road015C", "tile": 1.0},  # the tables
        "mat-charnel-stair": {"set": "PavingStones127", "tile": 1.5},
        "mat-charnel-drain": {"color": (0.05, 0.05, 0.05), "roughness": 0.6},
        "mat-charnel-grate": {"set": "MetalPlates013", "tile": 0.5, "metallic": 0.15},  # iron
        "mat-charnel-shaft": {"set": "Rock061", "tile": 2.5},
        "mat-charnel-bricked": {"set": "Bricks073C", "tile": 1.5},  # newer brick: noticed
        "mat-charnel-end": {"color": (0.01, 0.01, 0.01), "roughness": 1.0},  # on into the dark
        "mat-charnel-lamp": {"color": (0.12, 0.11, 0.1), "roughness": 0.6},
    }
)

W, D = 22.0, 32.0  # inside, east-west and north-south
Y0, Y1 = -D / 2, D / 2
SPRING = 8.5  # the walls' height...
RISE = 3.0  # ...and the vault over them (11.5 m to the crown)
WALL_T = 0.6
ARC = 20

ENTRANCE = (2.4, 3.0)  # from the Parish Walk's hall
# Doorways in the north and south walls, on to Pump Lane and the Bearers' passage (layout.py):
# their x along the wall, width and height.
END_DOORS = (11.0, 2.4, 3.0)

# The church stair, up the east wall to a landing in the south-east corner.
STAIR_X = (W - 3.5, W)
RISERS, RISE_H, TREAD = 28, 0.18, 0.36
STAIR_FOOT = 2.0  # y where it starts...
STAIR_TOP = STAIR_FOOT - RISERS * TREAD  # ...and where it reaches the landing
LANDING_Z = RISERS * RISE_H
LANDING = ((W - 6.0, W), (Y0, STAIR_TOP))
# The bricked-up arch the stair once went on through, in the east wall over the landing.
BRICKED = ((-13.6, -10.4), (LANDING_Z, LANDING_Z + 3.2), 0.6)  # y, z, its depth

# The tables: three columns of four, each 1.1 by 2.4 m, waist high.
TABLE = (1.1, 2.4, 0.9)
TABLE_X = (6.0, 10.0, 14.0)
TABLE_Y = (11.0, 6.5, 2.0, -2.5)

# The Bone Chute: a square shaft down through the floor, on into the Sorting Vault's ceiling
# (catalogue.py's CHUTE_HOLE, layout.py puts the vault under it): about 11 m from the floor's edge
# to the top of the bone heap under it. No rope: the explorers bring their own, and a piton.
CHUTE = ((4.0, 8.0), (-12.0, -8.0))
CHUTE_DEPTH = 6.0

LAMPS = [(8.0, 9.0), (12.0, 9.0), (8.0, 0.0), (12.0, 0.0)]  # over the tables
LAMP_Z = 6.0


def vault_z(x):
    half = W / 2
    return SPRING + RISE * math.sqrt(max(0.0, 1 - ((x - half) / half) ** 2))


def arc():
    half = W / 2
    return [(half - half * math.cos(math.pi * k / ARC), vault_z(half - half * math.cos(math.pi * k / ARC))) for k in range(ARC + 1)]


def floor(mb):
    """The floor, round the chute's hole."""
    F = "mat-charnel-floor"
    (cx0, cx1), (cy0, cy1) = CHUTE
    rects = [
        ((0.0, Y0), (W, cy0)),
        ((0.0, cy1), (W, Y1)),
        ((0.0, cy0), (cx0, cy1)),
        ((cx1, cy0), (W, cy1)),
    ]
    for (x0, y0), (x1, y1) in rects:
        mb.face([(x0, y0, 0), (x1, y0, 0), (x1, y1, 0), (x0, y1, 0)], F, facing=(0, 0, 1))


def walls(mb):
    Wm = "mat-charnel-wall"
    common.wall_with_hole(mb, (0.0, Y0), (0.0, Y1), 0.0, SPRING, Wm, (1, 0, 0), [(-ENTRANCE[0] / 2 - Y0, ENTRANCE[0] / 2 - Y0, 0.0, ENTRANCE[1])])
    (by0, by1), (bz0, bz1), depth = BRICKED
    common.wall_with_hole(mb, (W, Y0), (W, Y1), 0.0, SPRING, Wm, (-1, 0, 0), [(by0 - Y0, by1 - Y0, bz0, bz1)])
    ex, ew, eh = END_DOORS
    for y, inside in ((Y0, (0, 1, 0)), (Y1, (0, -1, 0))):
        common.wall_with_hole(mb, (0.0, y), (W, y), 0.0, SPRING, Wm, inside, [(ex - ew / 2, ex + ew / 2, 0.0, eh)])
        y0, y1 = sorted((y, y + (WALL_T if y > 0 else -WALL_T)))
        common.inward_box(mb, (ex - ew / 2, y0, 0.0), (ex + ew / 2, y1, eh), Wm, skip={"-y", "+y"})
        mb.face([(x, y, z) for x, z in arc()], "mat-charnel-vault", facing=inside)
    pts = arc()
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        mid = (x0 + x1) / 2
        mb.face([(x0, Y0, z0), (x1, Y0, z1), (x1, Y1, z1), (x0, Y1, z0)], "mat-charnel-vault", facing=(W / 2 - mid, 0, SPRING - (z0 + z1) / 2 - 1))
    # The entrance's reveal, through the west wall: open at its far side, where the hall joins.
    dw, dh = ENTRANCE[0] / 2, ENTRANCE[1]
    common.inward_box(mb, (-WALL_T, -dw, 0.0), (0.0, dw, dh), Wm, skip={"-x", "+x"})
    # The bricked-up arch: a shallow recess, its back the newer brick.
    common.inward_box(mb, (W, by0, bz0), (W + depth, by1, bz1), Wm, skip={"-x", "+x"})
    mb.face([(W + depth, by0, bz0), (W + depth, by1, bz0), (W + depth, by1, bz1), (W + depth, by0, bz1)], "mat-charnel-bricked", facing=(-1, 0, 0))


def tables(mb, coll, root):
    sx, sy, h = TABLE
    k = 0
    for x in TABLE_X:
        for y in TABLE_Y:
            # A thick slab on a plinth.
            mb.box((x - sx / 2, y - sy / 2, h - 0.15), (x + sx / 2, y + sy / 2, h), "mat-charnel-slab")
            mb.box((x - sx / 2 + 0.2, y - sy / 2 + 0.3, 0.0), (x + sx / 2 - 0.2, y + sy / 2 - 0.3, h - 0.15), "mat-charnel-slab", skip={"-z"})
            common.col_span(coll, root, f"col-table-{k}", (x - sx / 2, y - sy / 2, 0.0), (x + sx / 2, y + sy / 2, h))
            k += 1
    # The drains between the columns, a hand above the tiles: dark squares to wash down into.
    for x in ((TABLE_X[0] + TABLE_X[1]) / 2, (TABLE_X[1] + TABLE_X[2]) / 2):
        for y in TABLE_Y:
            mb.face([(x - 0.25, y - 0.25, 0.005), (x + 0.25, y - 0.25, 0.005), (x + 0.25, y + 0.25, 0.005), (x - 0.25, y + 0.25, 0.005)], "mat-charnel-drain", facing=(0, 0, 1))


def chute(mb, coll, root):
    """The Bone Chute: an open shaft down to the Sorting Vault (its grate's frame left round the
    hole), its walls solid, for the rope down it (markers)."""
    (x0, x1), (y0, y1) = CHUTE
    common.inward_box(mb, (x0, y0, -CHUTE_DEPTH), (x1, y1, 0.0), "mat-charnel-shaft", skip={"+z", "-z"})
    t = 0.12
    for lo, hi in (((x0, y0, -0.12), (x0 + t, y1, 0.0)), ((x1 - t, y0, -0.12), (x1, y1, 0.0)), ((x0, y0, -0.12), (x1, y0 + t, 0.0)), ((x0, y1 - t, -0.12), (x1, y1, 0.0))):
        mb.box(lo, hi, "mat-charnel-grate")
    d = 0.3
    for name, lo, hi in (
        ("w", (x0 - d, y0 - d, -CHUTE_DEPTH - 0.6), (x0, y1 + d, -0.3)),
        ("e", (x1, y0 - d, -CHUTE_DEPTH - 0.6), (x1 + d, y1 + d, -0.3)),
        ("s", (x0, y0 - d, -CHUTE_DEPTH - 0.6), (x1, y0, -0.3)),
        ("n", (x0, y1, -CHUTE_DEPTH - 0.6), (x1, y1 + d, -0.3)),
    ):
        common.col_span(coll, root, f"col-chute-{name}", lo, hi)


def church_stair(mb, coll, root):
    """Up the east wall, south, to a landing in the corner: a solid mass of stone under it."""
    S = "mat-charnel-stair"
    sx0, sx1 = STAIR_X
    (lx0, lx1), (ly0, ly1) = LANDING
    for k in range(RISERS):
        y = STAIR_FOOT - k * TREAD
        z_lo, z_hi = k * RISE_H, (k + 1) * RISE_H
        mb.face([(sx0, y, z_lo), (sx1, y, z_lo), (sx1, y, z_hi), (sx0, y, z_hi)], S, facing=(0, 1, 0))
        mb.face([(sx0, y - TREAD, z_hi), (sx1, y - TREAD, z_hi), (sx1, y, z_hi), (sx0, y, z_hi)], S, facing=(0, 0, 1))
    # Its open side, down to the floor, stepped.
    # (A strip under each tread: one stepped polygon would be concave, and doesn't triangulate
    # cleanly.)
    for k in range(RISERS):
        y, h = STAIR_FOOT - k * TREAD, (k + 1) * RISE_H
        mb.face([(sx0, y, 0.0), (sx0, y - TREAD, 0.0), (sx0, y - TREAD, h), (sx0, y, h)], S, facing=(-1, 0, 0))
    # The landing: a block of stone, its top level with the last step.
    mb.box((lx0, ly0, 0.0), (lx1, ly1, LANDING_Z), S, skip={"-z", "+x", "-y"})
    common.col_span(coll, root, "col-landing", (lx0, ly0, 0.0), (lx1, ly1, LANDING_Z))
    # The flight: a thick slab along its slope, solid underneath.
    run, drop = RISERS * TREAD, LANDING_Z
    length = math.hypot(run, drop)
    pitch = math.atan2(drop, run)
    thick = 3.0
    # Its top runs from the floor at the foot to the landing at the head, a quarter step up.
    cy = STAIR_FOOT - run / 2 - math.sin(pitch) * thick / 2
    cz = drop / 2 + RISE_H / 4 - math.cos(pitch) * thick / 2
    common.col(coll, root, "col-stair", ((sx0 + sx1) / 2, cy, cz), (sx1 - sx0, length, thick), pitch=-pitch)


def colliders(coll, root):
    top = SPRING + RISE + 0.4
    span = common.col_span
    span(coll, root, "col-floor-s", (0.0, Y0, -0.3), (W, CHUTE[1][0], 0.0))
    span(coll, root, "col-floor-n", (0.0, CHUTE[1][1], -0.3), (W, Y1, 0.0))
    span(coll, root, "col-floor-w", (0.0, CHUTE[1][0], -0.3), (CHUTE[0][0], CHUTE[1][1], 0.0))
    span(coll, root, "col-floor-e", (CHUTE[0][1], CHUTE[1][0], -0.3), (W, CHUTE[1][1], 0.0))
    dw, dh = ENTRANCE[0] / 2, ENTRANCE[1]
    span(coll, root, "col-wall-w-0", (-WALL_T, Y0 - WALL_T, -0.3), (0.0, -dw, top))
    span(coll, root, "col-wall-w-1", (-WALL_T, dw, -0.3), (0.0, Y1 + WALL_T, top))
    span(coll, root, "col-wall-w-2", (-WALL_T, -dw, dh), (0.0, dw, top))
    (by0, by1), (bz0, bz1), depth = BRICKED
    span(coll, root, "col-wall-e-0", (W, Y0 - WALL_T, -0.3), (W + WALL_T, by0, top))
    span(coll, root, "col-wall-e-1", (W, by1, -0.3), (W + WALL_T, Y1 + WALL_T, top))
    span(coll, root, "col-wall-e-2", (W, by0, bz1), (W + WALL_T, by1, top))
    span(coll, root, "col-wall-e-3", (W, by0, -0.3), (W + WALL_T, by1, bz0))
    span(coll, root, "col-bricked", (W + depth, by0, bz0), (W + depth + 0.3, by1, bz1))
    ex, ew, eh = END_DOORS
    for name, y0, y1 in (("s", Y0 - WALL_T, Y0), ("n", Y1, Y1 + WALL_T)):
        span(coll, root, f"col-wall-{name}-0", (-WALL_T, y0, -0.3), (ex - ew / 2, y1, top))
        span(coll, root, f"col-wall-{name}-1", (ex + ew / 2, y0, -0.3), (W + WALL_T, y1, top))
        span(coll, root, f"col-wall-{name}-2", (ex - ew / 2, y0, eh), (ex + ew / 2, y1, top))
    span(coll, root, "col-vault", (-WALL_T, Y0, SPRING + RISE), (W + WALL_T, Y1, top))


def lamps(mb, coll, root):
    """Cage lamps hung over the tables (bake lamps: the game's light is the lightmap)."""
    import bpy

    for k, (x, y) in enumerate(LAMPS):
        mb.box((x - 0.2, y - 0.2, LAMP_Z - 0.25), (x + 0.2, y + 0.2, LAMP_Z + 0.25), "mat-charnel-lamp")
        mb.box((x - 0.02, y - 0.02, LAMP_Z + 0.25), (x + 0.02, y + 0.02, vault_z(x) + 0.1), "mat-charnel-lamp")
        data = bpy.data.lights.new(f"bake-cage-{k}", "AREA")
        data.shape = "SQUARE"
        data.size = 0.4
        data.size_y = 0.4
        data.energy = 260.0
        data.color = (1.0, 0.86, 0.62)
        data.spread = math.radians(170)
        obj = bpy.data.objects.new(f"bake-cage-{k}", data)
        obj.location = (x, y, LAMP_Z - 0.3)
        coll.objects.link(obj)
        obj.parent = root


def markers(coll, root):
    def m(name, loc, toward=None, **props):
        return common.marker(coll, root, name, loc, toward, **props)

    # Somewhere to start (the admin teleport); the way out on the church stair's landing, at the
    # bricked-up arch.
    for k, y in enumerate((-1.5, 1.5, -3.0, 3.0)):
        m(f"spawn-{k}", (2.5, y, 0.0), toward=(1, 0))
    m("extract-0", (W - 2.0, sum(BRICKED[0]) / 2, LANDING_Z))
    # Where the hall from the Parish Walk joins: the entrance's far side.
    m("socket-door-0", (-WALL_T - 0.05, 0.0, 0.0))
    m("socket-door-2", (END_DOORS[0], Y1 + WALL_T + 0.05, 0.0))
    m("socket-door-3", (END_DOORS[0], Y0 - WALL_T - 0.05, 0.0))
    # Its lootables (what they hold is the game's): bones swept into a corner below the chute, a
    # crate in the north-west corner, a workman's locker on the west wall.
    m("lootable-bonePile-0", (2.0, Y0 + 0.6, 0.0), toward=(0, 1))
    m("lootable-crate-0", (1.5, Y1 - 0.45, 0.0), toward=(0, -1))
    m("lootable-locker-0", (0.3, 8.0, 0.0), toward=(1, 0))


def build():
    common.empty_scene()
    coll, root = common.room_collection(NAME)
    mb = kit.MeshBuilder(NAME + "-mesh")
    floor(mb)
    walls(mb)
    tables(mb, coll, root)
    chute(mb, coll, root)
    church_stair(mb, coll, root)
    lamps(mb, coll, root)
    common.lightmap_uv(mb.finish(coll, root))
    colliders(coll, root)
    markers(coll, root)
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
