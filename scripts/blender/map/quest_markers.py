"""The quests' markers in the rooms (docs/dev/quests.md#what-quests-open): what Fontaine's quests
lock, open and need, added to each room's .blend (art/blender/rooms) and exported. Headless:

    blender -b art/blender/rooms/<room>.blend -P scripts/blender/map/quest_markers.py

Each room's markers here replace any of the same name already in it, so it can be run again after
a change. Positions are in the room's own space (Blender axes: +Y north, +Z up), from its build
script (catalogue.py, charnel_house.py).

- family-mausoleum: its door (the Mourners' side, north), locked with the Mausoleum key that The
  Family's Request gives.
- saints-crypt: a rockfall in the reliquary crack's doorway (north, toward the Bone Well's floor),
  broken by a pickaxe or a charge (What They Took).
- charnel-house: a rope down the Bone Chute, there once The Walls of Bone is done (quest.bone-chute).
- hoist-shaft: its winch's way out, there once The Carters' Road is done (quest.hoist-shaft).
- rite sites (docs/dev/rite.md#rite-sites): the Vestry, the Drowned Chapel, the Saints' Crypt and
  the Lower Chapel (its ring of binding marks).
"""

import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

# name, location (room space), facing (2D, or None), properties
MARKERS = {
    "family-mausoleum": [
        ("door-family", (0.0, 8.85, 0.0), (0, -1), {"key": "mausoleum-key", "width": 2.4, "height": 3.0}),
    ],
    "saints-crypt": [
        ("wall-rubble-0", (-6.0, 7.65, 0.0), (0, 1), {"width": 1.8, "height": 2.4, "depth": 0.6}),
        ("rite-0", (6.0, 0.0, 0.0), None, {}),
    ],
    "charnel-house": [
        # The chute is x 4..8, y -12..-8 (charnel_house.CHUTE); the rope hangs from its north edge
        # down into the Sorting Vault, about 11 m below the floor.
        ("rope-chute", (6.0, -8.4, 1.0), None, {"length": 12.2, "quest": "quest.bone-chute"}),
    ],
    "hoist-shaft": [
        # In the hoist's cage at the shaft's foot (catalogue.hoist_shaft).
        ("extract-winch", (0.0, -3.0, 0.0), None, {"quest": "quest.hoist-shaft"}),
    ],
    "vestry": [("rite-0", (4.0, -12.0, 0.0), None, {})],
    "drowned-chapel": [("rite-0", (11.5, -2.0, 0.0), None, {})],
    # The middle of the ring of binding marks (catalogue.lower_chapel).
    "lower-chapel": [("rite-0", (-2.0, 0.0, 0.0), None, {})],
}


def main():
    path = bpy.data.filepath
    room = os.path.splitext(os.path.basename(path))[0]
    markers = MARKERS.get(room)
    if markers is None:
        raise SystemExit(f"No quest markers for {room}")
    coll = bpy.data.collections.get(room)
    root = bpy.data.objects.get(room)
    if coll is None or root is None:
        raise SystemExit(f"{room}: no collection and root of that name")
    for name, loc, toward, props in markers:
        old = bpy.data.objects.get(name)
        if old is not None:
            bpy.data.objects.remove(old, do_unlink=True)
        common.marker(coll, root, name, loc, toward, **props)
    bpy.ops.wm.save_mainfile()
    common.export_room(room)
    print(f"{room}: {len(markers)} quest markers, saved and exported")


main()
