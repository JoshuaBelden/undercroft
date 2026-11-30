"""The Vestry (docs/handoff-pivot.md, depth 1): where the priests made ready for the processions.

Grey box, for scale: flat colours named by use. Builds art/blender/rooms/vestry.blend (refusing to
replace one that exists: from then on the .blend is the source), bakes its light and exports
art/export/rooms/vestry.glb. Headless:

    blender -b --factory-startup -P scripts/blender/map/vestry.py            # build, bake, save, export
    blender -b --factory-startup -P scripts/blender/map/vestry.py -- --force # rebuild over hand edits
    blender -b art/blender/rooms/vestry.blend -P scripts/blender/map/vestry.py -- --bake
    blender -b art/blender/rooms/vestry.blend -P scripts/blender/map/vestry.py -- --export

Layout, Blender axes (+Y north, Z up, metres). The origin is the floor in the middle of the
entrance, on the inside face of the north wall (the Parish Walk is north); the room is 16 m east
to west and runs 24 m south, under a beamed timber ceiling:

    north wall: the entrance
    west wall: a run of tall vestry cabinets, a doorway through them (the processional way, from
               the Priests' Crypt)
    east wall: a wooden gallery overhead, robes on hooks under it; its stair up the south wall; a
               doorway under it (the Bearers' passage, from the Charnel House)
    south wall: a doorway on to Lamplighters' Cross
    the middle: the font of holy water; further south, the long vesting table

Dark wood panelling to head height, stone above. Lit by candles: sconces, a rack by the font, a
candelabrum on the table. The reliable place for rite supplies (lootables, later).
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import kit  # noqa: E402

NAME = "vestry"

common.add_materials(
    {
        "mat-vestry-panel": {"set": "Wood028", "tile": 1.0},  # dark wood panelling
        "mat-vestry-stone": {"set": "Tiles139", "tile": 2.0},
        "mat-vestry-floor": {"set": "PavingStones127", "tile": 2.0},  # stone flags
        "mat-vestry-ceiling": {"set": "Planks025B", "tile": 1.0},  # boards
        "mat-vestry-beam": {"set": "Wood028", "tile": 1.0},
        "mat-vestry-wood": {"set": "Planks025A", "tile": 1.0},  # the gallery, its stair
        "mat-vestry-cabinet": {"set": "Wood028", "tile": 1.0},
        "mat-vestry-robe": {"color": (0.12, 0.1, 0.12), "roughness": 1.0},  # black vestments
        "mat-vestry-font": {"set": "Marble023", "tile": 1.0},  # stone
        "mat-vestry-water": {"color": (0.05, 0.06, 0.07), "roughness": 0.05},
        "mat-vestry-candle": {"color": (0.9, 0.85, 0.7), "roughness": 0.6},
    }
)

HALF = 8.0  # 16 m wall to wall (x)
Y1 = -24.0  # the south wall
CEILING = 7.5
PANEL = 2.6  # the panelling's height
WALL_T = 0.6

ENTRANCE = (3.0, 4.0)  # the Parish Walk's far doorway, through the hall
# A doorway in the south wall, on to Lamplighters' Cross (layout.py: its x, width, height); and in
# the west and east walls (their y), the processional way's and the Bearers' passage's.
SOUTH_DOOR = (-5.0, 2.4, 3.0)
WEST_DOOR = (-12.0, 2.4, 3.0)
EAST_DOOR = (-10.9, 2.4, 3.0)

# The gallery along the east wall, and its stair up the south wall to its south end.
GALLERY_X = (HALF - 3.0, HALF)
GALLERY_Y = (-4.0, Y1)
GALLERY_Z = 3.6
GALLERY_T = 0.3
RAIL_H = 1.0
STAIR_Y = (Y1, Y1 + 2.0)
RISERS, RISE_H, TREAD = 20, 0.18, 0.3
STAIR_X0 = GALLERY_X[0] - RISERS * TREAD  # its foot (it rises east)
POSTS_Y = (-4.3, -8.7, -13.1, -17.5, -21.7)

# The cabinets down the west wall: a run of tall presses.
CABINET = (0.7, 1.2, 2.4)  # deep, wide, tall
CABINETS_Y = (-3.0, -21.0)

FONT = (0.0, -9.0)  # its middle
FONT_R = 0.8
TABLE = ((-2.5, 2.5), (-17.6, -16.4), 0.9)  # x, y, height

# Candles: sconces on the walls (x, y, z), the rack by the font, the candelabrum on the table.
CANDLES = [
    (-HALF + 0.25, -2.0, 3.0), (-HALF + 0.25, -16.0, 3.0), (-HALF + 0.25, -22.0, 3.0),
    (HALF - 0.25, -6.0, 2.4), (HALF - 0.25, -15.0, 2.4),
    (-5.0, -0.25, 3.0), (5.0, -0.25, 3.0),
    (1.3, -9.0, 1.2),  # the rack by the font
    (0.0, -17.0, TABLE[2] + 0.5),  # the candelabrum
]


def walls(mb):
    """Panelling to PANEL, stone above, the entrance through the north wall."""
    P, S = "mat-vestry-panel", "mat-vestry-stone"
    dw, dh = ENTRANCE[0] / 2, ENTRANCE[1]
    hole_low = [(HALF - dw, HALF + dw, 0.0, PANEL)]
    hole_high = [(HALF - dw, HALF + dw, 0.0, dh - PANEL)]
    common.wall_with_hole(mb, (-HALF, 0.0), (HALF, 0.0), 0.0, PANEL, P, (0, -1, 0), hole_low)
    common.wall_with_hole(mb, (-HALF, 0.0), (HALF, 0.0), PANEL, CEILING, S, (0, -1, 0), hole_high)
    sx, sw, sh = SOUTH_DOOR

    def hole(s0, s1, h):
        return [(s0, s1, 0.0, PANEL)], [(s0, s1, 0.0, h - PANEL)]

    # Each wall from its first end: the south from the west, the sides from the north (s = -y).
    walls_ = [
        ((-HALF, Y1), (HALF, Y1), (0, 1, 0), hole(sx - sw / 2 + HALF, sx + sw / 2 + HALF, sh)),
        ((-HALF, 0.0), (-HALF, Y1), (1, 0, 0), hole(-WEST_DOOR[0] - WEST_DOOR[1] / 2, -WEST_DOOR[0] + WEST_DOOR[1] / 2, WEST_DOOR[2])),
        ((HALF, 0.0), (HALF, Y1), (-1, 0, 0), hole(-EAST_DOOR[0] - EAST_DOOR[1] / 2, -EAST_DOOR[0] + EAST_DOOR[1] / 2, EAST_DOOR[2])),
    ]
    for a, b, inside, (low, high) in walls_:
        common.wall_with_hole(mb, a, b, 0.0, PANEL, P, inside, low)
        common.wall_with_hole(mb, a, b, PANEL, CEILING, S, inside, high)
    common.inward_box(mb, (sx - sw / 2, Y1 - WALL_T, 0.0), (sx + sw / 2, Y1, sh), P, skip={"-y", "+y"})
    for x0, x1, (y, w, h) in ((-HALF - WALL_T, -HALF, WEST_DOOR), (HALF, HALF + WALL_T, EAST_DOOR)):
        common.inward_box(mb, (x0, y - w / 2, 0.0), (x1, y + w / 2, h), P, skip={"-x", "+x"})
    mb.face([(-HALF, Y1, 0), (HALF, Y1, 0), (HALF, 0, 0), (-HALF, 0, 0)], "mat-vestry-floor", facing=(0, 0, 1))
    mb.face([(-HALF, Y1, CEILING), (HALF, Y1, CEILING), (HALF, 0, CEILING), (-HALF, 0, CEILING)], "mat-vestry-ceiling", facing=(0, 0, -1))
    # The beams across, every 3 m.
    y = -1.5
    while y > Y1:
        mb.box((-HALF, y - 0.15, CEILING - 0.45), (HALF, y + 0.15, CEILING), "mat-vestry-beam", skip={"+z", "-x", "+x"})
        y -= 3.0
    common.inward_box(mb, (-dw, 0.0, 0.0), (dw, WALL_T, dh), P, skip={"-y", "+y"})


def gallery(mb, coll, root):
    """The gallery: a floor of boards on posts, a rail along its open edges; the stair up to it."""
    Wd = "mat-vestry-wood"
    (gx0, gx1), (gy0, gy1), z = GALLERY_X, GALLERY_Y, GALLERY_Z
    mb.box((gx0, gy1, z - GALLERY_T), (gx1, gy0, z), Wd, skip={"+x", "-y"})
    common.col_span(coll, root, "col-gallery", (gx0, gy1, z - GALLERY_T), (gx1, gy0, z))
    for k, y in enumerate(POSTS_Y):
        mb.box((gx0 + 0.05, y - 0.12, 0.0), (gx0 + 0.29, y + 0.12, z - GALLERY_T), Wd, skip={"-z", "+z"})
        common.col_span(coll, root, f"col-post-{k}", (gx0 + 0.05, y - 0.12, 0.0), (gx0 + 0.29, y + 0.12, z - GALLERY_T))
    # The rail: along the open west edge (but where the stair arrives) and across the north end.
    sy1 = STAIR_Y[1]
    for name, lo, hi in (("w", (gx0, sy1, z), (gx0 + 0.08, gy0, z + RAIL_H)), ("n", (gx0, gy0 - 0.08, z), (gx1, gy0, z + RAIL_H))):
        mb.box((lo[0], lo[1], hi[2] - 0.08), hi, Wd)
        common.col_span(coll, root, f"col-rail-{name}", lo, hi)
    for y in (gy0 - 0.04, sy1 + 0.04, *[gy0 - 0.04 - 1.0 * k for k in range(1, int(gy0 - sy1))]):
        mb.box((gx0, y - 0.03, z), (gx0 + 0.06, y + 0.03, z + RAIL_H), Wd)
    # The stair, rising east along the south wall, solid underneath.
    sy0 = STAIR_Y[0]
    for k in range(RISERS):
        x = STAIR_X0 + k * TREAD
        z_lo, z_hi = k * RISE_H, (k + 1) * RISE_H
        mb.face([(x, sy0, z_lo), (x, sy1, z_lo), (x, sy1, z_hi), (x, sy0, z_hi)], Wd, facing=(-1, 0, 0))
        mb.face([(x, sy0, z_hi), (x, sy1, z_hi), (x + TREAD, sy1, z_hi), (x + TREAD, sy0, z_hi)], Wd, facing=(0, 0, 1))
    # Its open side, solid to the floor: a strip under each tread (one stepped polygon would be
    # concave, and doesn't triangulate cleanly).
    for k in range(RISERS):
        x, h = STAIR_X0 + k * TREAD, (k + 1) * RISE_H
        mb.face([(x, sy1, 0.0), (x + TREAD, sy1, 0.0), (x + TREAD, sy1, h), (x, sy1, h)], Wd, facing=(0, 1, 0))
    run, drop = RISERS * TREAD, GALLERY_Z
    length = math.hypot(run, drop)
    pitch = math.atan2(drop, run)
    thick = 2.0
    # Its top from the floor at the foot to the gallery at the head, a quarter step up; local +Y
    # turned to run up the slope (east).
    cx = STAIR_X0 + run / 2 + math.sin(pitch) * thick / 2
    cz = drop / 2 + RISE_H / 4 - math.cos(pitch) * thick / 2
    obj = common.col(coll, root, "col-stair", (cx, (sy0 + sy1) / 2, cz), (sy1 - sy0, length, thick), yaw=-math.pi / 2)
    obj.rotation_euler = (pitch, 0, -math.pi / 2)


def furniture(mb, coll, root):
    deep, wide, tall = CABINET
    x0 = -HALF
    # Two runs, either side of the west doorway.
    wy, ww, _ = WEST_DOOR
    for k, (y0, y1) in enumerate(((CABINETS_Y[0], wy + ww / 2 + 0.4), (wy - ww / 2 - 0.4, CABINETS_Y[1]))):
        y = y0
        while y - wide >= y1 - 1e-6:
            mb.box((x0, y - wide + 0.02, 0.0), (x0 + deep, y - 0.02, tall), "mat-vestry-cabinet", skip={"-x", "-z"})
            y -= wide
        common.col_span(coll, root, f"col-cabinets-{k}", (x0, y, 0.0), (x0 + deep, y0, tall))
    # Robes on hooks under the gallery (clear of the east doorway): hanging cloth, no collision.
    ey, ew, _ = EAST_DOOR
    for k in range(14):
        ry = GALLERY_Y[0] - 1.0 - k * 1.2
        if ry < STAIR_Y[1] + 0.5:
            break
        if abs(ry - ey) < ew / 2 + 0.4:
            continue
        mb.box((HALF - 0.35, ry - 0.3, 0.5), (HALF - 0.15, ry + 0.3, 2.1), "mat-vestry-robe")
    # The font: a basin on a pedestal, its water dark.
    fx, fy = FONT
    mb.box((fx - 0.3, fy - 0.3, 0.0), (fx + 0.3, fy + 0.3, 0.8), "mat-vestry-font", skip={"-z"})
    ring = [(fx + FONT_R * math.cos(math.pi * k / 4 + math.pi / 8), fy + FONT_R * math.sin(math.pi * k / 4 + math.pi / 8)) for k in range(8)]
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        mb.face([(ax, ay, 0.8), (bx, by, 0.8), (bx, by, 1.15), (ax, ay, 1.15)], "mat-vestry-font", facing=(ax + bx - 2 * fx, ay + by - 2 * fy, 0))
    mb.face([(x, y, 0.8) for x, y in ring], "mat-vestry-font", facing=(0, 0, -1))
    mb.face([(x, y, 1.05) for x, y in ring], "mat-vestry-water", facing=(0, 0, 1))
    common.col_span(coll, root, "col-font", (fx - FONT_R, fy - FONT_R, 0.0), (fx + FONT_R, fy + FONT_R, 1.15))
    # The vesting table, and the candle rack by the font.
    (tx0, tx1), (ty0, ty1), th = TABLE
    mb.box((tx0, ty0, th - 0.1), (tx1, ty1, th), "mat-vestry-wood")
    mb.box((tx0 + 0.3, ty0 + 0.2, 0.0), (tx1 - 0.3, ty1 - 0.2, th - 0.1), "mat-vestry-wood", skip={"-z"})
    common.col_span(coll, root, "col-table", (tx0, ty0, 0.0), (tx1, ty1, th))
    mb.box((1.1, -9.6, 0.0), (1.5, -8.4, 1.1), "mat-vestry-wood", skip={"-z"})
    common.col_span(coll, root, "col-rack", (1.1, -9.6, 0.0), (1.5, -8.4, 1.1))


def colliders(coll, root):
    top = CEILING + 0.4
    span = common.col_span
    span(coll, root, "col-floor", (-HALF, Y1, -0.3), (HALF, 0.0, 0.0))
    span(coll, root, "col-ceiling", (-HALF, Y1, CEILING), (HALF, 0.0, top))
    dw, dh = ENTRANCE[0] / 2, ENTRANCE[1]
    span(coll, root, "col-wall-n-0", (-HALF - WALL_T, 0.0, -0.3), (-dw, WALL_T, top))
    span(coll, root, "col-wall-n-1", (dw, 0.0, -0.3), (HALF + WALL_T, WALL_T, top))
    span(coll, root, "col-wall-n-2", (-dw, 0.0, dh), (dw, WALL_T, top))
    sx, sw, sh = SOUTH_DOOR
    span(coll, root, "col-wall-s-0", (-HALF - WALL_T, Y1 - WALL_T, -0.3), (sx - sw / 2, Y1, top))
    span(coll, root, "col-wall-s-1", (sx + sw / 2, Y1 - WALL_T, -0.3), (HALF + WALL_T, Y1, top))
    span(coll, root, "col-wall-s-2", (sx - sw / 2, Y1 - WALL_T, sh), (sx + sw / 2, Y1, top))
    for name, x0, x1, (y, w, h) in (("w", -HALF - WALL_T, -HALF, WEST_DOOR), ("e", HALF, HALF + WALL_T, EAST_DOOR)):
        span(coll, root, f"col-wall-{name}-0", (x0, Y1, -0.3), (x1, y - w / 2, top))
        span(coll, root, f"col-wall-{name}-1", (x0, y + w / 2, -0.3), (x1, 0.0, top))
        span(coll, root, f"col-wall-{name}-2", (x0, y - w / 2, h), (x1, y + w / 2, top))


def candles(mb, coll, root):
    """Candles (bake lamps, warm: the game's light is the lightmap)."""
    import bpy

    for k, (x, y, z) in enumerate(CANDLES):
        mb.box((x - 0.05, y - 0.05, z - 0.25), (x + 0.05, y + 0.05, z), "mat-vestry-candle")
        data = bpy.data.lights.new(f"bake-candle-{k}", "AREA")
        data.shape = "SQUARE"
        data.size = 0.15
        data.size_y = 0.15
        data.energy = 30.0
        data.color = (1.0, 0.72, 0.4)
        data.spread = math.radians(180)
        obj = bpy.data.objects.new(f"bake-candle-{k}", data)
        obj.location = (x, y, z + 0.15)
        coll.objects.link(obj)
        obj.parent = root


def markers(coll, root):
    def m(name, loc, toward=None, **props):
        return common.marker(coll, root, name, loc, toward, **props)

    # Somewhere to start (the admin teleport).
    for k, x in enumerate((-1.5, 1.5, -3.0, 3.0)):
        m(f"spawn-{k}", (x, -2.5, 0.0), toward=(0, -1))
    # Where the hall from the Parish Walk joins: the entrance's far side; and the other doorways'.
    m("socket-door-0", (0.0, WALL_T + 0.05, 0.0))
    m("socket-door-2", (SOUTH_DOOR[0], Y1 - WALL_T - 0.05, 0.0))
    m("socket-door-3", (HALF + WALL_T + 0.05, EAST_DOOR[0], 0.0))
    m("socket-door-4", (-HALF - WALL_T - 0.05, WEST_DOOR[0], 0.0))
    # Its lootables, along the east wall under the gallery: two vestry cabinets, an offering box.
    m("lootable-vestryCabinet-0", (HALF - 0.3, -6.0, 0.0), toward=(-1, 0))
    m("lootable-vestryCabinet-1", (HALF - 0.3, -15.0, 0.0), toward=(-1, 0))
    m("lootable-offeringBox-0", (HALF - 0.2, -19.0, 0.0), toward=(-1, 0))


def build():
    common.empty_scene()
    coll, root = common.room_collection(NAME)
    mb = kit.MeshBuilder(NAME + "-mesh")
    walls(mb)
    gallery(mb, coll, root)
    furniture(mb, coll, root)
    candles(mb, coll, root)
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
