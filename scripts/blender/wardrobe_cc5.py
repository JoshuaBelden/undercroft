"""Undercroft wardrobe, CC5: the explorers built from Character Creator 5's exports.

The explorers are Reallusion's CC4 Camila (female, issue #154) and CC4 Kevin (male, #156),
dressed from CC5's hair and clothes. scripts/cc5/export.py writes CC5's side as FBX files under
art/cc5/export/<body>/; this turns them into what the asset build reads, for one body at a time
(`use(body)`, female until told otherwise):

- `art/export/player/body-<body>.glb`: the body, eyes, teeth, tongue and brows, skinned to the
  skeleton (CC5's, its main bones renamed to the Mixamo names the game's clips use), a shape key
  per face (`face-<n>`) and slider end (`<slider>-neg`, `<slider>-pos`), and `_HIDE`: per
  vertex, a bit for each garment that covers it.
- `art/export/player/<body>/<id>.glb`: each hair style and garment, skinned to the same
  skeleton, with the same shape keys wherever they move it.

Faces and sliders: each state CC5 exported is the body with that shape, vertex for vertex, so the
difference is the shape key. The eyes, teeth and tongue don't change shape in CC5, their bones
move instead (the game keeps one skeleton), so their keys are the movement of their bones. Hair
and clothes follow the body's surface (Surface Deform) from each key.

Run inside Blender, from the Text Editor or the Blender MCP. Each step is one short call that
saves the body's work file (art/cc5/<body>-build.blend), so Blender stays usable between them
and a build can stop and pick up again:

    import sys, importlib
    sys.path.insert(0, r"D:/Code/undercroft/scripts/blender")
    import wardrobe_cc5 as w; importlib.reload(w)
    w.use("male")                 # the body every step works on (female by default)
    w.start()                     # the base body, in a new work file
    for s in w.states(): w.add_state(s)      # one call per state: its shape key
    for p in w.WEAR: w.add_piece(p)          # one call per piece: fitted, with its keys
    w.export()                    # fit the layers, mark _HIDE and alpha, rename bones, write
    w.export(["shirt-tee"])       # the body and only these pieces (to try a few)
    w.todo()                      # what's left to do in the work file

then `pnpm asset:build`. See docs/dev/asset-pipeline.md#the-cc5-explorer.
"""

import json
import os

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
EXPORT = os.path.join(ROOT, "art", "export", "player")
RIGID = ("CC_Base_Eye", "CC_Base_Teeth", "CC_Base_Tongue")
SKIN = "CC_Base_Body"

# A shape that moves a mesh less than this (m) isn't kept on it.
MOVED = 5e-4

# Garments hide the body under them (hair doesn't), each its own bit from 1 (bit 0 is unused).
HIDE_SLOTS = ("shirt", "pants", "jacket", "boots")
# Slots worn under others: tucked inside them (tuck_unders), the others pushed out over them.
UNDER = {"pants": ("shirt", "jacket"), "shirt": ("jacket",)}
# Slots whose pieces carry `_HIDE` too, for the pieces worn over them: what a shirt, coat or boot
# covers of the pants isn't drawn (and of a shirt, what a jacket covers), so it can't show through
# when they move apart.
HIDDEN_UNDER = {"pants": ("shirt", "jacket", "boots"), "shirt": ("jacket",)}
# How far (m) a top is kept outside what's under it, and an under piece pulled inside a top.
CLEAR = 0.006
TUCK = 0.008
# How far (m) along a vertex's normal another layer is looked for.
REACH = 0.03
# A layer found along a normal counts only if it faces the same way (not the far side of a
# sleeve or leg).
FACING = 0.3
# The body under a garment: any of it within NEAR (m) out along the skin's normal; inside it, the
# garment's inside face up to COVER out along the
# skin's normal (far enough for the skin under a drape, which a slider can push out through it),
# or poking through it by up to POKE (CC5's clothes let the body through by up to a centimetre;
# CC5 hides it itself).
NEAR = 0.03
COVER = 0.06
POKE = 0.015
# Rings of vertices the covered area is grown by and shrunk back by: holes in it fill in, its
# edges stay where they were.
CLOSE = 2
FOOT_BONES = {"LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase"}


def use(body):
    """
    Work on `body` ("female" or "male") from here on: its exports, work file, json and pieces.
    `PARTS` are the meshes of the base export that are the body file: the body, eyes, teeth,
    tongue (CC5 moves those three by bone: `RIGID`) and the json's `extra` ones, named for the
    character (the brows; the male's stubble), drawn cut out.
    """
    global BODY, SOURCE, WORK, RIG, DATA, WEAR, PARTS, HIDE_BITS
    BODY = body
    SOURCE = os.path.join(ROOT, "art", "cc5", "export", body)
    WORK = os.path.join(ROOT, "art", "cc5", f"{body}-build.blend")
    RIG = f"rig-{body}"
    with open(os.path.join(ROOT, "scripts", "cc5", f"{body}.json"), encoding="utf-8") as f:
        DATA = json.load(f)
    WEAR = {w["id"]: w for w in DATA["wear"]}
    PARTS = (SKIN, *RIGID, *DATA["extra"])
    HIDE_BITS = {
        wid: bit
        for bit, wid in enumerate((w["id"] for w in DATA["wear"] if w["slot"] in HIDE_SLOTS), start=1)
    }


use("female")


def states():
    """The shape keys, in order: each face, then each slider's ends (as scripts/cc5/export.py)."""
    out = [f["id"] for f in DATA["faces"]]
    for slider in DATA["sliders"]:
        out += [f"{slider['id']}-{end}" for end in ("neg", "pos") if slider.get(end)]
    return out


# --- Scene -----------------------------------------------------------------------------------


def clear():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    purge()


def purge():
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.images, bpy.data.actions):
        for block in list(coll):
            if block.users == 0:
                coll.remove(block)


def remove(objects):
    for obj in objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    purge()


def base_name(obj):
    """An imported object's name without Blender's `.001` suffix."""
    name = obj.name
    head, _, tail = name.rpartition(".")
    return head if head and tail.isdigit() else name


def open_work():
    """The work file, opened if it isn't already."""
    if os.path.normcase(bpy.data.filepath) != os.path.normcase(WORK):
        if not os.path.exists(WORK):
            raise RuntimeError("No work file yet: run start() first")
        bpy.ops.wm.open_mainfile(filepath=WORK)


def save():
    purge()
    bpy.ops.wm.save_as_mainfile(filepath=WORK)


def todo():
    """What the work file still lacks: states with no key yet, pieces not added."""
    open_work()
    keys = part(SKIN).data.shape_keys
    have = {k.name for k in keys.key_blocks} if keys else set()
    return {
        "states": [s for s in states() if s not in have and s not in skipped_states()],
        "wear": [w for w in WEAR if w not in bpy.data.objects],
    }


def skipped_states():
    """States that moved nothing (kept on the rig, so todo() doesn't ask for them again)."""
    return set(rig().get("skipped", "").split(",")) - {""}


def load(path, images=True):
    """Import a CC5 FBX, scaled to metres: (armature, meshes)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, use_image_search=images)
    new = [o for o in bpy.data.objects if o not in before]
    armature = next(o for o in new if o.type == "ARMATURE")
    meshes = [o for o in new if o.type == "MESH"]
    for obj in bpy.context.view_layer.objects:
        obj.select_set(obj in new)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return armature, meshes


def rig():
    return bpy.data.objects[RIG]


def part(name):
    return bpy.data.objects[name]


def piece(wid):
    return bpy.data.objects[wid]


def select_only(obj):
    bpy.context.view_layer.objects.active = obj
    for other in bpy.context.view_layer.objects:
        other.select_set(other == obj)


# --- The body --------------------------------------------------------------------------------


def start():
    """A new work file with the base body (its CC5 expression keys dropped). Clears the scene
    (not read_homefile: from the MCP that leaves no context for the FBX importer)."""
    clear()
    armature, meshes = load(os.path.join(SOURCE, "base.fbx"))
    armature.name = RIG
    armature.data.name = RIG
    for obj in meshes:
        if base_name(obj) not in PARTS:
            bpy.data.objects.remove(obj, do_unlink=True)
            continue
        obj.name = base_name(obj)
        obj.shape_key_clear()
        obj.shape_key_add(name="Basis")
    save()
    return [o.name for o in bpy.data.objects]


def bone_moves(base_rig, state_rig):
    """Per bone, the move from where it rests on the base to where it rests in the state."""
    return {
        b.name: state_rig.data.bones[b.name].matrix_local @ b.matrix_local.inverted()
        for b in base_rig.data.bones
        if b.name in state_rig.data.bones
    }


def add_state(state):
    """Import one state's export and keep it as shape key `state` on every part it moves."""
    open_work()
    for name in PARTS:
        keys = part(name).data.shape_keys
        if keys and state in keys.key_blocks:
            part(name).shape_key_remove(keys.key_blocks[state])
    state_rig, meshes = load(os.path.join(SOURCE, "states", state + ".fbx"), images=False)
    found = {base_name(o): o for o in meshes}
    moves = bone_moves(rig(), state_rig)
    moved = {}
    for name in PARTS:
        obj = part(name)
        if name in RIGID:
            coords = [bone_moved(obj, v, moves) for v in obj.data.vertices]
        else:
            other = found[name]
            if len(other.data.vertices) != len(obj.data.vertices):
                raise RuntimeError(f"{state}: {name} has {len(other.data.vertices)} vertices, not {len(obj.data.vertices)}")
            coords = [v.co.copy() for v in other.data.vertices]
        far = max((a - v.co).length for a, v in zip(coords, obj.data.vertices))
        if far <= MOVED:
            continue
        key = obj.shape_key_add(name=state, from_mix=False)
        key.value = 0.0
        for i, co in enumerate(coords):
            key.data[i].co = co
        moved[name] = round(far * 100, 2)
    remove([state_rig] + meshes)
    skipped = skipped_states() - {state}
    if not moved:
        skipped.add(state)
    rig()["skipped"] = ",".join(sorted(skipped))
    save()
    return moved


def bone_moved(obj, vertex, moves):
    """A vertex carried along by its bones' moves, weighted."""
    total = 0.0
    out = Vector()
    for g in vertex.groups:
        move = moves.get(obj.vertex_groups[g.group].name)
        if move is None or g.weight <= 0:
            continue
        out += (move @ vertex.co) * g.weight
        total += g.weight
    return out / total if total else vertex.co.copy()


# --- Hair and clothes ------------------------------------------------------------------------


def add_piece(wid):
    """One piece: its meshes from its export, joined, skinned to the body's rig, keys fitted."""
    open_work()
    if wid in bpy.data.objects:
        remove([piece(wid)])
    other_rig, meshes = load(os.path.join(SOURCE, "wear", wid + ".fbx"))
    worn = [o for o in meshes if base_name(o) not in PARTS]
    remove([o for o in meshes if o not in worn])
    if not worn:
        raise RuntimeError(f"{wid}: nothing worn in its export")
    select_only(worn[0])
    for o in worn[1:]:
        o.select_set(True)
    if len(worn) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = wid
    obj.data.name = wid
    obj.shape_key_clear()
    matrix = obj.matrix_world.copy()
    obj.parent = rig()
    obj.matrix_world = matrix
    for mod in obj.modifiers:
        if mod.type == "ARMATURE":
            mod.object = rig()
    remove([other_rig])
    keys = fit_keys(obj)
    save()
    return {"vertices": len(obj.data.vertices), "keys": keys}


def fit_keys(obj, only=None):
    """
    Each of the body's shape keys onto the piece (or just those named in `only`, for a slider
    added later: `fit_new_keys`), by following the body's surface.
    """
    body = part(SKIN)
    keys = body.data.shape_keys.key_blocks
    for k in keys:
        k.value = 0.0
    fit = obj.modifiers.new("fit", "SURFACE_DEFORM")
    fit.target = body
    # First, so it works on the mesh at rest, before the armature.
    with bpy.context.temp_override(object=obj, active_object=obj):
        bpy.ops.object.modifier_move_to_index(modifier=fit.name, index=0)
        bpy.ops.object.surfacedeform_bind(modifier=fit.name)
    # Surface Deform won't bind near a concave quad (the male's body has a few, under the biker
    # jeans): then it binds to the body triangulated while fitting, the same vertices and keys.
    tris = None
    if not fit.is_bound:
        tris = body.modifiers.new("fit-tris", "TRIANGULATE")
        # The bind button toggles, and a failed bind may have left it on: up to twice.
        for _ in range(2):
            with bpy.context.temp_override(object=obj, active_object=obj):
                bpy.ops.object.surfacedeform_bind(modifier=fit.name)
            if fit.is_bound:
                break
    if not fit.is_bound:
        if tris:
            body.modifiers.remove(tris)
        obj.modifiers.remove(fit)
        raise RuntimeError(f"{obj.name}: Surface Deform couldn't bind to the body")
    armature = [m for m in obj.modifiers if m.type == "ARMATURE"]
    for m in armature:
        m.show_viewport = False
    rest = [v.co.copy() for v in obj.data.vertices]
    shapes = {}
    for k in keys[1:]:
        if only is not None and k.name not in only:
            continue
        k.value = 1.0
        deps = bpy.context.evaluated_depsgraph_get()
        ev = obj.evaluated_get(deps)
        mesh = ev.to_mesh()
        coords = [v.co.copy() for v in mesh.vertices]
        ev.to_mesh_clear()
        k.value = 0.0
        if max((a - b).length for a, b in zip(coords, rest)) > MOVED:
            shapes[k.name] = coords
    obj.modifiers.remove(fit)
    if tris:
        body.modifiers.remove(tris)
    for m in armature:
        m.show_viewport = True
    if shapes:
        if not obj.data.shape_keys:
            obj.shape_key_add(name="Basis")
        for name, coords in shapes.items():
            key = obj.shape_key_add(name=name, from_mix=False)
            key.value = 0.0
            for i, co in enumerate(coords):
                key.data[i].co = co
    return list(shapes)


def fit_new_keys():
    """
    The body's shape keys no piece has been offered yet (a slider added after the pieces) fitted
    onto every piece, then saved. Returns {piece: keys it took}. The rig remembers which keys
    were offered (its "fitted"); without that record yet, the first call only writes it, so make
    it before adding the new slider's states.
    """
    open_work()
    offered = set(rig().get("fitted", "").split(",")) - {""}
    names = [k.name for k in part(SKIN).data.shape_keys.key_blocks[1:]]
    new = [n for n in names if n not in offered] if offered else []
    took = {}
    if new:
        for wid in WEAR:
            if wid in bpy.data.objects:
                took[wid] = fit_keys(piece(wid), only=set(new))
    rig()["fitted"] = ",".join(names)
    save()
    return {"new": new, "took": took}


# --- Layers, hiding, materials ---------------------------------------------------------------


def in_slot(slot):
    return [piece(w["id"]) for w in DATA["wear"] if w["slot"] == slot and w["id"] in bpy.data.objects]


def tree_of(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    mesh = ev.to_mesh()
    tree = BVHTree.FromPolygons([ev.matrix_world @ v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
    ev.to_mesh_clear()
    return tree


def shift(obj, moves):
    """Move vertices (world offsets) in the basis and every shape key alike."""
    inverse = obj.matrix_world.inverted().to_3x3()
    keys = obj.data.shape_keys.key_blocks if obj.data.shape_keys else []
    for i, d in moves.items():
        local = inverse @ d
        obj.data.vertices[i].co += local
        for key in keys:
            key.data[i].co += local


def world_vertex(obj, v):
    return obj.matrix_world @ v.co, (obj.matrix_world.to_3x3() @ v.normal).normalized()


def cast(tree, co, direction, reach):
    """How far along `direction` the layer in `tree` is, facing the same way: None if not within reach."""
    hit, normal, _, dist = tree.ray_cast(co + direction * 1e-4, direction, reach)
    if hit is None:
        return None
    return dist


def facing_cast(tree, co, normal, direction, reach):
    """As cast(), but only a surface facing like `normal` counts."""
    hit, hit_normal, _, dist = tree.ray_cast(co + direction * 1e-4, direction, reach)
    if hit is None or hit_normal.dot(normal) < FACING:
        return None
    return dist


def tuck_unders():
    """
    Each piece worn under others (`UNDER`) pulled TUCK inside every piece that can be worn over
    it, where one is over it (found along its normal, outward or inward, within REACH), so it never
    shows through: pants inside tops and coats, shirts inside jackets. Never more than half the
    room to the skin. An open jacket's front isn't over the shirt there, so the shirt stays put.
    """
    flesh = tree_of(part(SKIN))
    for slot, on_top in UNDER.items():
        tops = [tree_of(o) for s in on_top for o in in_slot(s)]
        for under in in_slot(slot):
            moves = {}
            for v in under.data.vertices:
                co, n = world_vertex(under, v)
                # Distances inward along the normal: the skin's, and each top's (negative if the
                # top is outside this vertex, as it should be).
                skin = cast(flesh, co, -n, 0.1)
                pull = 0.0
                for tree in tops:
                    out = facing_cast(tree, co, n, n, REACH)
                    inward = facing_cast(tree, co, n, -n, REACH)
                    if out is not None:
                        top = -out
                    elif inward is not None:
                        top = inward
                    else:
                        continue
                    depth = top + TUCK
                    if skin is not None:
                        depth = min(depth, (top + skin) / 2)
                    pull = max(pull, depth)
                if pull > 0:
                    moves[v.index] = n * -pull
            shift(under, moves)


def clear_tops():
    """Each piece worn over others pushed out to CLEAR outside any it is still within (sleeves)."""
    for slot, on_top in UNDER.items():
        trees = [tree_of(o) for o in in_slot(slot)]
        for top in (o for s in on_top for o in in_slot(s)):
            moves = {}
            for v in top.data.vertices:
                co, n = world_vertex(top, v)
                push = 0.0
                for tree in trees:
                    inward = facing_cast(tree, co, n, -n, CLEAR)
                    out = facing_cast(tree, co, n, n, REACH)
                    if inward is not None:
                        push = max(push, CLEAR - inward)
                    elif out is not None:
                        push = max(push, out + CLEAR)
                if push > 0:
                    moves[v.index] = n * push
            shift(top, moves)


def covered(body, garment):
    """
    Indices of the body's vertices under the garment: it is within NEAR out along the skin's
    normal, or further out (within COVER) but facing away (the skin is inside it), or the skin
    pokes through it by up to POKE. Holes in that are closed (CLOSE: seams the rays slipped
    through, skin met edge-on), and a ring at its edges left out, so a hem never opens a gap.
    """
    tree = tree_of(garment)
    under = set()
    for v in body.data.vertices:
        co, n = world_vertex(body, v)
        hit, hit_normal, _, dist = tree.ray_cast(co + n * 1e-4, n, COVER)
        inside = hit is not None and (dist <= NEAR or hit_normal.dot(n) > 0)
        if inside or cast(tree, co, -n, POKE) is not None:
            under.add(v.index)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    near = [[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]
    bm.free()

    def grow(area):
        return area | {j for i in area for j in near[i]}

    def shrink(area):
        return {i for i in area if all(j in area for j in near[i])}

    for _ in range(CLOSE):
        under = grow(under)
    # One ring more than it grew: the edge ring.
    for _ in range(CLOSE + 1):
        under = shrink(under)
    return under


def feet(body):
    """The body's vertices that move mostly with a foot or toe bone: inside any boot."""
    groups = {g.index for g in body.vertex_groups if g.name.split(":")[-1] in FOOT_BONES}
    return {v.index for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in groups) > 0.5}


def mark_hidden():
    """
    `_HIDE` on the body: per vertex, the bits of every garment covering it. And on each piece
    worn under others (HIDDEN_UNDER), the bits of those covering it.
    """
    body = part(SKIN)
    bits = [0] * len(body.data.vertices)
    for wid, bit in HIDE_BITS.items():
        if wid not in bpy.data.objects:
            continue
        hidden = covered(body, piece(wid))
        if WEAR[wid]["slot"] == "boots":
            hidden |= feet(body)
        for i in hidden:
            bits[i] |= 1 << bit
    write_hide(body, bits)
    for slot, on_top in HIDDEN_UNDER.items():
        for under in in_slot(slot):
            bits = [0] * len(under.data.vertices)
            for top in (o for s in on_top for o in in_slot(s)):
                for i in covered(under, top):
                    bits[i] |= 1 << HIDE_BITS[top.name]
            write_hide(under, bits)


def write_hide(obj, bits):
    attr = obj.data.attributes.get("_HIDE") or obj.data.attributes.new("_HIDE", "FLOAT", "POINT")
    attr.data.foreach_set("value", [float(b) for b in bits])


def drop_cornea():
    """The eyes' see-through cornea shells: the game draws the eyes without them."""
    eye = part("CC_Base_Eye")
    slots = {i for i, s in enumerate(eye.material_slots) if s.material and "Cornea" in s.material.name}
    bm = bmesh.new()
    bm.from_mesh(eye.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in slots], context="FACES")
    bm.to_mesh(eye.data)
    bm.free()


def mark_materials():
    """
    Tag each material for the asset build (`alpha`, `double_sided` extras) and name the skin's
    `<name>.body`, which is how the game finds what it tints with the skin colour. Hair, brows,
    lashes and anything CC5 marks see-through (`_Transparency`) are cut out; the rest opaque.
    """
    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        wear = WEAR.get(obj.name)
        for slot in obj.material_slots:
            m = slot.material
            if not m:
                continue
            if obj.name == SKIN and m.name.startswith("Std_Skin_") and not m.name.endswith(".body"):
                m.name = m.name + ".body"
            cut = "Transparency" in m.name or "Eyelash" in m.name or obj.name in DATA["extra"] or (wear and wear["slot"] == "hair")
            m["alpha"] = "MASK" if cut else "OPAQUE"
            m["double_sided"] = wear is not None or cut


def rename_bones():
    """CC5's main bones to the Mixamo names the clips use (<body>.json `bones`, `fingers`)."""
    names = dict(DATA["bones"])
    for side_cc, side in (("L", "Left"), ("R", "Right")):
        for cc, mixamo in DATA["fingers"].items():
            for n in (1, 2, 3):
                names[f"CC_Base_{side_cc}_{cc}{n}"] = f"{side}Hand{mixamo}{n}"
    bones = rig().data.bones
    for cc, mixamo in names.items():
        if cc in bones:
            bones[cc].name = f"mixamorig:{mixamo}"


# --- Export ----------------------------------------------------------------------------------


def export_objects(path, objects):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    armature = rig()
    for obj in bpy.context.view_layer.objects:
        obj.select_set(obj in objects or obj == armature)
    bpy.context.view_layer.objects.active = armature
    bpy.ops.export_scene.gltf(
        filepath=path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_morph=True,
        export_morph_normal=False,
        export_attributes=True,
        export_animations=False,
        export_def_bones=False,
        export_image_format="AUTO",
        export_extras=True,
    )


def export(only=None):
    """Fit the layers, mark what's hidden and how materials draw, rename the bones, write it all
    (the body, and every piece or just those in `only`, to try a few). Works on a copy: the work
    file keeps CC5's bone names, so pieces can still be added."""
    open_work()
    tuck_unders()
    clear_tops()
    mark_hidden()
    drop_cornea()
    mark_materials()
    rename_bones()
    export_objects(os.path.join(EXPORT, f"body-{BODY}.glb"), [part(n) for n in PARTS])
    written = [f"body-{BODY}.glb"]
    for wid in WEAR:
        if wid in bpy.data.objects and (only is None or wid in only):
            export_objects(os.path.join(EXPORT, BODY, f"{wid}.glb"), [piece(wid)])
            written.append(f"{BODY}/{wid}.glb")
    bpy.ops.wm.revert_mainfile()
    return written
