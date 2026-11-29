"""The Under-Parish's rooms past the first five, as grey boxes, and how they join (docs/dev/fixed-map.md).

Each room of the handoff's catalogue (docs/handoff-pivot.md#the-under-parish-room-catalogue-decided)
is a `greybox.Room` here: its size, doorways and the parts in it. `CONNECTIONS` says which doorway
joins which, across a short straight hall; the layout places each room so its doorway faces its
parent's, a hall's length apart (longer if a shorter one would overlap something), and the depths
come from the rooms built to go down: the Bone Well (1 to 2), the Sinkhole, the Broken Stair and
the Stone Shaft (2 to 3), each 16 m. These halls are stand-ins, to walk and review every room;
the real passages come once the map is approved.

    blender -b --factory-startup -P scripts/blender/map/catalogue.py -- build <room|all> [--force]
    blender -b art/blender/maps/first_step.blend -P scripts/blender/map/catalogue.py -- layout

`build` builds rooms (each its own .blend and export, as any room). `layout` places them in the
assembly, draws their halls and rebuilds the halls (first_step.py --tunnels), writing the manifest.
Then `pnpm asset:rooms`.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from greybox import WALL_T, Door, Room, niche_holes  # noqa: E402

DEPTH = 16.0  # m between depths: what the Bone Well, the Sinkhole, the Stair and the Shaft go down
HALL = 8.0  # a hall's length, at the least

# Palettes by depth: the Parish's brick and plaster, the Ossuary's bone, the Quarries' raw stone.
PARISH = {"wall": (0.62, 0.55, 0.48), "vault": (0.58, 0.52, 0.46), "floor": (0.42, 0.39, 0.35)}
OSSUARY = {"wall": (0.66, 0.62, 0.52), "vault": (0.6, 0.56, 0.47), "floor": (0.4, 0.37, 0.32)}
QUARRY = {"wall": (0.7, 0.66, 0.58), "vault": (0.66, 0.62, 0.54), "floor": (0.46, 0.43, 0.38)}


def with_(base, **more):
    out = dict(base)
    out.update(more)
    return out


# --------------------------------------------------------------------------------------------
# Depth 1: the Parish


def smugglers_cellar(b):
    hw, hd = b.room.w / 2, b.room.d / 2
    # Wine racks down both long walls, in runs with gaps; barrels at the far end.
    for k, y in enumerate((-10.0, -4.0, 2.0, 8.0)):
        b.block(f"rack-w-{k}", (-hw, y, 0.0), (-hw + 0.8, y + 4.5, 2.2), "wood")
        b.block(f"rack-e-{k}", (hw - 0.8, y, 0.0), (hw, y + 4.5, 2.2), "wood")
    for k, (x, y) in enumerate(((-3.0, -12.0), (-1.6, -12.0), (-2.3, -10.8), (-4.4, -12.6))):  # clear of the doorway
        b.block(f"barrel-{k}", (x - 0.5, y - 0.5, 0.0), (x + 0.5, y + 0.5, 1.1), "wood")
    # Loose bricks marked in chalk: stashes let into the walls between the racks.
    b.niches["w"] += niche_holes(b.room, "w", (-5.2, 0.8, 6.8), (1.0,), (0.6, 0.5))
    b.niches["e"] += niche_holes(b.room, "e", (-5.2, 0.8), (1.0,), (0.6, 0.5))
    b.lamp(0.0, -6.0, 5.0, 45.0)
    b.lamp(0.0, 6.0, 5.0, 45.0)


SMUGGLERS_CELLAR = Room(
    "smugglers-cellar", 14, 28, 4.5, rise=2.5, colours=with_(PARISH, wall=(0.55, 0.38, 0.3)),
    doors=[Door("door-0", "n"), Door("door-1", "s", 3.0), Door("door-2", "e", 11.0, joined=False)],  # door-2: the smugglers' tunnel to the street
    parts=[smugglers_cellar],
)


def explorers_camp(b):
    # Tarps strung on poles, bedrolls, a cold fire in a ring of stones, gear left behind.
    for k, x in enumerate((-5.0, 1.0)):
        b.block(f"pole-{k}a", (x - 0.05, 2.0, 0.0), (x + 0.05, 2.1, 2.4), "wood")
        b.block(f"pole-{k}b", (x + 3.95, 2.0, 0.0), (x + 4.05, 2.1, 2.4), "wood")
        b.block(f"tarp-{k}", (x, 2.0, 2.3), (x + 4.0, 5.5, 2.4), "accent", solid=False)
        b.block(f"bedroll-{k}", (x + 0.5, 3.0, 0.0), (x + 1.3, 5.0, 0.15), "accent", solid=False)
    b.block("fire", (-0.8, -2.8, 0.0), (0.8, -1.2, 0.3), "dark")
    for k, (x, y) in enumerate(((5.5, -4.0), (6.4, -4.0), (5.9, -5.0))):
        b.block(f"crate-{k}", (x - 0.4, y - 0.4, 0.0), (x + 0.4, y + 0.4, 0.7), "wood")
    b.lamp(-2.0, -1.0, 2.2, 25.0, colour=(1.0, 0.75, 0.45), size=0.15)  # a lantern left on


EXPLORERS_CAMP = Room(
    "explorers-camp", 18, 16, 6.0, colours={"wall": (0.5, 0.47, 0.42), "vault": (0.46, 0.43, 0.39), "floor": (0.38, 0.35, 0.31), "accent": (0.3, 0.4, 0.3)},
    doors=[Door("door-0", "n", -3.0), Door("door-1", "s", 4.0)],
    parts=[explorers_camp],
)


def bone_well(b):
    """The rim (depth 1) along the north wall, 16 m over the well's floor (depth 2); a stair down
    the east wall to a corner landing, and on along the south wall to the floor. (Its gaps, made
    accessible with a ladder or a rope, come later.)"""
    hw, hd = b.room.w / 2, b.room.d / 2
    rim = hd - 4.0
    b.platform("rim", (-hw, rim, 0.0), (hw, hd, DEPTH))
    b.block("angel", (-0.6, hd - 2.6, DEPTH), (0.6, hd - 1.4, DEPTH + 3.2), "accent")
    w = 2.5
    # Down the east wall, south from the rim: 40 steps to the corner landing.
    flight_a = 40
    drop_a = flight_a * 0.18
    run_a = flight_a * 0.32
    land_z = DEPTH - drop_a
    b.stair("east", hw - w / 2, rim - run_a, "n", w, flight_a, z0=land_z)
    land_y = rim - run_a
    b.platform("landing", (hw - w, -hd, 0.0), (hw, land_y, land_z))
    # And on along the south wall, west, down to the floor.
    flight_b = round(land_z / 0.18)
    rise_b = land_z / flight_b
    run_b = flight_b * 0.32
    b.stair("south", hw - w - run_b, -hd + w / 2, "e", w, flight_b, rise=rise_b)
    b.block("bones", (-4.0, -3.0, 0.0), (3.0, 3.0, 1.2), "bone")
    b.lamp(0.0, hd - 1.0, DEPTH + 4.5, 160.0)  # lit from the Parish side, over the rim


BONE_WELL = Room(
    "bone-well", 20, 20, 22.0, colours={"wall": (0.68, 0.64, 0.56), "vault": (0.62, 0.58, 0.5), "floor": (0.45, 0.42, 0.37)},
    doors=[Door("door-0", "n", 0.0, z=DEPTH), Door("door-1", "w", 2.0)],
    parts=[bone_well],
)


def pump_room(b):
    hw, hd = b.room.w / 2, b.room.d / 2
    # The north half flooded: a sunken floor under black water.
    b.basin("flood", -hw, 0.0, hw, hd, 1.2, surface=-0.25)
    for k, (x, y, z) in enumerate(((-5.0, -5.0, 0.0), (0.0, -5.0, 0.0), (5.0, 5.0, -1.2))):
        b.block(f"pump-{k}", (x - 1.3, y - 1.3, z), (x + 1.3, y + 1.3, 4.0), "metal")
    for k, z in enumerate((5.5, 6.2)):
        b.block(f"pipe-{k}", (-hw, hd - 0.6 - k * 0.5, z), (hw, hd - 0.3 - k * 0.5, z + 0.3), "metal", solid=False)
    b.lamp(-4.0, -7.0, 6.5, 90.0)
    b.lamp(4.0, 2.0, 6.5, 70.0)


PUMP_ROOM = Room(
    "pump-room", 20, 22, 8.0, colours=with_(PARISH, wall=(0.48, 0.34, 0.28), metal=(0.32, 0.18, 0.1)),
    doors=[Door("door-0", "s"), Door("door-1", "n", 6.0, joined=False)],  # door-1: the storm drain
    parts=[pump_room],
)


def survey_station(b):
    hw, hd = b.room.w / 2, b.room.d / 2
    for k, (x, y) in enumerate(((-4.0, 2.0), (0.0, 2.0), (4.0, 2.0), (-4.0, -3.0), (0.0, -3.0), (4.0, -3.0))):
        b.block(f"desk-{k}", (x - 1.0, y - 0.5, 0.0), (x + 1.0, y + 0.5, 0.8), "wood")
    for k, y in enumerate((-6.0, -3.5, -1.0, 1.5)):
        b.block(f"cabinet-{k}", (hw - 0.6, y, 0.0), (hw, y + 2.2, 1.6), "metal")
    # Maps pinned on every wall.
    for k, x in enumerate((-5.0, -1.0, 3.0)):
        b.block(f"map-s-{k}", (x, -hd, 1.2), (x + 2.5, -hd + 0.05, 2.8), "accent", solid=False)
    for k, y in enumerate((-5.0, 0.0, 5.0)):
        b.block(f"map-w-{k}", (-hw, y, 1.2), (-hw + 0.05, y + 3.0, 2.8), "accent", solid=False)
    for x, y in ((-4.0, -2.0), (4.0, -2.0), (-4.0, 5.0), (4.0, 5.0)):
        b.lamp(x, y, 4.2, 70.0)


SURVEY_STATION = Room(
    "survey-station", 16, 18, 4.5, colours={"wall": (0.82, 0.8, 0.74), "vault": (0.8, 0.78, 0.72), "floor": (0.4, 0.36, 0.3), "accent": (0.85, 0.82, 0.68)},
    doors=[Door("door-0", "n")],
    parts=[survey_station],
)


# --------------------------------------------------------------------------------------------
# Depth 2: the Ossuary


def ossuary_hall(b):
    b.pillars("pillar", (-12.0, -6.0, 6.0, 12.0), (-6.0, 6.0), size=1.4, use="bone")
    for k, (x, y) in enumerate(((-9.0, -9.5), (9.0, 9.5), (-3.0, 9.5), (3.0, -9.5))):
        b.block(f"bones-{k}", (x - 1.5, y - 1.0, 0.0), (x + 1.5, y + 1.0, 1.0), "bone")
    for x in (-12.0, 0.0, 12.0):
        b.lamp(x, 0.0, 8.5, 70.0)  # a lamp line through it


OSSUARY_HALL = Room(
    "ossuary-hall", 36, 24, 9.0, rise=3.0, axis="x", colours=with_(OSSUARY, wall=(0.74, 0.7, 0.58)),
    doors=[Door("door-0", "e"), Door("door-1", "w"), Door("door-2", "n", 8.0), Door("door-3", "s", -8.0)],
    parts=[ossuary_hall],
)


def burial_gallery(b):
    xs = [-16.5 + 3.0 * k for k in range(11) if abs(-16.5 + 3.0 * k + 1.1) > 2.5]
    for wall in ("n", "s"):
        b.niches[wall] += niche_holes(b.room, wall, xs, (0.4, 1.3, 2.2, 3.1), (2.2, 0.7))
    b.lamp(-8.0, 0.0, 6.5, 35.0)
    b.lamp(8.0, 0.0, 6.5, 35.0)


BURIAL_GALLERY = Room(
    "burial-gallery", 36, 10, 6.0, rise=2.0, axis="x", colours=OSSUARY,
    doors=[Door("door-0", "e"), Door("door-1", "w")],
    parts=[burial_gallery],
)


def rat_warren(b):
    """Low tunnels chewed through soft rock: a crawl round a solid core, standing room at each end."""
    b.block("roof", (-6.0, -7.0, 0.9), (6.0, 7.0, 3.0), "wall")
    b.block("core", (-4.0, -3.5, 0.0), (4.0, 3.5, 0.9), "wall")
    for k, (x, y) in enumerate(((-8.0, 5.5), (8.0, -5.5), (0.0, 5.0))):
        b.block(f"nest-{k}", (x - 0.6, y - 0.6, 0.0), (x + 0.6, y + 0.6, 0.4), "accent", solid=False)


RAT_WARREN = Room(
    "rat-warren", 20, 14, 3.0, colours={"wall": (0.45, 0.4, 0.33), "vault": (0.42, 0.38, 0.31), "floor": (0.34, 0.3, 0.25), "accent": (0.3, 0.24, 0.18)},
    doors=[Door("door-0", "e"), Door("door-1", "w", 2.0)],
    parts=[rat_warren],
)


def webbed_gallery(b):
    xs = [-13.5 + 3.0 * k for k in range(9) if abs(-13.5 + 3.0 * k + 1.1) > 2.5]
    for wall in ("n", "s"):
        b.niches[wall] += niche_holes(b.room, wall, xs, (0.4, 1.3, 2.2), (2.2, 0.7))
    for k, (x, y) in enumerate(((-8.0, 3.5), (-2.0, -3.5), (5.0, 3.0), (10.0, -2.5))):
        b.block(f"cocoon-{k}", (x - 0.35, y - 0.35, 3.0), (x + 0.35, y + 0.35, 4.8), "bone", solid=False)
    for k, x in enumerate((-11.0, -1.0, 9.0)):
        b.block(f"web-{k}", (x, -5.0, 4.5), (x + 0.02, 5.0, 7.5), "bone", solid=False)


WEBBED_GALLERY = Room(
    "webbed-gallery", 30, 10, 6.0, rise=2.0, axis="x", colours=with_(OSSUARY, bone=(0.85, 0.85, 0.82)),
    doors=[Door("door-0", "e", -2.0), Door("door-1", "w")],
    parts=[webbed_gallery],
)


SUNKEN_HOLE = (-1.0, -1.0, 1.0, 1.0)  # in the Sunken Ossuary's ceiling (room space)
SORTING_HOLE = (3.0, -5.0, 5.0, -3.0)  # in the Sorting Vault's floor, over it
SHAFT = 3.0  # m of rock between them


def sorting_vault(b):
    for k, (x, y, h) in enumerate(((-4.0, 4.0, 2.5), (-6.0, -4.0, 1.4), (5.0, 5.0, 1.2))):
        b.block(f"heap-{k}", (x - 2.0, y - 2.0, 0.0), (x + 2.0, y + 2.0, h), "bone")
    # Where the Bone Chute comes down (over the tallest heap): dark, up into the rock.
    b.room.ceiling_holes.append((-5.0, 3.0, -3.0, 5.0))
    # A hole in the floor down a shaft to the Sunken Ossuary: a rope down it, to its floor.
    x0, y0, x1, y1 = SORTING_HOLE
    b.pit("sunken", x0, y0, x1, y1, SHAFT, bottom=False)
    b.rope((x0 + x1) / 2, (y0 + y1) / 2, 0.0, SHAFT + SUNKEN_OSSUARY.h)
    for k, (x, y) in enumerate(((7.0, -7.0), (-7.0, 7.5))):
        b.block(f"nest-{k}", (x - 0.6, y - 0.6, 0.0), (x + 0.6, y + 0.6, 0.4), "accent", solid=False)


def sunken_ossuary(b):
    b.room.ceiling_holes.append(SUNKEN_HOLE)
    for wall in ("e", "w"):
        b.niches[wall] += niche_holes(b.room, wall, (-5.0, -1.1, 2.8), (0.4, 1.3, 2.2), (2.2, 0.7))
    b.block("sarcophagus", (-1.2, 3.5, 0.0), (1.2, 5.5, 1.1), "accent")


SUNKEN_OSSUARY = Room(
    "sunken-ossuary", 14, 14, 5.0, colours=with_(OSSUARY, accent=(0.55, 0.5, 0.42)),
    doors=[],
    parts=[sunken_ossuary],
)

SORTING_VAULT = Room(
    "sorting-vault", 18, 18, 7.0, colours=with_(OSSUARY, wall=(0.5, 0.46, 0.4)),
    doors=[Door("door-0", "s"), Door("door-1", "e")],
    parts=[sorting_vault],
)


def plague_pit(b):
    b.basin("pit", -5.0, -5.0, 5.0, 5.0, 2.5)
    # Steps down into it, along its west side.
    b.stair("steps", -3.5, 5.0 - 14 * 0.32, "n", 2.0, 14, rise=2.5 / 14, z0=-2.5)
    b.lamp(0.0, 8.0, 6.5, 35.0)


PLAGUE_PIT = Room(
    "plague-pit", 22, 22, 7.0, rise=2.0, colours={"wall": (0.86, 0.85, 0.8), "vault": (0.82, 0.81, 0.76), "floor": (0.55, 0.53, 0.48)},
    doors=[Door("door-0", "n"), Door("door-1", "s", 6.0)],
    parts=[plague_pit],
)


def family_mausoleum(b):
    for k, x in enumerate((-4.0, 0.0, 4.0)):
        b.block(f"plinth-{k}", (x - 1.2, -4.0, 0.0), (x + 1.2, -0.5, 0.4), "accent")
        b.block(f"sarcophagus-{k}", (x - 0.9, -3.7, 0.4), (x + 0.9, -0.8, 1.4), "marble")
    b.block("trunk", (-0.6, -8.0, 0.0), (0.6, -7.2, 0.7), "wood")
    # The iron gate across inside the entrance (locked, later): bars either side of its opening.
    hw, hd = b.room.w / 2, b.room.d / 2
    for x in [x * 0.25 for x in range(-27, 28) if abs(x * 0.25) > 1.5]:
        b.block(f"bar-{x:.2f}", (x - 0.02, hd - 2.5, 0.0), (x + 0.02, hd - 2.46, 3.5), "metal", solid=False)
    b.col("gate-w", (-hw, hd - 2.55, 0.0), (-1.5, hd - 2.4, 3.5))
    b.col("gate-e", (1.5, hd - 2.55, 0.0), (hw, hd - 2.4, 3.5))


FAMILY_MAUSOLEUM = Room(
    "family-mausoleum", 14, 18, 6.0, rise=3.0, colours={"wall": (0.8, 0.79, 0.76), "vault": (0.76, 0.75, 0.72), "floor": (0.5, 0.48, 0.45), "marble": (0.9, 0.9, 0.88)},
    doors=[Door("door-0", "n"), Door("door-1", "e", -4.0)],
    parts=[family_mausoleum],
)


# --------------------------------------------------------------------------------------------
# Between depths 2 and 3


def sinkhole(b):
    hw = b.room.w / 2
    b.platform("ledge", (hw - 5.0, -b.room.d / 2, 0.0), (hw, b.room.d / 2, DEPTH))
    b.rope(hw - 5.3, 0.0, DEPTH, DEPTH)
    for k, (x, y, s, h) in enumerate(((-4.0, -5.0, 3.0, 2.0), (-6.0, 4.0, 2.5, 1.5), (1.0, 6.0, 2.0, 1.0))):
        b.block(f"rubble-{k}", (x - s, y - s, 0.0), (x + s, y + s, h), "accent")


SINKHOLE = Room(
    "sinkhole", 20, 20, 22.0, colours={"wall": (0.48, 0.44, 0.38), "vault": (0.44, 0.4, 0.35), "floor": (0.4, 0.36, 0.3), "accent": (0.45, 0.41, 0.35)},
    doors=[Door("door-0", "e", 0.0, z=DEPTH), Door("door-1", "w")],
    parts=[sinkhole],
)


def broken_stair(b):
    """A quarry stair down from the top doorway that breaks off 6 m over the landing below; a rope
    hangs from its broken end (to be made accessible, later)."""
    hw = b.room.w / 2
    b.platform("top", (-hw, -b.room.d / 2, 0.0), (-hw + 4.0, b.room.d / 2, DEPTH))
    risers = 56
    run = risers * 0.32
    head = -hw + 4.0
    foot = head + run
    b.stair("flight", foot, 0.0, "w", 4.0, risers, z0=DEPTH - risers * 0.18, solid=False)
    end_z = DEPTH - risers * 0.18
    b.rope(foot + 0.3, 0.0, end_z, end_z)
    # Stone piers under it in pairs, every 3.2 m, from the floor to its underside; none at the
    # broken end, which hangs out over the drop.
    s = 2.4
    while s < run - 1.0:
        top = end_z + (math.floor(s / 0.32) + 1) * 0.18 - 0.45
        x = foot - s
        for k, y in enumerate((-1.4, 1.4)):
            b.block(f"pier-{s:.1f}-{k}", (x - 0.4, y - 0.4, 0.0), (x + 0.4, y + 0.4, top), "wall")
        s += 3.2


BROKEN_STAIR = Room(
    "broken-stair", 30, 8, 22.0, colours=QUARRY,
    doors=[Door("door-0", "w", 0.0, z=DEPTH), Door("door-1", "e")],
    parts=[broken_stair],
)


def stone_shaft(b):
    hw = b.room.w / 2
    b.platform("landing", (-hw, -b.room.d / 2, 0.0), (-hw + 3.0, b.room.d / 2, DEPTH))
    # The rotten winch frame over the drop.
    for k, y in enumerate((-2.5, 2.5)):
        b.block(f"post-{k}", (-hw + 2.6, y - 0.15, DEPTH), (-hw + 2.9, y + 0.15, DEPTH + 3.0), "wood")
    b.block("beam", (-hw + 2.6, -2.7, DEPTH + 3.0), (-hw + 2.9, 2.7, DEPTH + 3.3), "wood")
    b.block("drum", (-hw + 1.2, -1.0, DEPTH), (-hw + 2.2, 1.0, DEPTH + 1.0), "wood")
    b.rope(-hw + 3.2, 0.0, DEPTH, DEPTH)


STONE_SHAFT = Room(
    "stone-shaft", 8, 8, 22.0, colours=QUARRY,
    doors=[Door("door-0", "w", 0.0, z=DEPTH), Door("door-1", "e")],
    parts=[stone_shaft],
)


# --------------------------------------------------------------------------------------------
# Depth 3: the Quarries and the water


def quarry_gallery(b):
    b.pillars("pillar", (-15.0, -5.0, 5.0, 15.0), (-12.0, -4.0, 4.0, 12.0), size=3.0, use="wall")
    b.block("bell", (-0.6, -0.6, 6.0), (0.6, 0.6, 7.2), "metal", solid=False)  # the carters' bell
    b.block("bell-chain", (-0.03, -0.03, 7.2), (0.03, 0.03, 9.0), "metal", solid=False)


QUARRY_GALLERY = Room(
    "quarry-gallery", 44, 40, 9.0, colours=QUARRY,
    doors=[Door("door-0", "e"), Door("door-1", "n", -10.0), Door("door-2", "w"), Door("door-3", "s", 10.0)],
    parts=[quarry_gallery],
)


def quarrymens_lodge(b):
    for k, y in enumerate((-1.5, 1.5)):
        b.block(f"bench-{k}", (-4.0, y - 0.25, 0.0), (4.0, y + 0.25, 0.45), "wood")
    b.block("table", (-4.0, -0.7, 0.0), (4.0, 0.7, 0.8), "wood")
    b.block("stove", (5.5, 4.0, 0.0), (7.0, 5.5, 1.2), "metal")
    for k, x in enumerate((-6.5, -4.5)):
        b.block(f"chest-{k}", (x, 5.0, 0.0), (x + 1.6, 6.2, 0.8), "wood")
    b.block("picks", (-7.95, -4.0, 1.2), (-7.9, 2.0, 2.4), "metal", solid=False)
    b.lamp(0.0, 0.0, 4.0, 40.0, colour=(1.0, 0.75, 0.45), size=0.15)  # the lantern left burning


QUARRYMENS_LODGE = Room(
    "quarrymens-lodge", 16, 14, 4.5, colours=with_(QUARRY, vault=(0.3, 0.22, 0.15)),
    doors=[Door("door-0", "s")],
    parts=[quarrymens_lodge],
)


def cistern(b):
    # Black water filling all but a walkway along each end: swum across, dived for satchels.
    b.basin("water", -10.0, -b.room.d / 2, 10.0, b.room.d / 2, 3.0, surface=-0.4)


CISTERN = Room(
    "cistern", 26, 30, 8.0, rise=4.0, axis="x", colours=with_(QUARRY, wall=(0.52, 0.5, 0.46)),
    doors=[Door("door-0", "e"), Door("door-1", "w")],
    parts=[cistern],
)


def drowned_chapel(b):
    hw = b.room.w / 2
    b.basin("nave", -hw, -b.room.d / 2, hw - 4.0, b.room.d / 2, 1.6, surface=-0.3)
    b.stair("steps", hw - 4.0 - 9 * 0.32, 0.0, "e", 4.0, 9, rise=1.6 / 9, z0=-1.6)
    for k, x in enumerate((-10.0, -7.5, -5.0, -2.5, 0.0, 2.5, 5.0)):
        for y0, y1 in ((-6.5, -1.5), (1.5, 6.5)):
            b.block(f"pew-{k}-{y0:.0f}", (x, y0, -1.6), (x + 0.6, y1, -0.75), "wood")
    b.block("altar", (-hw, -2.0, -1.6), (-hw + 2.0, 2.0, 0.4), "accent")
    b.block("font", (-11.5, -4.5, -1.6), (-10.5, -3.5, -0.2), "accent")


DROWNED_CHAPEL = Room(
    "drowned-chapel", 30, 16, 9.0, rise=4.0, axis="x", colours=QUARRY,
    doors=[Door("door-0", "e")],
    parts=[drowned_chapel],
)


def hoist_shaft(b):
    # The iron hoist cage at the foot of the shaft, open on its north side; its rails up the shaft.
    for k, (x0, y0, x1, y1) in enumerate(((-1.6, -1.6, 1.6, -1.5), (-1.6, -1.6, -1.5, 1.6), (1.5, -1.6, 1.6, 1.6))):
        b.block(f"cage-{k}", (x0, y0 - 3.0, 0.0), (x1, y1 - 3.0, 3.0), "metal")
    b.block("cage-roof", (-1.6, -4.6, 3.0), (1.6, -1.4, 3.15), "metal")
    for x in (-1.75, 1.75):
        b.block(f"rail-{x:.0f}", (x - 0.1, -3.1, 0.0), (x + 0.1, -2.9, b.room.h), "metal", solid=False)
    b.marker("extract-1", (0.0, -3.0, 0.0))  # the deep extraction: in the cage
    b.lamp(4.5, 4.5, 3.5, 70.0)  # a work lamp


HOIST_SHAFT = Room(
    "hoist-shaft", 12, 12, 26.0, colours=QUARRY,
    doors=[Door("door-0", "n")],
    parts=[hoist_shaft],
)


def saints_crypt(b):
    hw = b.room.w / 2
    b.platform("reliquary", (hw - 3.0, -3.0, 0.0), (hw, 3.0, 1.0), "silver")
    b.block("reliquary-box", (hw - 1.8, -0.6, 1.0), (hw - 0.6, 0.6, 1.8), "silver")
    for k, (x, y) in enumerate(((-5.0, -4.5), (0.0, -4.5), (-5.0, 4.5), (0.0, 4.5))):
        b.block(f"tomb-{k}", (x - 1.0, y - 1.8, 0.0), (x + 1.0, y + 1.8, 0.9), "accent")
    for x, y in ((hw - 3.4, -2.6), (hw - 3.4, 2.6), (-8.0, 0.0)):
        b.lamp(x, y, 0.6, 8.0, colour=(1.0, 0.72, 0.4), size=0.08, cage=False)  # votive candles


SAINTS_CRYPT = Room(
    "saints-crypt", 22, 16, 6.0, rise=3.0, axis="x", colours=with_(QUARRY, silver=(0.8, 0.8, 0.82)),
    doors=[Door("door-0", "w")],
    parts=[saints_crypt],
)


def lower_chapel(b):
    hw = b.room.w / 2
    b.pillars("pillar", (-9.0, 0.0, 9.0), (-6.5, 6.5), size=1.6, use="wall")
    for k in range(3):
        b.platform(f"step-{k}", (hw - 6.0 + k * 0.6, -4.0, 0.0), (hw, 4.0, 0.25 * (k + 1)))
    b.block("altar", (hw - 3.0, -1.5, 0.75), (hw - 1.5, 1.5, 1.8), "accent")
    # The binding marks: a ring of low cut stones on the floor.
    for k in range(12):
        a = math.pi * 2 * k / 12
        x, y = -2.0 + math.cos(a) * 4.0, math.sin(a) * 4.0
        b.block(f"mark-{k}", (x - 0.25, y - 0.25, 0.0), (x + 0.25, y + 0.25, 0.12), "accent", solid=False)


LOWER_CHAPEL = Room(
    "lower-chapel", 36, 22, 10.0, rise=4.0, axis="x", colours={"wall": (0.36, 0.34, 0.31), "vault": (0.33, 0.31, 0.28), "floor": (0.3, 0.28, 0.25), "accent": (0.42, 0.38, 0.32)},
    doors=[Door("door-0", "w")],
    parts=[lower_chapel],
)


ROOMS = {
    r.name: r
    for r in (
        SMUGGLERS_CELLAR, EXPLORERS_CAMP, BONE_WELL, PUMP_ROOM, SURVEY_STATION,
        OSSUARY_HALL, BURIAL_GALLERY, RAT_WARREN, WEBBED_GALLERY, SORTING_VAULT, SUNKEN_OSSUARY,
        PLAGUE_PIT, FAMILY_MAUSOLEUM,
        SINKHOLE, BROKEN_STAIR, STONE_SHAFT,
        QUARRY_GALLERY, QUARRYMENS_LODGE, CISTERN, DROWNED_CHAPEL, HOIST_SHAFT, SAINTS_CRYPT, LOWER_CHAPEL,
    )
}

# --------------------------------------------------------------------------------------------
# The layout

# The doorways the catalogue's rooms join on the first five rooms: each's far side in the map
# (Blender axes), and the way out of its room. (Their scripts make the doorways: vestry.py's
# SOUTH_DOOR, charnel_house.py's NORTH_DOOR and SOUTH_DOOR.)
ANCHORS = {
    "vestry/door-2": ((13.5, -180.8, -8.8), (0, -1)),
    "charnel-house/door-2": ((53.7, -94.36, -6.64), (0, 1)),
    "charnel-house/door-3": ((53.7, -127.56, -6.64), (0, -1)),
}

# What the first five rooms (and their halls) take up, roughly: (lo, hi), Blender axes.
TAKEN = [
    ((-29.0, -26.5, -4.5), (29.0, 4.5, 8.5)),  # the Sewer
    ((13.0, -79.0, -5.6), (20.5, -25.5, 0.1)),  # tunnel-0
    ((4.9, -146.0, -9.2), (32.1, -78.0, 5.2)),  # the Parish Walk
    ((32.0, -112.6, -6.7), (42.2, -109.3, -2.6)),  # tunnel-1
    ((42.1, -127.6, -12.7), (65.3, -94.3, 5.3)),  # the Charnel House
    ((-5.2, -112.6, -6.7), (4.9, -109.3, -2.6)),  # tunnel-2
    ((-38.3, -120.6, -8.1), (-5.1, -101.3, 3.9)),  # the Priests' Crypt
    ((16.6, -156.2, -8.9), (20.4, -145.6, -3.5)),  # tunnel-3
    ((9.9, -180.8, -9.1), (27.1, -155.6, -0.9)),  # the Vestry
]

# Which doorway joins which: (from, to), each `<room>/<door>`; `from` placed already (an anchor
# or a room placed by an earlier line).
CONNECTIONS = [
    ("vestry/door-2", "smugglers-cellar/door-0"),
    ("smugglers-cellar/door-1", "explorers-camp/door-0"),
    ("explorers-camp/door-1", "bone-well/door-0"),
    ("charnel-house/door-2", "pump-room/door-0"),
    ("charnel-house/door-3", "survey-station/door-0"),
    ("bone-well/door-1", "ossuary-hall/door-0"),
    ("ossuary-hall/door-1", "burial-gallery/door-0"),
    ("burial-gallery/door-1", "rat-warren/door-0"),
    ("rat-warren/door-1", "webbed-gallery/door-0"),
    ("ossuary-hall/door-2", "sorting-vault/door-0"),
    ("ossuary-hall/door-3", "plague-pit/door-0"),
    ("plague-pit/door-1", "family-mausoleum/door-0"),
    ("webbed-gallery/door-1", "sinkhole/door-0"),
    ("family-mausoleum/door-1", "broken-stair/door-0"),
    ("sorting-vault/door-1", "stone-shaft/door-0"),
    ("sinkhole/door-1", "quarry-gallery/door-0"),
    ("quarry-gallery/door-1", "quarrymens-lodge/door-0"),
    ("quarry-gallery/door-2", "cistern/door-0"),
    ("cistern/door-1", "drowned-chapel/door-0"),
    ("quarry-gallery/door-3", "hoist-shaft/door-0"),
    ("broken-stair/door-1", "saints-crypt/door-0"),
    ("stone-shaft/door-1", "lower-chapel/door-0"),
]

DEPTHS = {
    **{n: 1 for n in ("smugglers-cellar", "explorers-camp", "bone-well", "pump-room", "survey-station")},
    **{n: 2 for n in ("ossuary-hall", "burial-gallery", "rat-warren", "webbed-gallery", "sorting-vault", "sunken-ossuary", "plague-pit", "family-mausoleum", "sinkhole", "broken-stair", "stone-shaft")},
    **{n: 3 for n in ("quarry-gallery", "quarrymens-lodge", "cistern", "drowned-chapel", "hoist-shaft", "saints-crypt", "lower-chapel")},
}


def _overlap(a, b):
    return all(a[0][i] < b[1][i] - 1e-6 and b[0][i] < a[1][i] - 1e-6 for i in range(3))


def _moved(box, at):
    (lo, hi) = box
    return (tuple(lo[i] + at[i] for i in range(3)), tuple(hi[i] + at[i] for i in range(3)))


def plan():
    """Where each room stands (its origin, map space) and each hall (name, start, end): every
    connection's hall `HALL` long, or longer in 4 m steps until neither it nor the room it places
    overlaps anything placed before."""
    placed = {}
    taken = list(TAKEN)
    halls = []
    for k, (src, dst) in enumerate(CONNECTIONS):
        if src in ANCHORS:
            start, out = ANCHORS[src]
        else:
            room, door = src.split("/")
            local, out = ROOMS[room].far(door)
            start = tuple(placed[room][i] + local[i] for i in range(3))
        room, door = dst.split("/")
        local, back = ROOMS[room].far(door)
        if (back[0] + out[0], back[1] + out[1]) != (0, 0):
            raise SystemExit(f"{dst} doesn't face {src}")
        if room in placed:
            raise SystemExit(f"{room} is placed twice (a loop: join it with a real passage later)")
        for length in [HALL + 4.0 * n for n in range(20)]:
            end = (start[0] + out[0] * length, start[1] + out[1] * length, start[2])
            at = tuple(end[i] - local[i] for i in range(3))
            box = _moved(ROOMS[room].bounds(), at)
            half = 1.6 + WALL_T
            # Its footprint, off the walls it runs between at each end.
            trim = 0.4
            hall = (
                (min(start[0], end[0]) - (half if out[0] == 0 else -trim), min(start[1], end[1]) - (half if out[1] == 0 else -trim), start[2] - 0.5),
                (max(start[0], end[0]) + (half if out[0] == 0 else -trim), max(start[1], end[1]) + (half if out[1] == 0 else -trim), start[2] + 4.5),
            )
            if not any(_overlap(box, t) or _overlap(hall, t) for t in taken):
                break
        else:
            raise SystemExit(f"No room for {room} off {src}")
        placed[room] = at
        taken += [box, hall]
        halls.append((f"tunnel-{4 + k}", start, end))
    # The Sunken Ossuary: under the Sorting Vault's floor hole, a shaft of rock between.
    sv = placed["sorting-vault"]
    sx, sy = (SORTING_HOLE[0] + SORTING_HOLE[2]) / 2, (SORTING_HOLE[1] + SORTING_HOLE[3]) / 2
    hx, hy = (SUNKEN_HOLE[0] + SUNKEN_HOLE[2]) / 2, (SUNKEN_HOLE[1] + SUNKEN_HOLE[3]) / 2
    at = (sv[0] + sx - hx, sv[1] + sy - hy, sv[2] - SHAFT - SUNKEN_OSSUARY.h)
    box = _moved(SUNKEN_OSSUARY.bounds(), at)
    clash = [t for t in taken if _overlap(box, t)]
    if clash:
        raise SystemExit(f"The Sunken Ossuary under the Sorting Vault overlaps {clash}")
    placed["sunken-ossuary"] = at
    return placed, halls


def layout():
    import bpy

    import first_step

    placed, halls = plan()
    for name, at in placed.items():
        obj = bpy.data.objects.get("room-" + name)
        if obj:
            obj.location = at
        else:
            first_step.link_room(name, at, 0, DEPTHS[name])
        print(f"  {name}: ({at[0]:.2f}, {at[1]:.2f}, {at[2]:.2f})")
    props = {"width": 3.2, "spring": 3.0, "rise": 1.0, "start_door_width": 2.4, "start_door_height": 3.0, "end_door_width": 2.4, "end_door_height": 3.0}
    for name, start, end in halls:
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)
        first_step.draw_tunnel(name, [start, end], props)
    first_step.save()
    first_step.build_tunnels()
    first_step.write_manifest()


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if args and args[0] == "layout":
        layout()
        return
    if args and args[0] == "plan":
        placed, halls = plan()
        for name, at in placed.items():
            print(f"  {name}: {at}")
        for name, start, end in halls:
            print(f"  {name}: {start} -> {end} ({math.dist(start, end):.0f} m)")
        return
    if not args or args[0] != "build":
        raise SystemExit("catalogue.py -- build <room|all> [--force] | layout | plan")
    import bpy

    import common
    import greybox
    import probes
    from common import kit

    names = list(ROOMS) if args[1] == "all" else [args[1]]
    for name in names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        print(name)
        greybox.build_room(ROOMS[name], common, kit, probes, force="--force" in args)


if __name__ == "__main__":
    main()
