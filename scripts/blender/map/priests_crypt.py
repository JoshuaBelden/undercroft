"""The Priests' Crypt (docs/handoff-pivot.md, depth 1): where the parish buried its priests.

Grey box, for scale: flat colours named by use. Builds art/blender/rooms/priests-crypt.blend
(refusing to replace one that exists: from then on the .blend is the source), bakes its light and
exports art/export/rooms/priests-crypt.glb. Headless:

    blender -b --factory-startup -P scripts/blender/map/priests_crypt.py            # build, bake, save, export
    blender -b --factory-startup -P scripts/blender/map/priests_crypt.py -- --force # rebuild over hand edits
    blender -b art/blender/rooms/priests-crypt.blend -P scripts/blender/map/priests_crypt.py -- --bake
    blender -b art/blender/rooms/priests-crypt.blend -P scripts/blender/map/priests_crypt.py -- --export

Layout, Blender axes (+Y north, Z up, metres). The origin is the floor in the middle of the
entrance, on the inside face of the east wall (the Parish Walk is east); the crypt runs 32 m west
from it, 18 m wide, under a vault running east-west:

    east wall: the entrance
    south wall: two doorways through it, by the entrance the processional way south to the Vestry
                (layout.py), at the west end the crack behind the crypt to the Survey Station
    a nave between two rows of pillars, aisles either side; burial niches in rows down both walls
    the west end: a raised dais up three steps, and on it the marble altar tomb, Father Lenoir's,
                  broken open and robbed: its lid shoved aside, the grave under it dug out

Dim: votive candles at the altar and here and there in the niches; the rest is the headlamp's.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
from common import kit  # noqa: E402

NAME = "priests-crypt"

common.add_materials(
    {
        "mat-crypt-wall": {"set": "Tiles139", "tile": 2.0},  # carved limestone
        "mat-crypt-vault": {"set": "Road015C", "tile": 2.5},
        "mat-crypt-floor": {"set": "Tiles093", "tile": 2.0},
        "mat-crypt-pillar": {"set": "Tiles139", "tile": 1.5},
        "mat-crypt-niche": {"color": (0.3, 0.28, 0.25), "roughness": 0.95},  # the dark inside a niche
        "mat-crypt-dais": {"set": "Tiles139", "tile": 1.5},
        "mat-crypt-marble": {"set": "Marble023", "tile": 1.5},  # the altar tomb
        "mat-crypt-grave": {"set": "Ground051", "tile": 2.0},  # dug earth
        "mat-crypt-candle": {"color": (0.9, 0.85, 0.7), "roughness": 0.6},
    }
)

L = 32.0  # east to west, inside
HALF = 9.0  # 18 m wall to wall
X0 = -L  # the west wall
SPRING = 7.0
RISE = 3.0  # 10 m to the crown
WALL_T = 0.6
ARC = 18

ENTRANCE = (2.4, 3.0)
# The doorways through the south wall (behind its niches: NICHE's depth and the wall), clear of the
# niches: x, width, height. door-1, the processional way; door-2, the crack (a squeeze).
SOUTH_DOORS = {"door-1": (-1.8, 2.4, 3.0), "door-2": (-28.0, 1.2, 2.0)}

# Two rows of square pillars down the crypt, splitting the nave from the aisles.
PILLAR = 1.0
PILLAR_Y = 4.5
PILLAR_X = (-5.0, -10.0, -15.0, -20.0)

# Burial niches down both walls: three rows, each a slot this long and tall, so deep.
NICHE_X = [-3.5 - 3.0 * k for k in range(7)]  # each niche's east end
NICHE = (2.2, 0.7, 0.8)  # long, tall, deep
NICHE_Z = (0.4, 1.4, 2.4)

# The west end: a dais up three steps, the altar tomb on it.
DAIS_X = X0 + 7.0  # its front edge
DAIS_Y = 7.0  # half its width
STEP_H, STEP_D, STEPS = 0.2, 0.45, 3
DAIS_Z = STEP_H * STEPS
TOMB = ((X0 + 2.5, X0 + 4.5), (-1.4, 1.4), 1.2)  # x, y, height
# In front of it, dug out: x, y, depth (shallow enough to mantle out of: MOVEMENT.mantle.maxHeight).
GRAVE = ((X0 + 4.9, X0 + 6.5), (-1.0, 1.0), 1.1)

# At the altar, on the dais; and two left in niches (on a niche's floor, inside it).
CANDLES = [(X0 + 4.7, -1.8), (X0 + 4.7, 1.8), (X0 + 2.0, -2.0), (X0 + 2.0, 2.0), (-13.6, HALF + 0.4), (-19.6, -HALF - 0.4)]


def vault_z(y):
    return SPRING + RISE * math.sqrt(max(0.0, 1 - (y / HALF) ** 2))


def arc():
    return [(HALF * math.cos(math.pi * k / ARC), vault_z(HALF * math.cos(math.pi * k / ARC))) for k in range(ARC + 1)]


def niche_holes():
    """The niches in a side wall, as wall_with_hole's holes measured along it from its east end."""
    return [(-x, -x + NICHE[0], z, z + NICHE[1]) for x in NICHE_X for z in NICHE_Z]


def shell(mb):
    Wm, V = "mat-crypt-wall", "mat-crypt-vault"
    dw, dh = ENTRANCE[0] / 2, ENTRANCE[1]
    # The floor, but under the dais and round the grave (built with them).
    mb.face([(DAIS_X, -HALF, 0), (0, -HALF, 0), (0, HALF, 0), (DAIS_X, HALF, 0)], "mat-crypt-floor", facing=(0, 0, 1))
    for y0, y1 in ((-HALF, -DAIS_Y), (DAIS_Y, HALF)):
        mb.face([(X0, y0, 0), (DAIS_X, y0, 0), (DAIS_X, y1, 0), (X0, y1, 0)], "mat-crypt-floor", facing=(0, 0, 1))
    # East wall, round the entrance; west wall plain.
    common.wall_with_hole(mb, (0, -HALF), (0, HALF), 0.0, SPRING, Wm, (-1, 0, 0), [(HALF - dw, HALF + dw, 0.0, dh)])
    mb.face([(X0, -HALF, 0), (X0, HALF, 0), (X0, HALF, SPRING), (X0, -HALF, SPRING)], Wm, facing=(1, 0, 0))
    for x, inside in ((0.0, (-1, 0, 0)), (X0, (1, 0, 0))):
        mb.face([(x, y, z) for y, z in arc()], V, facing=inside)
    # Side walls, with the niches let into them (and the south wall's doorways, measured west).
    holes = niche_holes()
    doors = [(-x - w / 2, -x + w / 2, 0.0, h) for x, w, h in SOUTH_DOORS.values()]
    for y, inside, out in ((HALF, (0, -1, 0), 1), (-HALF, (0, 1, 0), -1)):
        common.wall_with_hole(mb, (0, y), (X0, y), 0.0, SPRING, Wm, inside, holes + (doors if out < 0 else []))
        for x in NICHE_X:
            for z in NICHE_Z:
                lo = (x - NICHE[0], min(y, y + out * NICHE[2]), z)
                hi = (x, max(y, y + out * NICHE[2]), z + NICHE[1])
                common.inward_box(mb, lo, hi, "mat-crypt-niche", skip={"+y" if out < 0 else "-y"})
    pts = arc()
    for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
        mb.face([(0, y0, z0), (0, y1, z1), (X0, y1, z1), (X0, y0, z0)], V, facing=(0, -(y0 + y1) / 2, SPRING - (z0 + z1) / 2 - 1))
    # The entrance's reveal, through the east wall, open at its far side where the hall joins; and
    # the south doorways', through the wall behind the niches.
    common.inward_box(mb, (0.0, -dw, 0.0), (WALL_T, dw, dh), Wm, skip={"-x", "+x"})
    for x, w, h in SOUTH_DOORS.values():
        common.inward_box(mb, (x - w / 2, SOUTH_FAR, 0.0), (x + w / 2, -HALF, h), Wm, skip={"-y", "+y"})


def pillars(mb, coll, root):
    h = PILLAR / 2
    k = 0
    for x in PILLAR_X:
        for y in (-PILLAR_Y, PILLAR_Y):
            top = vault_z(abs(y) + h) + 0.1
            mb.box((x - h, y - h, 0.0), (x + h, y + h, top), "mat-crypt-pillar", skip={"-z"})
            common.col_span(coll, root, f"col-pillar-{k}", (x - h, y - h, 0.0), (x + h, y + h, top))
            k += 1


def dais(mb, coll, root):
    """Three steps up across the west end, the dais, the altar tomb broken open, the grave dug."""
    D = "mat-crypt-dais"
    (gx0, gx1), (gy0, gy1), gdepth = GRAVE
    for k in range(STEPS):
        x = DAIS_X + (STEPS - k) * STEP_D  # each step's front edge
        z = (k + 1) * STEP_H
        back = DAIS_X if k == STEPS - 1 else x - STEP_D
        mb.face([(back, -DAIS_Y, z), (x, -DAIS_Y, z), (x, DAIS_Y, z), (back, DAIS_Y, z)], D, facing=(0, 0, 1))
        mb.face([(x, -DAIS_Y, z - STEP_H), (x, DAIS_Y, z - STEP_H), (x, DAIS_Y, z), (x, -DAIS_Y, z)], D, facing=(1, 0, 0))
        for y, side in ((-DAIS_Y, -1), (DAIS_Y, 1)):
            mb.face([(X0, y, z - STEP_H), (x, y, z - STEP_H), (x, y, z), (X0, y, z)], D, facing=(0, side, 0))
        if k < STEPS - 1:
            common.col_span(coll, root, f"col-step-{k}", (x - STEP_D, -DAIS_Y, 0.0), (x, DAIS_Y, z))
    # The dais's top, round the grave's hole.
    z = DAIS_Z
    for (x0, y0), (x1, y1) in (((X0, -DAIS_Y), (gx0, DAIS_Y)), ((gx1, -DAIS_Y), (DAIS_X, DAIS_Y)), ((gx0, -DAIS_Y), (gx1, gy0)), ((gx0, gy1), (gx1, DAIS_Y))):
        mb.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], D, facing=(0, 0, 1))
    # The grave: dug out, its earth at the bottom; a fall in, and a climb out.
    common.inward_box(mb, (gx0, gy0, z - gdepth), (gx1, gy1, z), "mat-crypt-grave", skip={"+z"})
    common.col_span(coll, root, "col-grave-floor", (gx0, gy0, z - gdepth - 0.3), (gx1, gy1, z - gdepth))
    for name, lo, hi in (
        ("w", (gx0 - 0.3, gy0, z - gdepth), (gx0, gy1, z)),
        ("e", (gx1, gy0, z - gdepth), (gx1 + 0.3, gy1, z)),
        ("s", (gx0, gy0 - 0.3, z - gdepth), (gx1, gy0, z)),
        ("n", (gx0, gy1, z - gdepth), (gx1, gy1 + 0.3, z)),
    ):
        common.col_span(coll, root, f"col-grave-{name}", lo, hi)
    # The dais (with its top step) as four blocks round the grave, solid to the floor.
    front = DAIS_X + STEP_D
    for k, (lo, hi) in enumerate((
        ((X0, -DAIS_Y), (gx0, DAIS_Y)),
        ((gx1, -DAIS_Y), (front, DAIS_Y)),
        ((gx0, -DAIS_Y), (gx1, gy0)),
        ((gx0, gy1), (gx1, DAIS_Y)),
    )):
        common.col_span(coll, root, f"col-dais-{k}", (*lo, 0.0), (*hi, z))
    (tx0, tx1), (ty0, ty1), th = TOMB
    mb.box((tx0, ty0, z), (tx1, ty1, z + th - 0.15), "mat-crypt-marble", skip={"-z"})
    # Its lid, shoved half off and askew.
    lx, ly = tx0 + 0.6, ty0 + 0.9
    mb.box((lx, ly, z + th - 0.15), (lx + (tx1 - tx0), ly + (ty1 - ty0), z + th), "mat-crypt-marble")
    common.col_span(coll, root, "col-tomb", (tx0, ty0, z), (tx1, ty1, z + th - 0.15))
    common.col_span(coll, root, "col-tomb-lid", (lx, ly, z + th - 0.15), (lx + (tx1 - tx0), ly + (ty1 - ty0), z + th))


SOUTH_FAR = -HALF - NICHE[2] - WALL_T  # the far side of the south wall, where its doorways come out


def colliders(coll, root):
    top = APEX = SPRING + RISE + 0.4

    def span(coll, root, name, lo, hi):
        """A collider; along the south wall, cut round its doorways."""
        pieces = [(lo, hi)]
        if name.startswith(("col-wall-s", "col-face-s")):
            for x, w, h in SOUTH_DOORS.values():
                x0, x1, cut = x - w / 2, x + w / 2, []
                for a, b in pieces:
                    if b[0] <= x0 or a[0] >= x1 or a[2] >= h:
                        cut.append((a, b))
                        continue
                    if a[0] < x0:
                        cut.append((a, (x0, b[1], b[2])))
                    if b[0] > x1:
                        cut.append(((x1, a[1], a[2]), b))
                    if b[2] > h:
                        cut.append(((max(a[0], x0), a[1], h), (min(b[0], x1), b[1], b[2])))
                    # Under the doorway's floor the wall stays: the floor through the doorway.
                    if a[2] < 0.0:
                        cut.append(((max(a[0], x0), a[1], a[2]), (min(b[0], x1), b[1], min(b[2], 0.0))))
                pieces = cut
        for k, (a, b) in enumerate(pieces):
            common.col_span(coll, root, name if len(pieces) == 1 else f"{name}-{k}", a, b)

    span(coll, root, "col-floor", (DAIS_X, -HALF, -0.3), (0.0, HALF, 0.0))
    span(coll, root, "col-floor-s", (X0, -HALF, -0.3), (DAIS_X, -DAIS_Y, 0.0))
    span(coll, root, "col-floor-n", (X0, DAIS_Y, -0.3), (DAIS_X, HALF, 0.0))
    dw, dh = ENTRANCE[0] / 2, ENTRANCE[1]
    span(coll, root, "col-wall-e-0", (0.0, -HALF - WALL_T, -0.3), (WALL_T, -dw, top))
    span(coll, root, "col-wall-e-1", (0.0, dw, -0.3), (WALL_T, HALF + WALL_T, top))
    span(coll, root, "col-wall-e-2", (0.0, -dw, dh), (WALL_T, dw, top))
    span(coll, root, "col-wall-w", (X0 - WALL_T, -HALF - WALL_T, -0.3), (X0, HALF + WALL_T, top))
    # The side walls: behind the niches (which can be reached into: their floors are ledges).
    for name, y0, y1 in (("n", HALF + NICHE[2], HALF + NICHE[2] + WALL_T), ("s", -HALF - NICHE[2] - WALL_T, -HALF - NICHE[2])):
        span(coll, root, f"col-wall-{name}", (X0, y0, -0.3), (0.0, y1, top))
    # Between and round the niches, the wall's face.
    for name, y0, y1 in (("n", HALF, HALF + NICHE[2]), ("s", -HALF - NICHE[2], -HALF)):
        span(coll, root, f"col-face-{name}-low", (X0, y0, -0.3), (0.0, y1, NICHE_Z[0]))
        span(coll, root, f"col-face-{name}-high", (X0, y0, NICHE_Z[-1] + NICHE[1]), (0.0, y1, top))
        for k in range(len(NICHE_Z) - 1):
            span(coll, root, f"col-face-{name}-{k}", (X0, y0, NICHE_Z[k] + NICHE[1]), (0.0, y1, NICHE_Z[k + 1]))
        cuts = sorted([0.0, X0] + [x for nx in NICHE_X for x in (nx, nx - NICHE[0])], reverse=True)
        for k, (a, b) in enumerate(zip(cuts[0::2], cuts[1::2])):
            span(coll, root, f"col-face-{name}-x{k}", (b, y0, NICHE_Z[0]), (a, y1, NICHE_Z[-1] + NICHE[1]))
    span(coll, root, "col-vault", (X0 - WALL_T, -HALF - WALL_T, APEX - 0.4), (WALL_T, HALF + WALL_T, top))


def candles(mb, coll, root):
    """Votive candles (bake lamps, faint and warm: the game's light is the lightmap)."""
    import bpy

    for k, (x, y) in enumerate(CANDLES):
        z = DAIS_Z if x < DAIS_X else NICHE_Z[0]
        mb.box((x - 0.05, y - 0.05, z), (x + 0.05, y + 0.05, z + 0.25), "mat-crypt-candle")
        data = bpy.data.lights.new(f"bake-candle-{k}", "AREA")
        data.shape = "SQUARE"
        data.size = 0.1
        data.size_y = 0.1
        data.energy = 6.0
        data.color = (1.0, 0.72, 0.4)
        data.spread = math.radians(180)
        obj = bpy.data.objects.new(f"bake-candle-{k}", data)
        obj.location = (x, y, z + 0.4)
        coll.objects.link(obj)
        obj.parent = root


def markers(coll, root):
    def m(name, loc, toward=None, **props):
        return common.marker(coll, root, name, loc, toward, **props)

    # Somewhere to start (the admin teleport).
    for k, y in enumerate((-1.5, 1.5, -3.0, 3.0)):
        m(f"spawn-{k}", (-2.5, y, 0.0), toward=(-1, 0))
    # Where the hall from the Parish Walk joins: the entrance's far side; and the south doorways'.
    m("socket-door-0", (WALL_T + 0.05, 0.0, 0.0))
    for name, (x, _, _) in SOUTH_DOORS.items():
        m(f"socket-{name}", (x, SOUTH_FAR - 0.05, 0.0))
    # Its lootables: a niche at the foot of a burial niche here and there, on its lowest shelf;
    # the offering box on the dais, by the robbed tomb.
    for k, (niche, side) in enumerate(((1, 1), (4, 1), (2, -1), (5, -1))):
        x = NICHE_X[niche] - NICHE[0] / 2
        m(f"lootable-niche-{k}", (x, side * (HALF + 0.4), NICHE_Z[0]), toward=(0, -side))
    m("lootable-offeringBox-0", (X0 + 1.0, 4.0, DAIS_Z), toward=(1, 0))


def build():
    common.empty_scene()
    coll, root = common.room_collection(NAME)
    mb = kit.MeshBuilder(NAME + "-mesh")
    shell(mb)
    pillars(mb, coll, root)
    dais(mb, coll, root)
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
