"""The Under-Parish's assembly (docs/dev/fixed-map.md#the-assembly): art/blender/maps/first_step.blend.

The one file the whole map is laid out in. Each room is linked in from its own .blend
(art/blender/rooms/<room>.blend, File > Link: edit the room there, not here) as an instance,
`room-<room>`, moved and turned (in quarter turns about Z) to where it stands; its custom
property `depth` is the map's depth it is on (0, the Sewer). Tunnels are drawn here, in the
`tunnels` collection: each a poly curve, `tunnel-<name>`, its points the middle of its floor. This
script builds each into a room of its own (tunnels.py) and links that back in. Every room and
every tunnel is on one of the map's three depths (1, 2 or 3): what the game takes for the depth a
player is on, never their height. layout.py places the whole map.

What the game reads is the manifest, art/export/maps/first_step.json: each room, where it stands
and how it is turned (game axes), for `pnpm asset:rooms`. The assembly itself is never exported.
Headless:

    blender -b --factory-startup -P scripts/blender/map/first_step.py   # make the assembly (once)
    blender -b art/blender/maps/first_step.blend -P scripts/blender/map/first_step.py -- --tunnels
    blender -b art/blender/maps/first_step.blend -P scripts/blender/map/first_step.py -- --manifest
    blender -b art/blender/maps/first_step.blend -P scripts/blender/map/first_step.py -- --add <room> <x> <y> <z> [turns] [depth]

The first builds the tunnels and writes the manifest too; `--add` links a room in (then
`--tunnels` or `--manifest` to write it out); `--tunnels` builds the tunnels again
from their curves and writes the manifest; `--manifest` only writes it. Run one after moving a
room or drawing a tunnel, then `pnpm asset:rooms`.

A tunnel's custom properties: `width` (wall to wall), `spring` (the walls' height), `rise` (the
vault over them), and for a doorway at its start or end (to the room it joins)
`start_door_width` / `start_door_height`, `end_door_width` / `end_door_height`. With none, that
end is a dead end. `water`: the height water stands to in it, if it is flooded. `depth`: its depth.
"""

import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402
import tunnels  # noqa: E402

NAME = "first_step"
MAPS = os.path.join(common.kit.ART, "blender", "maps")
ASSEMBLY = os.path.join(MAPS, NAME + ".blend")
MANIFEST = os.path.join(common.kit.EXPORT, "maps", NAME + ".json")

# Where things start when the assembly is first made; from then on, the assembly says.
ROOMS = [("sewer", (0.0, 0.0, 0.0), 0)]
# The first tunnel: on from the double door at the foot of the First Stair (the sewer's door-1:
# its doorway's far side, sewer.py's STAIR_END - DOOR_DEPTH), south and down, a long way, to the
# Parish Walk's entrance.
FIRST_TUNNEL = {
    "name": "tunnel-0",
    "points": [(15.0, -26.3, -4.0), (15.0, -46.0, -4.0), (18.5, -60.0, -4.6), (18.5, -78.0, -5.2)],
    "props": {"width": 2.6, "spring": 2.6, "rise": 0.9, "start_door_width": 2.0, "start_door_height": 2.6, "end_door_width": 2.0, "end_door_height": 2.6, "depth": 1},
}


def collection(name):
    coll = bpy.data.collections.get(name)
    if not coll:
        coll = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(coll)
    return coll


def room_blend(room):
    return os.path.join(common.BLEND_DIR, room + ".blend")


def link_room(room, location=(0.0, 0.0, 0.0), quarter_turns=0, depth=1):
    """An instance of a room's collection, linked from its .blend; the existing one if there is
    (its depth set to `depth`)."""
    name = "room-" + room
    inst = bpy.data.objects.get(name)
    if inst:
        inst["depth"] = depth
        return inst
    path = room_blend(room)
    if not os.path.exists(path):
        raise SystemExit(f"{os.path.relpath(path, common.REPO)} isn't built")
    with bpy.data.libraries.load(path, link=True) as (src, dst):
        if room not in src.collections:
            raise SystemExit(f"{os.path.relpath(path, common.REPO)} has no '{room}' collection")
        dst.collections = [room]
    inst = bpy.data.objects.new(name, None)
    inst.instance_type = "COLLECTION"
    inst.instance_collection = dst.collections[0]
    inst.location = location
    inst.rotation_euler = (0, 0, quarter_turns * math.pi / 2)
    inst["depth"] = depth
    collection("rooms").objects.link(inst)
    return inst


def draw_tunnel(name, points, props):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for p, co in zip(spline.points, points):
        p.co = (*co, 1.0)
    obj = bpy.data.objects.new(name, data)
    for key, value in props.items():
        obj[key] = value
    collection("tunnels").objects.link(obj)
    return obj


def make():
    common.empty_scene()
    for room, location, turns in ROOMS:
        link_room(room, location, turns)
    draw_tunnel(FIRST_TUNNEL["name"], FIRST_TUNNEL["points"], FIRST_TUNNEL["props"])
    save()


def save():
    os.makedirs(MAPS, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=ASSEMBLY)


def tunnel_specs():
    """Every tunnel drawn in the assembly, as tunnels.Spec (its points in map space)."""
    specs = []
    coll = bpy.data.collections.get("tunnels")
    for obj in sorted(coll.objects if coll else [], key=lambda o: o.name):
        if obj.type != "CURVE" or not obj.name.startswith("tunnel-"):
            continue
        spline = obj.data.splines[0]
        points = [tuple(obj.matrix_world @ p.co.xyz) for p in spline.points]
        if len(points) < 2:
            raise SystemExit(f"{obj.name}: a tunnel needs two points or more")

        def door(end):
            w, h = obj.get(end + "_door_width"), obj.get(end + "_door_height")
            return (float(w), float(h)) if w and h else None

        specs.append(
            tunnels.Spec(
                obj.name,
                points,
                width=float(obj.get("width", 2.6)),
                spring=float(obj.get("spring", 2.6)),
                rise=float(obj.get("rise", 0.9)),
                ends=(door("start"), door("end")),
                water=float(obj["water"]) if "water" in obj else None,
                depth=int(obj.get("depth", 1)),
            )
        )
    return specs


def build_tunnels():
    """Each tunnel built as its own room (in a scene of its own), saved, exported, linked back in."""
    specs = tunnel_specs()
    save()
    for spec in specs:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        tunnels.build(spec)
        print("  " + os.path.relpath(common.save_blend(spec.name), common.REPO))
        print("  " + os.path.relpath(common.export_room(spec.name), common.REPO))
        # No lamps, nothing baked: the headlamp lights it. A lightmap or probes from before go.
        for ext in (".lightmap.png", ".probes.bin"):
            stale = os.path.join(common.EXPORT_DIR, spec.name + ext)
            if os.path.exists(stale):
                os.remove(stale)
    bpy.ops.wm.open_mainfile(filepath=ASSEMBLY)
    for lib in bpy.data.libraries:
        lib.reload()
    for spec in specs:
        # Built where it stands: its instance stays at the origin.
        link_room(spec.name, depth=spec.depth)
    # A tunnel whose curve is gone: its instance goes too (its files stay; delete them by hand).
    drawn = {spec.name for spec in specs}
    for obj in list(collection("rooms").objects):
        room = obj.name.removeprefix("room-")
        if room.startswith("tunnel-") and room not in drawn:
            bpy.data.objects.remove(obj, do_unlink=True)
    save()


def write_manifest():
    """Each room instance's place, in game axes (Blender's x, z, -y; turns about Z are about +Y)."""
    rooms = []
    for obj in sorted(collection("rooms").objects, key=lambda o: o.name):
        if not obj.name.startswith("room-") or obj.instance_type != "COLLECTION":
            continue
        rx, ry, rz = obj.rotation_euler
        turns = rz / (math.pi / 2)
        if abs(rx) > 1e-4 or abs(ry) > 1e-4 or abs(turns - round(turns)) > 1e-3:
            raise SystemExit(f"{obj.name}: rooms turn only in quarter turns about Z")
        x, y, z = obj.location
        depth = int(obj.get("depth", 0))
        if depth not in (1, 2, 3):
            raise SystemExit(f"{obj.name}: depth {depth}; the map has three, 1 to 3")
        rooms.append(
            {
                "room": obj.name.removeprefix("room-"),
                "position": [round(x, 4), round(z, 4), round(-y, 4) + 0.0],
                "rotation": round(turns) % 4,
                "depth": depth,
            }
        )
    os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)
    with open(MANIFEST, "w", newline="\n") as f:
        json.dump({"map": NAME, "rooms": rooms}, f, indent=2)
        f.write("\n")
    print(f"  {os.path.relpath(MANIFEST, common.REPO)}: {len(rooms)} room(s)")


def add_room(args):
    """`--add <room> <x> <y> <z> [quarter turns] [depth]`: link a room in where it stands."""
    at = args.index("--add")
    rest = args[at + 1 :]
    if len(rest) < 4:
        raise SystemExit("--add <room> <x> <y> <z> [quarter turns] [depth]")
    room, x, y, z = rest[0], *map(float, rest[1:4])
    turns = int(rest[4]) if len(rest) > 4 else 0
    depth = int(rest[5]) if len(rest) > 5 else 1
    if bpy.data.objects.get("room-" + room):
        raise SystemExit(f"room-{room} is in the assembly already: move it there")
    link_room(room, (x, y, z), turns, depth)
    save()
    print(f"  room-{room} at ({x}, {y}, {z}), {turns} quarter turn(s), depth {depth}")


def main():
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if "--add" in args:
        add_room(args)
        return
    if "--tunnels" not in args and "--manifest" not in args:
        if os.path.exists(ASSEMBLY):
            raise SystemExit(f"{os.path.relpath(ASSEMBLY, common.REPO)} exists: open it, or run -- --tunnels / -- --manifest")
        make()
        args.append("--tunnels")
    if "--tunnels" in args:
        build_tunnels()
    write_manifest()


if __name__ == "__main__":
    main()
