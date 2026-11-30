"""Tunnels between rooms (docs/dev/fixed-map.md#tunnels): a passage swept along a path.

A tunnel is drawn in the assembly (first_step.py) as a poly curve: its points are the middle of
its floor, in the map's place. This builds it as a room of its own, in that place (its origin is
the map's), so it is laid out at 0, 0, 0 and shipped like any room: art/blender/rooms/<name>.blend
(rebuilt every time: the curve is its source, never edit the .blend) and art/export/rooms/
<name>.glb.

The cross-section is an old stone passage: straight walls to the springing line, then a shallow
barrel vault. Each end is a wall with a doorway through it (to the room it joins, the doorway the
size of that room's door) or, with no doorway, a dead end. A flooded passage has water standing
in it to `water` (a height, map space) wherever its floor dips under that: a dark sheet on top, a
volume under it to wade or swim (docs/dev/player.md).
"""

import math

from mathutils import Vector

import common
from common import kit

# A passage is made of what its depth is (common.DEPTH_SETS): mat-tunnel-<depth>-<use>.
common.add_materials(
    {
        **{f"mat-tunnel-{d}-{use}": dict(sets[use]) for d, sets in common.DEPTH_SETS.items() for use in ("wall", "vault", "floor")},
        "mat-tunnel-water": {"color": (0.035, 0.045, 0.05), "roughness": 0.08},
    }
)


def mat(spec, use):
    """The material of a passage's `use` (wall, vault, floor) on its depth."""
    return f"mat-tunnel-{spec.depth}-{use}"

WALL_T = 0.5  # m of rock behind each collider face
ARC_POINTS = 12  # points across the vault


class Spec:
    """A tunnel: `points`, its floor's middle (Blender axes, map space); `width` wall to wall; the
    walls' height (`spring`) and the vault's `rise` over them; at each end (`ends`, start then
    finish) a doorway (width, height) to the room it joins, or None for a dead end; `water`, the
    height water stands to in it (or None); `depth`, the map's depth it is on."""

    def __init__(self, name, points, width=2.6, spring=2.6, rise=0.9, ends=((2.0, 2.6), None), water=None, depth=1):
        self.name = name
        self.points = [Vector(p) for p in points]
        self.width = width
        self.spring = spring
        self.rise = rise
        self.ends = ends
        self.water = water
        self.depth = depth

    @property
    def half(self):
        return self.width / 2

    def vault_z(self, lateral):
        return self.spring + self.rise * math.sqrt(max(0.0, 1 - (lateral / self.half) ** 2))

    @property
    def apex(self):
        return self.spring + self.rise


def profile(spec):
    """The cross-section, (lateral, z, material) round from the right foot: the right wall, the
    vault over to the left, the left wall, the floor."""
    hw = spec.half
    pts = [(hw, 0.0, mat(spec, "wall"))]
    for k in range(ARC_POINTS + 1):
        lat = hw * math.cos(math.pi * k / ARC_POINTS)
        pts.append((lat, spec.vault_z(lat), mat(spec, "vault") if k < ARC_POINTS else mat(spec, "wall")))
    pts.append((-hw, 0.0, mat(spec, "floor")))
    return pts


def mitred(points):
    """Each corner's right-hand lateral, mitred (longer at a bend, so the width holds)."""
    up = Vector((0, 0, 1))
    out = []
    for i, p in enumerate(points):
        dirs = []
        if i > 0:
            dirs.append((p - points[i - 1]).normalized())
        if i + 1 < len(points):
            dirs.append((points[i + 1] - p).normalized())
        flat = [Vector((d.x, d.y, 0)).normalized() for d in dirs]
        mid = (sum(flat, Vector()) / len(flat)).normalized()
        out.append(mid.cross(up).normalized() / max(0.5, flat[0].dot(mid)))
    return out


def end_wall(mb, spec, origin, lateral, facing, doorway):
    """A wall across the tunnel at `origin`, seen from inside (`facing` into the tunnel), with
    `doorway` (width, height) through its middle, or whole."""
    up = Vector((0, 0, 1))
    hw = spec.half
    at = lambda lat, z: origin + lateral * lat + up * z  # noqa: E731
    W = mat(spec, "wall")
    if doorway is None:
        ring = [at(x, z) for x, z, _ in profile(spec)]
        mb.face(ring, W, facing=facing)
        return
    dw, dh = doorway[0] / 2, doorway[1]
    if dh > spec.spring + 1e-6 or dw > hw - 0.05:
        raise ValueError(f"{spec.name}: a {doorway} doorway doesn't fit its {spec.width} m by {spec.spring} m walls")
    # Either side of the doorway, up to the springing line; over it, the rest of the walls' height.
    mb.face([at(-hw, 0), at(-dw, 0), at(-dw, spec.spring), at(-hw, spec.spring)], W, facing=facing)
    mb.face([at(dw, 0), at(hw, 0), at(hw, spec.spring), at(dw, spec.spring)], W, facing=facing)
    if dh < spec.spring - 1e-6:
        mb.face([at(-dw, dh), at(dw, dh), at(dw, spec.spring), at(-dw, spec.spring)], W, facing=facing)
    # Under the vault.
    arc = [at(hw * math.cos(math.pi * k / ARC_POINTS), spec.vault_z(hw * math.cos(math.pi * k / ARC_POINTS))) for k in range(ARC_POINTS + 1)]
    mb.face(arc, mat(spec, "vault"), facing=facing)


def colliders(coll, root, spec, laterals):
    """Collision along each stretch: the floor (following its slope), each wall from mitre to
    mitre (so neither juts across the passage at a bend), a post at each bend's outside, the
    vault. And across each end, the wall round its doorway."""
    up = Vector((0, 0, 1))
    pts, hw = spec.points, spec.half
    top = spec.apex + 0.4
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        d = b - a
        flat = Vector((d.x, d.y, 0))
        yaw = math.atan2(d.y, d.x)
        pitch = math.atan2(d.z, flat.length)
        run = d.length
        lat = flat.normalized().cross(up)
        mid = (a + b) / 2
        # The floor: a slab under it, a little past each end so the stretches overlap.
        c = mid - up * 0.15 * math.cos(pitch)
        common.col(coll, root, f"col-floor-{i}", (c.x, c.y, c.z), (spec.width + 2 * WALL_T, run + hw, 0.3), yaw=yaw - math.pi / 2, pitch=pitch)
        lo_z, hi_z = min(a.z, b.z) - 0.3, max(a.z, b.z) + top
        for side, s in (("r", 1), ("l", -1)):
            p0 = a + laterals[i] * s * hw
            p1 = b + laterals[i + 1] * s * hw
            e = p1 - p0
            e.z = 0
            centre = (p0 + p1) / 2 + lat * s * WALL_T / 2
            common.col(coll, root, f"col-wall-{side}-{i}", (centre.x, centre.y, (lo_z + hi_z) / 2), (e.length, WALL_T, hi_z - lo_z), yaw=math.atan2(e.y, e.x))
        # The vault: a slab over the middle, and lower towards the walls.
        for k, (l0, l1, z0) in enumerate(((-hw, hw, spec.apex), (0.6 * hw, hw, spec.vault_z(0.6 * hw)), (-hw, -0.6 * hw, spec.vault_z(0.6 * hw)))):
            c = mid + lat * ((l0 + l1) / 2)
            z_lo = min(a.z, b.z) + z0
            z_hi = max(a.z, b.z) + top
            common.col(coll, root, f"col-vault-{k}-{i}", (c.x, c.y, (z_lo + z_hi) / 2), (run + 0.2, l1 - l0, z_hi - z_lo), yaw=yaw)
    for i in range(1, len(pts) - 1):
        # The outside of a bend: the two walls part behind their faces; a post fills the gap.
        turn = (pts[i] - pts[i - 1]).cross(pts[i + 1] - pts[i]).z
        s = -1 if turn > 0 else 1  # turning left, the outside is on the right
        p = pts[i] + laterals[i] * s * (hw + WALL_T / 2)
        common.col(coll, root, f"col-post-{i}", (p.x, p.y, pts[i].z + top / 2), (WALL_T, WALL_T, top + 0.3))
    for which, (p, q), doorway in (("start", (pts[0], pts[1]), spec.ends[0]), ("end", (pts[-1], pts[-2]), spec.ends[1])):
        out = Vector((p.x - q.x, p.y - q.y, 0)).normalized()
        lat = out.cross(up)
        yaw = math.atan2(lat.y, lat.x)
        # Round a doorway, no deeper than the room's own doorway (its reveal) behind it.
        thick = WALL_T if doorway is None else 0.3
        centre = p + out * thick / 2

        def slab(name, l0, l1, z0, z1):
            c = centre + lat * ((l0 + l1) / 2)
            common.col(coll, root, name, (c.x, c.y, p.z + (z0 + z1) / 2), (l1 - l0, thick, z1 - z0), yaw=yaw)

        if doorway is None:
            slab(f"col-{which}", -hw - WALL_T, hw + WALL_T, -0.3, top)
        else:
            dw, dh = doorway[0] / 2, doorway[1]
            slab(f"col-{which}-0", -hw - WALL_T, -dw, -0.3, top)
            slab(f"col-{which}-1", dw, hw + WALL_T, -0.3, top)
            slab(f"col-{which}-2", -dw, dw, dh, top)


def water(mb, coll, root, spec):
    """Where the floor dips under `spec.water`: a sheet of water over each stretch, and a volume under
    it. Each stretch's run past a bend by half the width, so the sheets meet."""
    up = Vector((0, 0, 1))
    pts, hw, w = spec.points, spec.half, spec.water
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        if a.z >= w and b.z >= w:
            continue
        t0, t1 = 0.0, 1.0
        if a.z >= w:
            t0 = (w - a.z) / (b.z - a.z)
        elif b.z >= w:
            t1 = (w - a.z) / (b.z - a.z)
        d = b - a
        along = Vector((d.x, d.y, 0)).normalized()
        lat = along.cross(up)
        p0, p1 = a + d * t0, b - d * (1 - t1)
        if t0 == 0.0 and i > 0:
            p0 = p0 - along * hw
        if t1 == 1.0 and i + 2 < len(pts):
            p1 = p1 + along * hw
        corners = [p0 - lat * hw, p1 - lat * hw, p1 + lat * hw, p0 + lat * hw]
        mb.face([(c.x, c.y, w) for c in corners], "mat-tunnel-water", facing=(0, 0, 1))
        lo = (min(c.x for c in corners), min(c.y for c in corners), min(p0.z, p1.z) - 0.1)
        hi = (max(c.x for c in corners), max(c.y for c in corners), w)
        kit.vol_box(coll, root, f"vol-water-{i}", lo, hi)


def build(spec):
    """Build the tunnel into the (empty) scene: its collection, mesh and colliders."""
    common.empty_scene()
    coll, root = common.room_collection(spec.name)
    mb = kit.MeshBuilder(spec.name + "-mesh")
    laterals = mitred(spec.points)
    frames = common.polyline_frames([tuple(p) for p in spec.points], step=1.5)
    common.sweep(mb, profile(spec), frames)
    p0, p1 = spec.points[0], spec.points[1]
    q0, q1 = spec.points[-1], spec.points[-2]
    end_wall(mb, spec, p0, laterals[0], (p1 - p0).normalized(), spec.ends[0])
    end_wall(mb, spec, q0, -laterals[-1], (q1 - q0).normalized(), spec.ends[1])
    if spec.water is not None:
        water(mb, coll, root, spec)
    mb.finish(coll, root)
    colliders(coll, root, spec, laterals)
    return coll
