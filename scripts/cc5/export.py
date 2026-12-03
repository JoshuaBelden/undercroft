"""Undercroft: export a CC5 explorer's raw FBX files from Character Creator 5.

Everything the Blender build (scripts/blender/wardrobe_cc5.py) needs for one body, from what
<body>.json lists, written under art/cc5/export/<body>/:

- `base.fbx`: the body (Camila, Kevin) with nothing worn, its own face, textures embedded. The
  body, eyes, brows, lashes and teeth the game draws, and the skeleton.
- `states/<state>.fbx`: the same body, mesh only, once per shape the player can give it: each
  face (`face-<n>`) and each slider at its ends (`<slider>-neg`, `<slider>-pos`). The build turns
  each into a shape key: the difference from `base`.
- `wear/<id>.fbx`: one hair style or garment on the base body, textures embedded. Hair styles
  share item types in CC5 (a base, a bang, a bun...), so each is exported alone; clothes too, for
  the same reason (a coat and a sweater can replace each other).

A face is the morph weights its CC5 head preset sets, recorded in <body>-faces.json (a preset
opens a dialog that a script inside CC5 can't answer, so they were applied once through the MCP
bridge and the weights read back). The body's own are in <body>-own.json. Eye occlusion and tear
lines are left out: the game doesn't draw them.

Run inside CC5 with the MCP bridge (CC5_ALLOW_EXEC=1 in CC5's environment), with the body's base
project loaded (<body>.json `base`, anything worn is taken off), `BODY` set to the body first.
A whole run takes longer than one bridge call may, so it runs in parts, each call one `run(...)`:

    BODY = "male"
    exec(open(r"D:/Code/undercroft/scripts/cc5/export.py", encoding="utf-8").read())
    result = run("base")                 # base.fbx
    result = run("states", 0, 6)         # the first six states (see states())
    result = run("wear", 0, 5)           # the first five pieces

See docs/dev/asset-pipeline.md#the-cc5-explorer.
"""

import json
import os

import RLPy
import cc5_api

ROOT = r"D:/Code/undercroft"
HERE = os.path.join(ROOT, "scripts", "cc5")
# The body: set before this file is run (see above).
BODY = globals().get("BODY")
if BODY not in ("female", "male"):
    raise RuntimeError('Set BODY = "female" or "male" before running export.py')
OUT = os.path.join(ROOT, "art", "cc5", "export", BODY)

with open(os.path.join(HERE, f"{BODY}.json"), encoding="utf-8") as f:
    DATA = json.load(f)
with open(os.path.join(HERE, f"{BODY}-own.json"), encoding="utf-8") as f:
    OWN = json.load(f)
with open(os.path.join(HERE, f"{BODY}-faces.json"), encoding="utf-8") as f:
    FACES = json.load(f)


def avatar():
    found = cc5_api.get_first_avatar()
    if not found:
        raise RuntimeError(f"No avatar in the scene: load {DATA['base']}")
    return found


def current_morphs():
    return cc5_api.get_avatar_info()["active_morphs"]


def set_morphs(weights):
    """Make the avatar's shaping morphs exactly `weights`: every other one goes to 0."""
    av = avatar()
    shaping = av.GetAvatarShapingComponent()
    RLPy.RGlobal.BeginAction("Undercroft morphs")
    try:
        for morph in current_morphs():
            if morph not in weights:
                shaping.SetShapingMorphWeight(morph, 0.0)
        for morph, value in weights.items():
            shaping.SetShapingMorphWeight(morph, float(value))
        RLPy.RGlobal.ObjectModified(av, RLPy.EObjectModifiedType_Attribute)
    finally:
        RLPy.RGlobal.EndAction()
    got = current_morphs()
    wrong = {m: got.get(m, 0.0) for m, v in weights.items() if abs(got.get(m, 0.0) - v) > 1e-4}
    if wrong:
        raise RuntimeError(f"Morphs didn't take: {wrong}")


def take_off():
    """Remove every hair style and garment the avatar wears."""
    av = avatar()
    for item in list(av.GetClothes()) + list(av.GetHairs()):
        RLPy.RGlobal.BeginAction("Undercroft take off")
        try:
            RLPy.RScene.RemoveObject(item)
            RLPy.RGlobal.ObjectModified(av, RLPy.EObjectModifiedType_Attribute)
        finally:
            RLPy.RGlobal.EndAction()
    left = [i.GetName() for i in list(av.GetClothes()) + list(av.GetHairs())]
    if left:
        raise RuntimeError(f"Still worn: {left}")


def put_on(relative):
    path = os.path.join(DATA["content"], relative)
    loaded = cc5_api.load_asset(path)
    if not loaded.get("success", True):
        raise RuntimeError(f"Couldn't load {path}: {loaded}")


def export(path, textures):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    # The Blender preset: with "Default", Blender's FBX importer gets a rest skeleton 10-15 cm off
    # the mesh's joints and a pose on top; with this one the rest pose is the bind pose.
    done = cc5_api.export_fbx(
        path,
        target_tool="Blender",
        sub_d_level=0,
        export_motion=False,
        embed_textures=textures,
        remove_tearline_occlusion=True,
    )
    if not done.get("success") or not os.path.exists(path):
        raise RuntimeError(f"Export of {path} failed: {done}")
    return os.path.getsize(path)


def states():
    """Every body shape to export, in order: [(name, morph weights)]."""
    out = [(face, weights) for face, weights in sorted(FACES.items())]
    for slider in DATA["sliders"]:
        for end in ("neg", "pos"):
            morph = slider.get(end)
            if not morph:
                continue
            # One morph both ways (jaw) goes to -1 and +1; a morph of its own at each end (build:
            # thin, heavy) goes to 1.
            one_morph = slider.get("neg") == slider.get("pos")
            value = -1.0 if end == "neg" and one_morph else 1.0
            out.append((f"{slider['id']}-{end}", {**OWN, morph: value}))
    return out


def run(part, start=0, end=None):
    """Export one part ("base", "states" or "wear"), items start..end of it. Returns what it wrote."""
    take_off()
    set_morphs(OWN)
    written = {}
    if part == "base":
        written["base"] = export(os.path.join(OUT, "base.fbx"), textures=True)
    elif part == "states":
        for name, weights in states()[start:end]:
            set_morphs(weights)
            written[name] = export(os.path.join(OUT, "states", name + ".fbx"), textures=False)
        set_morphs(OWN)
    elif part == "wear":
        for piece in DATA["wear"][start:end]:
            take_off()
            put_on(piece["file"])
            written[piece["id"]] = export(os.path.join(OUT, "wear", piece["id"] + ".fbx"), textures=True)
        take_off()
    else:
        raise ValueError(f"Unknown part {part}: base, states or wear")
    return written
