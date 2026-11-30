"""The Under-Parish's layout (docs/dev/fixed-map.md#the-layout): where every room stands, its depth, and
the passages between them.

The map has three depths, and every room and passage is on one of them (DEPTHS, and a passage on
the depth of the rooms it joins): that, not height, is the depth a player is on. Depths change
only in the rooms built to go down: the Bone Well (three rooms stacked, one a depth), the
Explorers' crack, the Bone Chute (a rope down the Charnel House's chute), the Sinkhole, the Broken
Stair and the Stone Shaft. Each of those belongs to the depth at its foot.

A passage runs from a doorway to a doorway (or to a dead end) by its corners, square out of each
doorway; its floor slopes evenly from one doorway's height to the other's (a corner given a third
value, a dip, goes that far under it: a flooded passage's water stands over its lowest floor). It
is one kind (KINDS: a hall, a road, a squeeze, a crawl, flooded, a ledge), or changes kind at a
corner: a kind's name in the corners starts it there, the two joined by a doorway the smaller's
size. Built as tunnels (tunnels.py), each kind a cross-section.

    blender -b --factory-startup -P scripts/blender/map/layout.py -- plan      # check it, print it
    blender -b art/blender/maps/first_step.blend -P scripts/blender/map/layout.py -- layout

`layout` places the rooms in the assembly (catalogue.py's rooms built first), draws the passages,
builds them (first_step.py --tunnels) and writes the manifest. Then `pnpm asset:rooms`.
"""

import math
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from catalogue import ROOMS, SHAFT, SORTING_HOLE, SUNKEN_HOLE, SUNKEN_OSSUARY  # noqa: E402
from greybox import CRAWL, DOOR, ROAD, SQUEEZE  # noqa: E402

# Passages by kind: their cross-section (tunnels.Spec) and the doorway that fits it.
KINDS = {
    "hall": {"width": 3.2, "spring": 3.0, "rise": 1.0, "door": DOOR},
    "road": {"width": 5.0, "spring": 4.0, "rise": 1.5, "door": ROAD},  # a quarry road, a processional way
    "squeeze": {"width": 1.4, "spring": 2.2, "rise": 0.3, "door": SQUEEZE},  # a crack
    "crawl": {"width": 1.6, "spring": 1.0, "rise": 0.15, "door": CRAWL},  # a low culvert, a burrow: too low to crouch
    "flooded": {"width": 3.2, "spring": 3.0, "rise": 1.0, "door": DOOR},  # water standing in it
    "ledge": {"width": 3.2, "spring": 3.0, "rise": 1.0, "door": DOOR},  # a gallery, a rock shelf (a hall, for now)
}

# The first five rooms and their tunnels (each its own script: sewer.py, parish_walk.py, ...): where
# they are is the assembly's, and the doorways the layout joins on them (each's far side, map
# space; the way out of its room; its size).
FIXED = ("sewer", "parish-walk", "charnel-house", "priests-crypt", "vestry", "tunnel-0", "tunnel-1", "tunnel-2", "tunnel-3")
ANCHORS = {
    "charnel-house/door-2": ((53.7, -94.36, -6.64), (0, 1), DOOR),
    "charnel-house/door-3": ((53.7, -127.56, -6.64), (0, -1), DOOR),
    "vestry/door-2": ((13.5, -180.8, -8.8), (0, -1), DOOR),
    "vestry/door-3": ((27.1, -167.1, -8.8), (1, 0), DOOR),
    "vestry/door-4": ((9.9, -168.2, -8.8), (-1, 0), DOOR),
    "priests-crypt/door-1": ((-7.5, -121.36, -6.64), (0, -1), DOOR),
    "priests-crypt/door-2": ((-33.7, -121.36, -6.64), (0, -1), SQUEEZE),
}
# What they take up, roughly: (lo, hi), map space.
TAKEN = [
    ((-29.0, -26.5, -4.5), (29.0, 4.5, 8.5)),  # the Sewer
    ((13.0, -79.0, -5.6), (20.5, -25.5, 0.1)),  # tunnel-0
    ((4.9, -146.0, -9.2), (32.1, -78.0, 5.2)),  # the Parish Walk
    ((32.0, -112.6, -6.7), (42.2, -109.3, -2.6)),  # tunnel-1
    ((42.1, -127.6, -12.7), (65.3, -94.3, 5.3)),  # the Charnel House
    ((-5.2, -112.6, -6.7), (4.9, -109.3, -2.6)),  # tunnel-2
    ((-38.3, -121.4, -8.1), (-5.1, -100.5, 3.9)),  # the Priests' Crypt
    ((16.6, -156.2, -8.9), (20.4, -145.6, -3.5)),  # tunnel-3
    ((9.9, -180.8, -9.1), (27.1, -155.6, -0.9)),  # the Vestry
]

# Where each of catalogue.py's rooms stands (its floor's middle, map space: Blender axes), and its
# depth. By depth, zone by zone (the layout sketch, docs/dev/fixed-map.md#the-layout).
SUNKEN = (52.7 + (SORTING_HOLE[0] + SORTING_HOLE[2]) / 2 - (SUNKEN_HOLE[0] + SUNKEN_HOLE[2]) / 2,
          -124.96 + (SORTING_HOLE[1] + SORTING_HOLE[3]) / 2 - (SUNKEN_HOLE[1] + SUNKEN_HOLE[3]) / 2,
          -20.24 - SHAFT - SUNKEN_OSSUARY.h)
PLACES = {
    # Depth 1, the Parish. The Parish proper is the first five; the Works (the pumps and cellars,
    # off Pump Lane); the Edge (the survey, the camp and the Bone Well's rim, off Lamplighters' Cross).
    "pump-lane-cross": ((78.0, -86.0, -6.64), 1),
    "pump-room": ((78.0, -66.0, -6.64), 1),
    "smugglers-cellar": ((90.0, -150.0, -8.8), 1),
    "culvert-tee": ((106.0, -156.0, -8.8), 1),
    "bearers-tee": ((53.7, -148.75, -7.6), 1),
    "lamplighters-cross": ((13.5, -192.0, -9.0), 1),
    "survey-station": ((-40.0, -160.0, -8.0), 1),
    "explorers-camp": ((-15.0, -212.0, -9.5), 1),
    "bone-well-rim": ((45.0, -200.0, -9.0), 1),
    # Depth 2, the Ossuary. The Arranged Dead round the Bone Well; the Tipped Dead under the
    # Charnel House (where its chute comes down); the Abandoned, west.
    "bone-well-gallery": ((45.0, -200.0, -25.0), 2),
    "explorers-crack": ((-11.0, -229.0, -25.5), 2),
    "ossuary-hall": ((5.0, -200.0, -25.0), 2),
    "burial-gallery": ((-37.0, -200.0, -25.0), 2),
    "mourners-tee": ((5.0, -222.0, -25.0), 2),
    "family-mausoleum": ((5.0, -240.0, -25.5), 2),
    "bearers-cross": ((5.0, -160.0, -24.5), 2),
    "sorting-vault": ((52.7, -124.96, -20.24), 2),  # under the Charnel House's chute
    "sunken-ossuary": (SUNKEN, 2),  # under the Sorting Vault's floor hole
    "plague-pit": ((60.0, -160.0, -22.5), 2),
    "webbed-gallery": ((-75.0, -160.0, -25.0), 2),
    "rat-warren": ((-75.0, -185.0, -25.5), 2),
    # Depth 3, the Quarries and the water. The ways down arrive here.
    "sinkhole": ((-104.0, -160.0, -41.0), 3),
    "broken-stair": ((31.2, -236.0, -41.5), 3),
    "stone-shaft": ((69.9, -124.96, -36.24), 3),
    "bone-well-floor": ((45.0, -200.0, -41.0), 3),
    "quarry-gallery": ((5.0, -175.0, -41.0), 3),
    "quarrymens-lodge": ((-5.0, -142.0, -41.0), 3),
    "hoist-shaft": ((38.0, -170.0, -41.0), 3),
    "carters-tee": ((-48.5, -180.0, -41.0), 3),
    "cistern": ((-60.0, -215.0, -41.0), 3),
    "drowned-chapel": ((-95.0, -215.0, -41.0), 3),
    "saints-crypt": ((62.0, -236.0, -41.5), 3),
    "lower-chapel": ((96.5, -124.96, -36.5), 3),
}
DEPTHS = {**{name: 1 for name in FIXED}, **{name: depth for name, (_, depth) in PLACES.items()}}
# The ways down whose tops a passage from the depth above comes to (on that depth: the way down
# is on the one at its foot).
WAYS_DOWN = {"explorers-crack", "sinkhole", "broken-stair", "stone-shaft"}
# Rooms built one on another: their boxes meet.
STACKED = [{"bone-well-rim", "bone-well-gallery"}, {"bone-well-gallery", "bone-well-floor"}]


class Passage:
    def __init__(self, name, kind, start, corners, end, flood=None):
        self.name, self.kind, self.start, self.corners, self.end, self.flood = name, kind, start, corners, end, flood


P = Passage
PASSAGES = [
    # Depth 1. The Parish proper and the Works: Pump Lane (the major way, a crossing) and the wine
    # passage (the minor, a squeeze); the culvert between the Works' two rooms, flooded.
    P("pump-lane", "hall", "charnel-house/door-2", [(53.7, -86.0)], "pump-lane-cross/door-3"),
    P("pump-lane-north", "hall", "pump-lane-cross/door-0", [], "pump-room/door-0"),
    P("pump-lane-south", "hall", "pump-lane-cross/door-2", [(78.0, -128.0), (90.0, -128.0)], "smugglers-cellar/door-0"),
    P("outfall", "hall", "pump-lane-cross/door-1", [(88.6, -86.0)], None),  # a dead end: the chalked stash
    P("pump-culvert", "flooded", "pump-room/door-1", [(106.0, -69.0), (106.0, -80.0), (106.0, -86.0, -1.0), (106.0, -134.0, -1.0), (106.0, -140.0)], "culvert-tee/door-0", flood=0.8),
    P("culvert-cellar", "hall", "culvert-tee/door-3", [], "smugglers-cellar/door-3"),
    # The Parish proper within: the Bearers' passage (a T, the wine passage off it) and the
    # processional way, round from the Charnel House and the Crypt to the Vestry.
    P("bearers-passage", "hall", "charnel-house/door-3", [], "bearers-tee/door-0"),
    P("bearers-passage-west", "hall", "bearers-tee/door-3", [(40.0, -148.75), (40.0, -167.1)], "vestry/door-3"),
    P("wine-passage", "squeeze", "bearers-tee/door-1", [], "smugglers-cellar/door-4"),
    P("processional", "road", "priests-crypt/door-1", [(-7.5, -168.2)], "vestry/door-4"),
    # The Parish proper and the Edge: Lamplighters' Cross (the major way) and the crack behind the
    # crypt (the minor).
    P("lamplighters-north", "hall", "vestry/door-2", [], "lamplighters-cross/door-0"),
    P("lamplighters-west", "hall", "lamplighters-cross/door-3", [(-20.0, -192.0), (-20.0, -164.0)], "survey-station/door-1"),
    P("lamplighters-south", "hall", "lamplighters-cross/door-2", [(13.5, -212.0)], "explorers-camp/door-0"),
    P("lamplighters-east", "hall", "lamplighters-cross/door-1", [], "bone-well-rim/door-0"),
    P("crypt-crack", "squeeze", "priests-crypt/door-2", [(-33.7, -132.0), (-42.0, -132.0)], "survey-station/door-0"),
    P("inspectors", "hall", "survey-station/door-2", [(-40.0, -212.0)], "explorers-camp/door-1"),
    # The Works and the Edge: the smugglers' run (the major way) and the old drain off the culvert
    # (the minor: a crawl at its end).
    P("smugglers-run", "hall", "smugglers-cellar/door-1", [(93.0, -200.0)], "bone-well-rim/door-1"),
    P("old-drain", "hall", "culvert-tee/door-2", [(106.0, -218.0), (60.0, -218.0), "crawl", (45.0, -218.0)], "bone-well-rim/door-2"),
    # Down: the Explorers' crack, from the camp.
    P("crack-head", "squeeze", "explorers-camp/door-2", [], "explorers-crack/door-0"),
    # Depth 2. The Arranged Dead: the overlook on to the Bone Well, the Mourners' passage (a T).
    P("overlook", "ledge", "ossuary-hall/door-0", [], "bone-well-gallery/door-0"),
    P("gallery-door", "hall", "ossuary-hall/door-1", [], "burial-gallery/door-0"),
    P("mourners", "hall", "ossuary-hall/door-3", [], "mourners-tee/door-0"),
    P("mourners-south", "hall", "mourners-tee/door-2", [], "family-mausoleum/door-0"),
    P("mourners-west", "hall", "mourners-tee/door-3", [(-23.0, -222.0)], "burial-gallery/door-2"),
    # The Arranged and the Tipped Dead: the Bearers' way (the major, a road, through a crossing)
    # and the well gallery's passage (the minor); the cart way between the Tipped Dead's rooms.
    P("bearers-way", "road", "ossuary-hall/door-2", [], "bearers-cross/door-2"),
    P("bearers-way-north", "road", "bearers-cross/door-0", [(5.0, -124.96)], "sorting-vault/door-0"),
    P("bearers-way-east", "road", "bearers-cross/door-1", [], "plague-pit/door-0"),
    P("well-gallery-passage", "hall", "bone-well-gallery/door-1", [], "plague-pit/door-2"),
    P("cart-way", "hall", "sorting-vault/door-1", [], "plague-pit/door-1"),
    # The Arranged Dead and the Abandoned: the rat runs (the major, a crawl) and the Bearers' way
    # west (the minor); the rat runs on to the Webbed Gallery; the Explorers' crack's foot.
    P("rat-runs", "crawl", "burial-gallery/door-1", [(-60.0, -200.0), (-60.0, -185.0)], "rat-warren/door-0"),
    P("bearers-way-west", "hall", "bearers-cross/door-3", [], "webbed-gallery/door-0"),
    P("rat-runs-west", "crawl", "rat-warren/door-1", [], "webbed-gallery/door-1"),
    # Out of the crack a squeeze, then a hall across to the Rat Warren, and a crawl into it at the end.
    P("crack-foot", "squeeze", "explorers-crack/door-1", [(-22.0, -230.5), "hall", (-36.0, -227.0), (-46.0, -221.0), (-56.0, -215.0), (-64.0, -209.0), (-71.0, -204.0), (-71.0, -198.0), "crawl"], "rat-warren/door-2"),
    # Down: the Sinkhole, the Broken Stair, the Stone Shaft (and the Bone Well, its own way).
    P("sinkhole-lip", "ledge", "webbed-gallery/door-2", [], "sinkhole/door-0"),
    P("stair-head", "hall", "family-mausoleum/door-1", [], "broken-stair/door-0"),
    P("winch-door", "hall", "sorting-vault/door-2", [], "stone-shaft/door-0"),
    # Depth 3. The Carters' road from the Sinkhole to the Quarry Gallery, a T off it to the water.
    P("carters-road", "road", "sinkhole/door-1", [(-104.0, -180.0)], "carters-tee/door-3"),
    P("carters-road-east", "road", "carters-tee/door-1", [], "quarry-gallery/door-2"),
    P("aqueduct", "hall", "carters-tee/door-2", [], "cistern/door-0"),
    P("chapel-steps", "flooded", "cistern/door-1", [], "drowned-chapel/door-0", flood=0.5),
    P("lodge-door", "hall", "quarry-gallery/door-1", [], "quarrymens-lodge/door-0"),
    P("hoist-door", "hall", "quarry-gallery/door-0", [], "hoist-shaft/door-0"),
    P("well-foot", "hall", "bone-well-floor/door-0", [(20.0, -204.0)], "quarry-gallery/door-3"),
    P("stair-foot", "hall", "broken-stair/door-1", [], "saints-crypt/door-0"),
    P("reliquary-crack", "squeeze", "saints-crypt/door-1", [(56.0, -216.0), (50.0, -216.0)], "bone-well-floor/door-1"),
    P("shaft-foot", "hall", "stone-shaft/door-1", [], "lower-chapel/door-0"),
    P("haul-road", "road", "lower-chapel/door-1", [(84.5, -150.0), (38.0, -150.0)], "hoist-shaft/door-1"),
]


def doorway(ref):
    """A doorway's far side (map space), the way out of its room, its size, and its room's depth."""
    if ref in ANCHORS:
        at, out, size = ANCHORS[ref]
        return at, out, size, DEPTHS[ref.split("/")[0]]
    room, door = ref.split("/")
    (lx, ly, lz), out = ROOMS[room].far(door)
    (x, y, z), depth = PLACES[room]
    return (x + lx, y + ly, z + lz), out, ROOMS[room].door(door).size, depth


def tunnels():
    """Each passage as the tunnels it is built of: (name, points, props, depth)."""
    out = []
    for p in PASSAGES:
        start, way, start_size, depth = doorway(p.start)
        if p.end:
            end, back, end_size, end_depth = doorway(p.end)
            if end_depth != depth:
                # Only on to the top of a way down, from the depth above it: on that depth.
                deeper = p.end if end_depth > depth else p.start
                if abs(end_depth - depth) != 1 or deeper.split("/")[0] not in WAYS_DOWN or ROOMS[deeper.split("/")[0]].door(deeper.split("/")[1]).z <= 0:
                    raise SystemExit(f"{p.name}: joins depth {depth} to depth {end_depth}; a passage keeps to one")
                depth = min(depth, end_depth)
        # Its points and where the kind changes: (x, y, dip); a kind's name starts it at the corner before.
        pts, kinds = [(start[0], start[1], 0.0)], [(0, p.kind)]
        for c in p.corners:
            if isinstance(c, str):
                kinds.append((len(pts) - 1, c))
            else:
                pts.append((c[0], c[1], c[2] if len(c) > 2 else 0.0))
        if p.end:
            pts.append((end[0], end[1], 0.0))
        z1 = end[2] if p.end else start[2]
        lengths = [0.0]
        for a, b in zip(pts, pts[1:]):
            lengths.append(lengths[-1] + math.dist(a[:2], b[:2]))
        total = lengths[-1]
        if total < 1e-6:
            raise SystemExit(f"{p.name}: no length")
        points = [(x, y, start[2] + (z1 - start[2]) * s / total + dip) for (x, y, dip), s in zip(pts, lengths)]
        # Square out of each doorway (and into the far one).
        first = (points[1][0] - points[0][0], points[1][1] - points[0][1])
        if not _along(first, way):
            raise SystemExit(f"{p.name}: doesn't leave {p.start} square ({first} against {way})")
        if p.end:
            last = (points[-1][0] - points[-2][0], points[-1][1] - points[-2][1])
            if not _along(last, (-back[0], -back[1])):
                raise SystemExit(f"{p.name}: doesn't come into {p.end} square ({last} against {back})")
        kinds.append((len(points) - 1, None))
        links = [(kinds[k][1], kinds[k][0], kinds[k + 1][0]) for k in range(len(kinds) - 1)]
        for k, (kind, i0, i1) in enumerate(links):
            spec = KINDS[kind]
            joint = lambda other: tuple(min(a, b) for a, b in zip(spec["door"], KINDS[other]["door"]))  # noqa: E731
            start_door = start_size if k == 0 else joint(links[k - 1][0])
            end_door = (end_size if p.end else None) if k == len(links) - 1 else joint(links[k + 1][0])
            props = {"width": spec["width"], "spring": spec["spring"], "rise": spec["rise"], "depth": depth}
            for which, size in (("start", start_door), ("end", end_door)):
                if size:
                    if size[0] > spec["width"] - 0.1 or size[1] > spec["spring"]:
                        raise SystemExit(f"{p.name}: a {size} doorway doesn't fit a {kind}")
                    props[f"{which}_door_width"], props[f"{which}_door_height"] = size
            seg = points[i0 : i1 + 1]
            if p.flood is not None:
                props["water"] = min(z for _, _, z in points) + p.flood
            name = "tunnel-" + p.name + (f"-{k}" if len(links) > 1 else "")
            out.append((name, seg, props, depth))
    return out


def _along(d, way):
    n = math.hypot(*d)
    return n > 1e-6 and abs(d[0] / n - way[0]) < 1e-6 and abs(d[1] / n - way[1]) < 1e-6


def _box(room, at):
    lo, hi = ROOMS[room].bounds()
    return tuple(lo[i] + at[i] for i in range(3)), tuple(hi[i] + at[i] for i in range(3))


def _overlap(a, b):
    return all(a[0][i] < b[1][i] - 1e-6 and b[0][i] < a[1][i] - 1e-6 for i in range(3))


def check(built):
    """Nothing overlaps anything: rooms (but those stacked), tunnels (each stretch's box, 0.4 m off
    each end, so those meeting at a doorway don't count) and the first five."""
    boxes = [(f"fixed-{k}", b) for k, b in enumerate(TAKEN)]
    boxes += [(room, _box(room, at)) for room, (at, _) in PLACES.items()]
    for name, pts, props, _ in built:
        half = props["width"] / 2 + 0.5
        top = props["spring"] + props["rise"] + 0.4
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            dx, dy = b[0] - a[0], b[1] - a[1]
            n = math.hypot(dx, dy)
            ux, uy = dx / n, dy / n
            a2 = (a[0] + ux * 0.4, a[1] + uy * 0.4)
            b2 = (b[0] - ux * 0.4, b[1] - uy * 0.4)
            lo = (min(a2[0], b2[0]) - half * abs(uy), min(a2[1], b2[1]) - half * abs(ux), min(a[2], b[2]) - 0.5)
            hi = (max(a2[0], b2[0]) + half * abs(uy), max(a2[1], b2[1]) + half * abs(ux), max(a[2], b[2]) + top)
            boxes.append((f"{name}#{i}", (lo, hi)))
            if abs(b[2] - a[2]) / n > 0.25:
                raise SystemExit(f"{name}: stretch {i} is too steep ({abs(b[2] - a[2]) / n:.2f})")
    def passage(name):
        """A tunnel's passage: its kinds' tunnels (tunnel-old-drain-0, -1) meet end to end."""
        base = name.split("#")[0]
        return re.sub(r"-\d+$", "", base) if base.startswith("tunnel-") else base

    clashes = []
    for i, (na, a) in enumerate(boxes):
        for nb, b in boxes[i + 1 :]:
            if passage(na) == passage(nb) or {na, nb} in STACKED or (na.startswith("fixed-") and nb.startswith("fixed-")):
                continue
            if _overlap(a, b):
                clashes.append((na, nb))
    if clashes:
        raise SystemExit("Overlapping:\n" + "\n".join(f"  {a} / {b}" for a, b in clashes))


def plan():
    built = tunnels()
    check(built)
    return built


def layout():
    import bpy

    import first_step

    built = plan()
    keep = set(FIXED) | set(PLACES) | {name for name, *_ in built}
    for obj in list(first_step.collection("rooms").objects):
        if obj.name.removeprefix("room-") not in keep:
            print(f"  away: {obj.name}")
            bpy.data.objects.remove(obj, do_unlink=True)
    for name in FIXED:
        obj = bpy.data.objects.get("room-" + name)
        if obj:
            obj["depth"] = 1
        curve = bpy.data.objects.get(name)
        if curve and curve.type == "CURVE":
            curve["depth"] = 1
    for room, (at, depth) in PLACES.items():
        obj = first_step.link_room(room, at, 0, depth)
        obj.location = at
    for obj in list(first_step.collection("tunnels").objects):
        if obj.name not in keep:
            bpy.data.objects.remove(obj, do_unlink=True)
    for name, pts, props, _ in built:
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)
        first_step.draw_tunnel(name, pts, props)
    first_step.save()
    first_step.build_tunnels()
    first_step.write_manifest()


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if args[:1] == ["layout"]:
        layout()
    elif args[:1] == ["plan"]:
        built = plan()
        for name, pts, props, depth in built:
            length = sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))
            print(f"  {name}: depth {depth}, {length:.0f} m, {pts[0][2]:.2f} to {pts[-1][2]:.2f}")
        print(f"  {len(PLACES)} rooms placed, {len(built)} tunnels, nothing overlapping")
    else:
        raise SystemExit("layout.py -- plan | layout")


if __name__ == "__main__":
    main()
