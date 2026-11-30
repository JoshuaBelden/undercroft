"""The Under-Parish's rooms past the first five, as grey boxes (docs/dev/fixed-map.md#the-catalogue).

Each room of the handoff's catalogue (docs/handoff-pivot.md#the-under-parish-room-catalogue-decided)
is a `greybox.Room` here: its size, doorways and the parts in it; and the junctions passages meet
at (T junctions and crossings: small dark rooms). Where they stand and how they join is layout.py's.
Each doorway is the size of the passage that joins it (greybox's DOOR, ROAD, SQUEEZE, CRAWL).

    blender -b --factory-startup -P scripts/blender/map/catalogue.py -- build <room|all> [--force]

builds rooms (each its own .blend and export, as any room). Then layout.py, and `pnpm asset:rooms`.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from greybox import CRAWL, DOOR, ROAD, SQUEEZE, Door, Room, niche_holes  # noqa: E402

DEPTH = 16.0  # m between depths: what the Bone Well, the Sinkhole, the Stair and the Shaft go down

# Palettes by depth: the Parish's brick and plaster, the Ossuary's bone, the Quarries' raw stone.
PARISH = {"wall": (0.62, 0.55, 0.48), "vault": (0.58, 0.52, 0.46), "floor": (0.42, 0.39, 0.35)}
OSSUARY = {"wall": (0.66, 0.62, 0.52), "vault": (0.6, 0.56, 0.47), "floor": (0.4, 0.37, 0.32)}
QUARRY = {"wall": (0.7, 0.66, 0.58), "vault": (0.66, 0.62, 0.54), "floor": (0.46, 0.43, 0.38)}

# Texture sets a room takes over its depth's (common.DEPTH_SETS: brick, grey stone, raw rock).
_ROCK = {"set": "Rock061", "tile": 3.0}
DIRT = {"set": "Ground051", "tile": 3.0}  # packed earth
RAW_ROCK = {"wall": _ROCK, "vault": _ROCK, "floor": DIRT}  # cut through, not built
PLASTER = {"wall": {"set": "PaintedPlaster010", "tile": 2.0}, "vault": {"set": "PaintedPlaster010", "tile": 2.0}}
_LIMESTONE = {"set": "Tiles139", "tile": 2.0}
LIMESTONE = {"wall": _LIMESTONE, "vault": _LIMESTONE}  # carved limestone blocks
_WET = {"set": "Rock037", "tile": 3.0}
WET_ROCK = {"wall": _WET, "vault": _WET}  # dark, wet, mossy: where the water came in
CORRODED = {"metal": {"set": "Metal056C", "tile": 1.0}}  # rusted iron machinery


def with_(base, **more):
    out = dict(base)
    out.update(more)
    return out


def runs(lo, hi, doors, most=4.5, gap=1.5):
    """Lengths of something along a wall from `lo` to `hi` (racks), `most` long at a time with
    `gap` between, kept 0.3 m clear of `doors` (each (at, width))."""
    free, at = [], lo
    for c, w in sorted(doors):
        if c - w / 2 - 0.3 > at:
            free.append((at, c - w / 2 - 0.3))
        at = max(at, c + w / 2 + 0.3)
    if hi > at:
        free.append((at, hi))
    out = []
    for a, b in free:
        while b - a > 0.8:
            out.append((a, min(b, a + most)))
            a += most + gap
    return out


def clear_of(xs, doors, long):
    """Niche positions (each `long` on from x) that miss `doors` (each (at, width))."""
    return [x for x in xs if all(x + long < c - w / 2 - 0.2 or x > c + w / 2 + 0.2 for c, w in doors)]


# --------------------------------------------------------------------------------------------
# Depth 1: the Parish


def smugglers_cellar(b):
    hw, hd = b.room.w / 2, b.room.d / 2
    # Wine racks down both long walls, in runs with gaps clear of the doorways; barrels at the far end.
    for wall, x0, x1 in (("w", -hw, -hw + 0.8), ("e", hw - 0.8, hw)):
        doors = [(d.at, d.size[0]) for d in b.room.doors if d.wall == wall]
        for k, (y0, y1) in enumerate(runs(-12.0, 12.5, doors)):
            b.block(f"rack-{wall}-{k}", (x0, y0, 0.0), (x1, y1, 2.2), "wood")
    for k, (x, y) in enumerate(((-3.0, -12.0), (-1.6, -12.0), (-2.3, -10.8), (-4.4, -12.6))):  # clear of the doorway
        b.block(f"barrel-{k}", (x - 0.5, y - 0.5, 0.0), (x + 0.5, y + 0.5, 1.1), "wood")
    # Loose bricks marked in chalk: stashes let into the walls between the racks.
    b.niches["w"] += niche_holes(b.room, "w", (-5.2, 6.8), (1.0,), (0.6, 0.5))
    b.niches["e"] += niche_holes(b.room, "e", (0.8, 4.0), (1.0,), (0.6, 0.5))
    b.lamp(0.0, -6.0, 5.0, 45.0)
    b.lamp(0.0, 6.0, 5.0, 45.0)


SMUGGLERS_CELLAR = Room(
    "smugglers-cellar", 14, 28, 4.5, rise=2.5, colours=with_(PARISH, wall=(0.55, 0.38, 0.3)),
    # door-2: the smugglers' tunnel up to the street, the way out; door-3: the culvert; door-4: the
    # wine passage (a squeeze).
    doors=[Door("door-0", "n"), Door("door-1", "s", 3.0), Door("door-2", "e", 9.0, joined=False), Door("door-3", "e", -6.0), Door("door-4", "w", 1.25, size=SQUEEZE)],
    parts=[smugglers_cellar],
    extract=(5.5, 9.0, 0.0),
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
    "explorers-camp", 18, 16, 6.0, colours={"wall": (0.5, 0.47, 0.42), "vault": (0.46, 0.43, 0.39), "floor": (0.38, 0.35, 0.31), "accent": (0.3, 0.4, 0.3)}, sets=RAW_ROCK,
    # door-2: the Explorers' crack, down to the Rat Warren.
    doors=[Door("door-0", "e"), Door("door-1", "w"), Door("door-2", "s", 4.0, size=SQUEEZE)],
    parts=[explorers_camp],
)


WELL_HOLE = (-7.0, -7.0, 7.0, 7.0)  # the shaft down the middle of all three (room space)
WELL = {"wall": (0.68, 0.64, 0.56), "vault": (0.62, 0.58, 0.5), "floor": (0.45, 0.42, 0.37)}


def well_lap(b, top=True, bottom=True):
    """One lap of the Bone Well's stair, DEPTH down round the inside of the shaft: four hanging
    flights, a landing at each corner. From the north-east corner at the top (level with the floor
    round the shaft above; a landing there when `top`), west, south, east and north again to the
    north-east corner at the bottom (a landing over the shaft below when `bottom`)."""
    n, rise, tread = 22, DEPTH / 4 / 22, 10.0 / 22
    for name, x, y, along, z in (("n", -5.0, 6.0, "e", 12.0), ("w", -6.0, -5.0, "n", 8.0), ("s", 5.0, -6.0, "w", 4.0), ("e", 6.0, 5.0, "s", 0.0)):
        b.stair(f"lap-{name}", x, y, along, 2.0, n, rise=rise, tread=tread, z0=z, solid=False)
    corners = [("nw", (-7.0, 5.0), 12.0), ("sw", (-7.0, -7.0), 8.0), ("se", (5.0, -7.0), 4.0)]
    if top:
        corners.append(("ne-top", (5.0, 5.0), DEPTH))
    if bottom:
        corners.append(("ne", (5.0, 5.0), 0.0))
    for name, (x, y), z in corners:
        b.block(f"landing-{name}", (x, y, z - 0.4), (x + 2.0, y + 2.0, z), "stone")


def bone_well_rim(b):
    """Depth 1: a floor round the top of the shaft; the stair goes down from its north-east corner."""
    b.room.holes.append(WELL_HOLE)
    b.block("angel", (-0.6, 8.4, 0.0), (0.6, 9.6, 3.2), "accent")
    b.lamp(0.0, 0.0, 7.0, 160.0)  # over the shaft


def bone_well_gallery(b):
    """Depth 2: the floor round the shaft a depth down, under the rim; the stair's first lap."""
    b.room.holes.append(WELL_HOLE)
    b.room.ceiling_holes.append(WELL_HOLE)
    well_lap(b)


def bone_well_floor(b):
    """Depth 3: the shaft's foot, its bones, and the stair's second lap."""
    b.room.ceiling_holes.append(WELL_HOLE)
    well_lap(b, top=False, bottom=False)
    b.block("bones", (-3.0, -3.0, 0.0), (3.0, 3.0, 1.2), "bone")


BONE_WELL_RIM = Room(
    "bone-well-rim", 20, 20, 6.0, rise=2.0, colours=WELL, sets=LIMESTONE,
    doors=[Door("door-0", "w", 8.0), Door("door-1", "e"), Door("door-2", "s", size=CRAWL)],  # door-2: the old drain, a crawl at its end
    parts=[bone_well_rim],
)

# The two under it are as tall as a depth, so each one's ceiling is the floor of the one above
# (whose collider it is: none here): the rim over the gallery over the floor.
BONE_WELL_GALLERY = Room(
    "bone-well-gallery", 20, 20, DEPTH, colours=WELL, sets=LIMESTONE,
    doors=[Door("door-0", "w"), Door("door-1", "n", 6.0)],
    parts=[bone_well_gallery], ceiling_solid=False, ceiling_shaft=0.0,
)

BONE_WELL_FLOOR = Room(
    "bone-well-floor", 20, 20, DEPTH, colours=WELL, sets=LIMESTONE,
    doors=[Door("door-0", "w", -4.0), Door("door-1", "s", 5.0, size=SQUEEZE)],  # door-1: the reliquary crack
    parts=[bone_well_floor], ceiling_solid=False, ceiling_shaft=0.0,
)


def explorers_crack(b):
    """A crack down from the Explorers' Camp: a ledge at the top, a drop (your own rope, on a
    piton) to a squeeze at its foot."""
    b.platform("ledge", (-2.5, 0.5, 0.0), (2.5, 2.5, DEPTH))


EXPLORERS_CRACK = Room(
    "explorers-crack", 5, 5, DEPTH + 3.0, colours={"wall": (0.45, 0.42, 0.37), "vault": (0.4, 0.37, 0.33), "floor": (0.36, 0.33, 0.29), "accent": (0.42, 0.39, 0.34)}, sets=RAW_ROCK,
    # The foot first: its spawns go there, not over the drop.
    doors=[Door("door-1", "w", -1.5, size=SQUEEZE), Door("door-0", "n", 0.0, z=DEPTH, size=SQUEEZE)],
    parts=[explorers_crack],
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
    "pump-room", 20, 22, 8.0, colours=with_(PARISH, wall=(0.48, 0.34, 0.28), metal=(0.32, 0.18, 0.1)), sets=CORRODED,
    doors=[Door("door-0", "s"), Door("door-1", "e", -3.0)],  # door-1: the culvert, flooded
    parts=[pump_room],
)


def survey_station(b):
    hw, hd = b.room.w / 2, b.room.d / 2
    for k, (x, y) in enumerate(((-4.0, 2.0), (0.0, 2.0), (4.0, 2.0), (-4.0, -3.0), (0.0, -3.0), (4.0, -3.0))):
        b.block(f"desk-{k}", (x - 1.0, y - 0.5, 0.0), (x + 1.0, y + 0.5, 0.8), "wood")
    for k, y in enumerate((-1.0, 1.5, 4.0, 6.5)):  # clear of the east doorway
        b.block(f"cabinet-{k}", (hw - 0.6, y, 0.0), (hw, y + 2.2, 1.6), "metal")
    # Maps pinned on every wall, clear of the doorways.
    for k, x in enumerate((-6.5, 2.5)):
        b.block(f"map-s-{k}", (x, -hd, 1.2), (x + 2.5, -hd + 0.05, 2.8), "accent", solid=False)
    for k, y in enumerate((-5.0, 0.0, 5.0)):
        b.block(f"map-w-{k}", (-hw, y, 1.2), (-hw + 0.05, y + 3.0, 2.8), "accent", solid=False)
    for x, y in ((-4.0, -2.0), (4.0, -2.0), (-4.0, 5.0), (4.0, 5.0)):
        b.lamp(x, y, 4.2, 70.0)


SURVEY_STATION = Room(
    "survey-station", 16, 18, 4.5, colours={"wall": (0.82, 0.8, 0.74), "vault": (0.8, 0.78, 0.72), "floor": (0.4, 0.36, 0.3), "accent": (0.85, 0.82, 0.68)}, sets=PLASTER,
    # door-0: the crack behind the Priests' Crypt (a squeeze).
    doors=[Door("door-0", "n", -2.0, size=SQUEEZE), Door("door-1", "e", -4.0), Door("door-2", "s")],
    parts=[survey_station],
)


# --------------------------------------------------------------------------------------------
# Depth 2: the Ossuary


def ossuary_hall(b):
    b.pillars("pillar", (-12.0, -6.0, 6.0, 12.0), (-6.0, 6.0), size=1.4, use="bone")
    for k, (x, y) in enumerate(((-9.0, -9.5), (9.0, 9.5), (-6.5, 9.5), (3.0, -9.5))):
        b.block(f"bones-{k}", (x - 1.5, y - 1.0, 0.0), (x + 1.5, y + 1.0, 1.0), "bone")
    for x in (-12.0, 0.0, 12.0):
        b.lamp(x, 0.0, 8.5, 70.0)  # a lamp line through it


OSSUARY_HALL = Room(
    "ossuary-hall", 36, 24, 9.0, rise=3.0, axis="x", colours=with_(OSSUARY, wall=(0.74, 0.7, 0.58)),
    # door-2: the Bearers' way (a road).
    doors=[Door("door-0", "e"), Door("door-1", "w"), Door("door-2", "n", size=ROAD), Door("door-3", "s")],
    parts=[ossuary_hall],
)


def burial_gallery(b):
    xs = [-16.5 + 3.0 * k for k in range(11) if abs(-16.5 + 3.0 * k + 1.1) > 2.5]
    for wall in ("n", "s"):
        doors = [(d.at, d.size[0]) for d in b.room.doors if d.wall == wall]
        b.niches[wall] += niche_holes(b.room, wall, clear_of(xs, doors, 2.2), (0.4, 1.3, 2.2, 3.1), (2.2, 0.7))
    b.lamp(-8.0, 0.0, 6.5, 35.0)
    b.lamp(8.0, 0.0, 6.5, 35.0)


BURIAL_GALLERY = Room(
    "burial-gallery", 36, 10, 6.0, rise=2.0, axis="x", colours=OSSUARY,
    # door-1: the rat runs (a crawl); door-2: the Mourners' passage.
    doors=[Door("door-0", "e"), Door("door-1", "w", size=CRAWL), Door("door-2", "s", 14.0)],
    parts=[burial_gallery],
)


def rat_warren(b):
    """Low tunnels chewed through soft rock: a crawl round a solid core, standing room at each end."""
    b.block("roof", (-6.0, -7.0, 0.9), (6.0, 7.0, 3.0), "wall")
    b.block("core", (-4.0, -3.5, 0.0), (4.0, 3.5, 0.9), "wall")
    for k, (x, y) in enumerate(((-8.0, 5.5), (8.0, -5.5), (0.0, 5.0))):
        b.block(f"nest-{k}", (x - 0.6, y - 0.6, 0.0), (x + 0.6, y + 0.6, 0.4), "accent", solid=False)


RAT_WARREN = Room(
    "rat-warren", 20, 14, 3.0, colours={"wall": (0.45, 0.4, 0.33), "vault": (0.42, 0.38, 0.31), "floor": (0.34, 0.3, 0.25), "accent": (0.3, 0.24, 0.18)}, sets=RAW_ROCK,
    # Every way in a crawl: the rat runs from the Burial Gallery (east) and to the Webbed Gallery
    # (north, under the roof), and the foot of the Explorers' crack (south, under the roof).
    doors=[Door("door-0", "e", size=CRAWL), Door("door-1", "n", size=CRAWL), Door("door-2", "s", 4.0, size=CRAWL)],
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
    # door-1: the rat runs (a crawl); door-2: the Sinkhole's lip.
    doors=[Door("door-0", "e"), Door("door-1", "s", size=CRAWL), Door("door-2", "w")],
    parts=[webbed_gallery],
)


SUNKEN_HOLE = (-1.0, -1.0, 1.0, 1.0)  # in the Sunken Ossuary's ceiling (room space)
CHUTE_HOLE = (-6.0, 2.0, -2.0, 6.0)  # in the Sorting Vault's ceiling: the Charnel House's chute (charnel_house.py's CHUTE)
SORTING_HOLE = (3.0, -5.0, 5.0, -3.0)  # in the Sorting Vault's floor, over it
SHAFT = 4.0  # m of rock between them


def sorting_vault(b):
    for k, (x, y, h) in enumerate(((-4.0, 4.0, 2.5), (-6.0, -4.0, 1.4), (5.0, 5.0, 1.2))):
        b.block(f"heap-{k}", (x - 2.0, y - 2.0, 0.0), (x + 2.0, y + 2.0, h), "bone")
    # Where the Bone Chute comes down from the Charnel House, over the tallest heap (a rope from
    # up there lands on it: charnel_house.py).
    b.room.ceiling_holes.append(CHUTE_HOLE)
    # A hole in the floor down a shaft to the Sunken Ossuary: your own rope down it, to its floor.
    x0, y0, x1, y1 = SORTING_HOLE
    b.pit("sunken", x0, y0, x1, y1, SHAFT, bottom=False)
    for k, (x, y) in enumerate(((7.0, -7.0), (-7.0, 7.5))):
        b.block(f"nest-{k}", (x - 0.6, y - 0.6, 0.0), (x + 0.6, y + 0.6, 0.4), "accent", solid=False)


def sunken_ossuary(b):
    b.room.ceiling_holes.append(SUNKEN_HOLE)
    for wall in ("e", "w"):
        b.niches[wall] += niche_holes(b.room, wall, (-5.0, -1.1, 2.8), (0.4, 1.3, 2.2), (2.2, 0.7))
    # Its sarcophagus is a lootable (LOOT).


SUNKEN_OSSUARY = Room(
    "sunken-ossuary", 14, 14, 5.0, colours=with_(OSSUARY, accent=(0.55, 0.5, 0.42)),
    doors=[],
    parts=[sunken_ossuary],
)

SORTING_VAULT = Room(
    "sorting-vault", 18, 18, 7.0, colours=with_(OSSUARY, wall=(0.5, 0.46, 0.4)),
    # door-0: the Bearers' way (a road); door-1: the cart way; door-2: on to the Stone Shaft.
    doors=[Door("door-0", "w", size=ROAD), Door("door-1", "s", -2.0), Door("door-2", "e")],
    parts=[sorting_vault],
)


def plague_pit(b):
    b.basin("pit", -5.0, -5.0, 5.0, 5.0, 2.5)
    # Steps down into it, along its west side.
    b.stair("steps", -3.5, 5.0 - 14 * 0.32, "n", 2.0, 14, rise=2.5 / 14, z0=-2.5)
    b.lamp(0.0, 8.0, 6.5, 35.0)


PLAGUE_PIT = Room(
    "plague-pit", 22, 22, 7.0, rise=2.0, colours={"wall": (0.86, 0.85, 0.8), "vault": (0.82, 0.81, 0.76), "floor": (0.55, 0.53, 0.48)}, sets={"wall": None, "vault": None, "floor": DIRT},  # lime-washed over the dead
    # door-0: the Bearers' way (a road); door-1: the cart way; door-2: the well gallery's passage.
    doors=[Door("door-0", "w", size=ROAD), Door("door-1", "n", -9.3), Door("door-2", "s", -9.0)],
    parts=[plague_pit],
)


def family_mausoleum(b):
    for k, x in enumerate((-4.0, 0.0, 4.0)):
        b.block(f"plinth-{k}", (x - 1.2, -4.0, 0.0), (x + 1.2, -0.5, 0.4), "accent")
    # Sarcophagi on the plinths, and the locked trunk: lootables (LOOT).
    # The iron gate across inside the entrance (locked, later): bars either side of its opening.
    hw, hd = b.room.w / 2, b.room.d / 2
    for x in [x * 0.25 for x in range(-27, 28) if abs(x * 0.25) > 1.5]:
        b.block(f"bar-{x:.2f}", (x - 0.02, hd - 2.5, 0.0), (x + 0.02, hd - 2.46, 3.5), "metal", solid=False)
    b.col("gate-w", (-hw, hd - 2.55, 0.0), (-1.5, hd - 2.4, 3.5))
    b.col("gate-e", (1.5, hd - 2.55, 0.0), (hw, hd - 2.4, 3.5))
    # The Mourners' stair: up the east wall to a landing in the south-east corner, and the family's
    # own way up into the churchyard there (door-2): depth 2's way out.
    b.stair("mourners", 6.2, -1.0, "s", 1.6, 15)
    b.platform("landing", (3.6, -hd, 0.0), (hw, -5.8, MOURNERS_Z))


MOURNERS_Z = 15 * 0.18  # the Mourners' stair's landing

FAMILY_MAUSOLEUM = Room(
    "family-mausoleum", 14, 18, 6.0, rise=3.0, colours={"wall": (0.8, 0.79, 0.76), "vault": (0.76, 0.75, 0.72), "floor": (0.5, 0.48, 0.45), "marble": (0.9, 0.9, 0.88)},
    doors=[Door("door-0", "n"), Door("door-1", "e", 4.0), Door("door-2", "s", 5.2, z=MOURNERS_Z, size=(2.0, 2.6), joined=False)],
    parts=[family_mausoleum],
    extract=(5.3, -8.0, MOURNERS_Z),
)


# --------------------------------------------------------------------------------------------
# Between depths 2 and 3


def sinkhole(b):
    hw = b.room.w / 2
    b.platform("ledge", (hw - 5.0, -b.room.d / 2, 0.0), (hw, b.room.d / 2, DEPTH))
    for k, (x, y, s, h) in enumerate(((-4.0, -5.0, 3.0, 2.0), (-6.0, 4.0, 2.5, 1.5), (1.0, 6.0, 2.0, 1.0))):
        b.block(f"rubble-{k}", (x - s, y - s, 0.0), (x + s, y + s, h), "accent")


SINKHOLE = Room(
    "sinkhole", 20, 20, 22.0, colours={"wall": (0.48, 0.44, 0.38), "vault": (0.44, 0.4, 0.35), "floor": (0.4, 0.36, 0.3), "accent": (0.45, 0.41, 0.35)},
    # door-1: the Carters' road (a road), at its foot.
    doors=[Door("door-0", "e", 0.0, z=DEPTH), Door("door-1", "s", size=ROAD)],
    parts=[sinkhole],
)


def broken_stair(b):
    """A quarry stair down from the top doorway that breaks off 6 m over the landing below: a drop
    from its broken end, for your own rope on a piton."""
    hw = b.room.w / 2
    b.platform("top", (-hw, -b.room.d / 2, 0.0), (-hw + 4.0, b.room.d / 2, DEPTH))
    risers = 56
    run = risers * 0.32
    head = -hw + 4.0
    foot = head + run
    b.stair("flight", foot, 0.0, "w", 4.0, risers, z0=DEPTH - risers * 0.18, solid=False)
    end_z = DEPTH - risers * 0.18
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


STONE_SHAFT = Room(
    "stone-shaft", 8, 8, 22.0, colours=QUARRY,
    # The foot first: its spawns go there, not off the landing over the drop.
    doors=[Door("door-1", "e"), Door("door-0", "w", 0.0, z=DEPTH)],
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
    # door-2: the Carters' road (a road).
    doors=[Door("door-0", "e", 5.0), Door("door-1", "n", -10.0), Door("door-2", "w", -5.0, size=ROAD), Door("door-3", "s", 15.0)],
    parts=[quarry_gallery],
)


def quarrymens_lodge(b):
    for k, y in enumerate((-1.5, 1.5)):
        b.block(f"bench-{k}", (-4.0, y - 0.25, 0.0), (4.0, y + 0.25, 0.45), "wood")
    b.block("table", (-4.0, -0.7, 0.0), (4.0, 0.7, 0.8), "wood")
    b.block("stove", (5.5, 4.0, 0.0), (7.0, 5.5, 1.2), "metal")
    # The tool chests are lootables (LOOT).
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
    "cistern", 26, 30, 8.0, rise=4.0, axis="x", colours=with_(QUARRY, wall=(0.52, 0.5, 0.46)), sets=WET_ROCK,
    # door-0: on to the walkway along its east end; door-1: the chapel steps, flooded.
    doors=[Door("door-0", "n", 11.5), Door("door-1", "w")],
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
    "drowned-chapel", 30, 16, 9.0, rise=4.0, axis="x", colours=QUARRY, sets=WET_ROCK,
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

    b.lamp(4.5, 4.5, 3.5, 70.0)  # a work lamp


HOIST_SHAFT = Room(
    "hoist-shaft", 12, 12, 12.0, colours=QUARRY, sets=CORRODED,
    # door-1: the old haul road (a road).
    doors=[Door("door-0", "w"), Door("door-1", "n", size=ROAD)],
    parts=[hoist_shaft],
)


def saints_crypt(b):
    hw = b.room.w / 2
    b.platform("reliquary", (hw - 3.0, -3.0, 0.0), (hw, 3.0, 1.0), "silver")
    # The reliquary alcove on it is a lootable (LOOT).
    for k, (x, y) in enumerate(((-5.0, -4.5), (0.0, -4.5), (-5.0, 4.5), (0.0, 4.5))):
        b.block(f"tomb-{k}", (x - 1.0, y - 1.8, 0.0), (x + 1.0, y + 1.8, 0.9), "accent")
    for x, y in ((hw - 3.4, -2.6), (hw - 3.4, 2.6), (-8.0, 0.0)):
        b.lamp(x, y, 0.6, 8.0, colour=(1.0, 0.72, 0.4), size=0.08, cage=False)  # votive candles


SAINTS_CRYPT = Room(
    "saints-crypt", 22, 16, 6.0, rise=3.0, axis="x", colours=with_(QUARRY, silver=(0.8, 0.8, 0.82)), sets=LIMESTONE,
    # door-1: the reliquary crack, to the Bone Well's floor (a squeeze).
    doors=[Door("door-0", "w"), Door("door-1", "n", -6.0, size=SQUEEZE)],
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
    # door-1: the old haul road (a road).
    doors=[Door("door-0", "w"), Door("door-1", "s", -12.0, size=ROAD)],
    parts=[lower_chapel],
)


# --------------------------------------------------------------------------------------------
# Junctions: where passages meet, a T or a crossing. Dark, and nobody starts in one. Their
# doorways by wall: door-0 north, door-1 east, door-2 south, door-3 west.

JUNCTION = {"n": "door-0", "e": "door-1", "s": "door-2", "w": "door-3"}


def junction(name, colours, **walls):
    """A 6 m square room, a doorway in the middle of each wall given (wall=size)."""
    return Room(name, 6, 6, 4.5, rise=0.8, colours=colours, doors=[Door(JUNCTION[w], w, size=size) for w, size in walls.items()], spawns=False)


JUNCTIONS = [
    junction("pump-lane-cross", PARISH, n=DOOR, e=DOOR, s=DOOR, w=DOOR),
    junction("bearers-tee", PARISH, n=DOOR, e=SQUEEZE, w=DOOR),
    junction("culvert-tee", with_(PARISH, wall=(0.48, 0.34, 0.28)), n=DOOR, s=DOOR, w=DOOR),
    junction("lamplighters-cross", PARISH, n=DOOR, e=DOOR, s=DOOR, w=DOOR),
    junction("mourners-tee", OSSUARY, n=DOOR, s=DOOR, w=DOOR),
    junction("bearers-cross", OSSUARY, n=ROAD, e=ROAD, s=ROAD, w=DOOR),
    junction("carters-tee", QUARRY, e=ROAD, s=DOOR, w=ROAD),
]

ROOMS = {
    r.name: r
    for r in (
        SMUGGLERS_CELLAR, EXPLORERS_CAMP, BONE_WELL_RIM, PUMP_ROOM, SURVEY_STATION,
        BONE_WELL_GALLERY, EXPLORERS_CRACK,
        OSSUARY_HALL, BURIAL_GALLERY, RAT_WARREN, WEBBED_GALLERY, SORTING_VAULT, SUNKEN_OSSUARY,
        PLAGUE_PIT, FAMILY_MAUSOLEUM,
        SINKHOLE, BROKEN_STAIR, STONE_SHAFT, BONE_WELL_FLOOR,
        QUARRY_GALLERY, QUARRYMENS_LODGE, CISTERN, DROWNED_CHAPEL, HOIST_SHAFT, SAINTS_CRYPT, LOWER_CHAPEL,
        *JUNCTIONS,
    )
}


# Each room's lootables (`Room.loot`, greybox.Builder.loot): against a wall, (kind, wall, along
# it), slid along to the nearest place clear of the rest; or (kind, (x, y, z), facing), just
# there. What they hold is the game's (src/lib/content/lootables.ts), by their kind and the room's.
SUNK = 3.0  # the Cistern's floor under its water
LOOT = {
    # Depth 1.
    "smugglers-cellar": [("stash", "w", -2.0), ("stash", "e", 3.0), ("stash", "s", -4.0), ("crate", "n", 4.0), ("crate", "s", 5.0), ("trunk", "n", -4.0)],
    "pump-room": [("locker", "w", -6.0), ("locker", "w", -8.5), ("toolChest", "e", -8.0), ("crate", "s", 6.0), ("satchel", (0.0, 6.0, -1.2), (0, 1))],
    "survey-station": [("cache", "w", 2.0), ("cache", "e", 4.0), ("locker", "n", 4.0), ("crate", "s", 5.0)],
    "explorers-camp": [("corpse", "n", -4.0), ("corpse", "s", -5.0), ("crate", "w", 4.0), ("cache", "n", 5.0)],
    "bone-well-rim": [("bonePile", "n", -5.0), ("bonePile", "s", 5.0), ("offeringBox", "n", 3.0)],
    # Depth 2.
    "bone-well-gallery": [("bonePile", "w", -6.0), ("niche", "n", -3.0)],
    "explorers-crack": [("cache", "s", 1.0)],
    "ossuary-hall": [("niche", "n", -10.0), ("niche", "n", 10.0), ("niche", "s", -10.0), ("niche", "s", 10.0), ("niche", "n", -15.0), ("niche", "s", 15.0), ("bonePile", "e", 6.0), ("bonePile", "w", -6.0), ("offeringBox", "n", 5.0)],
    "sorting-vault": [("ratNest", "n", -2.0), ("ratNest", "s", 6.0), ("bonePile", "e", 5.0), ("bonePile", "w", 6.0)],
    "burial-gallery": [("niche", "n", x) for x in (-14.0, -10.0, -6.0, -2.0, 2.0, 6.0, 10.0, 14.0)] + [("niche", "s", x) for x in (-12.0, -6.0, 0.0, 6.0)],
    "family-mausoleum": [("sarcophagus", (x, -2.25, 0.4), (0, 1)) for x in (-4.0, 0.0, 4.0)] + [("trunk", "s", 0.0), ("offeringBox", "n", 4.0)],
    "plague-pit": [("bonePile", "n", 4.0), ("bonePile", "e", 4.0), ("bonePile", "w", 6.0), ("corpse", "s", 4.0)],
    "webbed-gallery": [("cocoon", "n", -8.0), ("cocoon", "n", 6.0), ("cocoon", "s", 8.0), ("niche", "s", -10.0)],
    "rat-warren": [("ratNest", "n", 5.0), ("ratNest", "s", -5.0), ("ratNest", "e", 4.0), ("ratNest", "w", -3.0)],
    "sunken-ossuary": [("sarcophagus", (0.0, 4.5, 0.0), (0, -1)), ("niche", "e", 2.0), ("niche", "w", -3.0)],
    # Depth 3.
    "sinkhole": [("corpse", "s", -5.0), ("crate", "w", 4.0)],
    "broken-stair": [("corpse", "e", 2.5)],
    "stone-shaft": [("toolChest", "n", 1.0)],
    "bone-well-floor": [("bonePile", "n", -5.0), ("bonePile", "s", -6.0), ("niche", "e", 6.0)],
    "quarry-gallery": [("toolChest", "n", 6.0), ("crate", "w", 10.0), ("corpse", "s", -10.0), ("crate", "e", -10.0), ("locker", "n", -6.0)],
    "quarrymens-lodge": [("toolChest", "n", -5.5), ("toolChest", "n", -3.5), ("locker", "w", -4.0), ("crate", "e", -4.0)],
    "cistern": [("satchel", (x, y, -SUNK), (0, 1)) for x, y in ((-5.0, -6.0), (4.0, 3.0), (0.0, 10.0))] + [("crate", "w", 6.0)],
    "drowned-chapel": [("satchel", (-6.0, 0.0, -1.6), (1, 0)), ("satchel", (2.0, -4.0, -1.6), (1, 0)), ("offeringBox", "e", -5.0), ("font", (13.0, 4.0, 0.0), (-1, 0))],
    "hoist-shaft": [("crate", "s", 3.0), ("locker", "e", -3.0)],
    "saints-crypt": [("alcove", (10.75, 0.0, 1.0), (-1, 0)), ("niche", "n", 4.0), ("niche", "s", -4.0), ("offeringBox", "w", -5.0)],
    "lower-chapel": [("offeringBox", "w", 5.0), ("niche", "n", 8.0), ("niche", "s", 8.0), ("corpse", "e", 0.0)],
}
for _name, _specs in LOOT.items():
    ROOMS[_name].loot = _specs


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if len(args) < 2 or args[0] != "build":
        raise SystemExit("catalogue.py -- build <room|all> [--force]")
    import bpy

    import common
    import greybox
    import probes
    from common import kit

    from layout import DEPTHS  # each room's depth, for its materials (imported late: it imports this)

    names = list(ROOMS) if args[1] == "all" else [args[1]]
    for name in names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        print(name)
        ROOMS[name].depth = DEPTHS[name]
        greybox.build_room(ROOMS[name], common, kit, probes, force="--force" in args)


if __name__ == "__main__":
    main()
