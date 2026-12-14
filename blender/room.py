# Box 42: the trackside booth for 42 Wrapped.
# One script builds the room, renders review stills, and bakes + exports it for the web.
#
#   blender -b --factory-startup --python room.py -- still <out.png> [hub|dock|wide] [samples] [width]
#   blender -b --factory-startup --python room.py -- bake <outdir> [samples]
#   blender -b --factory-startup --python room.py -- coins <outdir> [samples] [size]   (the gate's coins)
#
# Design rules (keep them when adding objects):
#   - Lens 50 mm on a 36 mm sensor, camera at screen height: a product shot, no wide-angle stretch.
#   - Everything is a toy: generous bevels, no razor edges, chunky proportions.
#   - One hue family (42 lavender) with the terminal as the most saturated object; gold and magenta are accents.
#   - Key = warm low sun from front-left through an off-screen window (gobo); fill = cool violet sky; the track glows behind.
#   - Names: S_ static, M_ mover (baked, animated in the app), K_ keyboard key, D_ dynamic (not baked).
#   - A light the app drives (a lamp, a pip, a halo) is a D_ part made with lit(): it glows in a review still and is
#     plain in the bake, so its glow is never baked into what stands around it.
import bpy, bmesh, math, sys, json, os, random, re
import numpy as np
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, "tex")
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["still", "/tmp/room.png"]
MODE = argv[0]
random.seed(42)
LOOK = os.environ.get("LOOK", "std")
K = dict(agx=dict(sun=10.0, world=0.30, fill=300, back=1.15, neon=9.0), std=dict(sun=3.6, world=0.42, fill=150, back=0.85, neon=5.0))[LOOK]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col = scene.collection


# ---------------------------------------------------------------- colour + materials
def lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgb(h, a=1.0):
    h = h.lstrip("#")
    return (lin(int(h[0:2], 16) / 255), lin(int(h[2:4], 16) / 255), lin(int(h[4:6], 16) / 255), a)


PAL = dict(
    wall="#F8F3FF", desk="#C4AEF5", shell="#9A63F7", shell_dk="#6C41CC", ink="#2B1F36", glass="#150B1C",
    cream="#FBF5FF", gold="#FFD27A", magenta="#EA33FF", lav="#B677FF", soft="#F2A3E4", mint="#83EDC5",
    red="#FC0A52", btc="#F7931A", eth="#7C8FF0", sol="#2B2140", ticket="#FFD27A",
)
MATS = {}


def mat(name, h, rough=0.5, metal=0.0, spec=0.5, emit=None, estr=0.0, trans=0.0, coat=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgb(h)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = spec
    if emit:
        b.inputs["Emission Color"].default_value = rgb(emit)
        b.inputs["Emission Strength"].default_value = estr
    if trans:
        b.inputs["Transmission Weight"].default_value = trans
        b.inputs["IOR"].default_value = 1.47
    if coat:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.08
    MATS[name] = m
    return m


def img_mat(name, path, emit=0.0, alpha=False, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if emit:
        nt.links.new(t.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emit
    if alpha:
        nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = rough
    MATS[name] = m
    return m


# ---------------------------------------------------------------- mesh helpers
def new_ob(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def finish(ob, bevel=0.0, seg=3, m=None, atlas=None, angle=40, parent=None, loc=None, rot=None):
    if loc is not None:
        ob.location = loc
    if rot is not None:
        ob.rotation_euler = rot
    if m is not None:
        ob.data.materials.append(m)
    for p in ob.data.polygons:
        p.use_smooth = True
    if bevel > 0:
        b = ob.modifiers.new("bevel", "BEVEL")
        b.width = bevel
        b.segments = seg
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(angle)
    w = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    w.keep_sharp = True
    w.weight = 60
    if atlas:
        ob["atlas"] = atlas
    if parent is not None:
        ob.parent = parent
    return ob


def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.012, seg=3, m=None, atlas=None, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    return finish(new_ob(name, bm), bevel, seg, m, atlas, parent=parent, loc=loc, rot=rot)


def cyl(name, r, h, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.006, seg=3, m=None, atlas=None, verts=64, r2=None, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=h)
    return finish(new_ob(name, bm), bevel, seg, m, atlas, parent=parent, loc=loc, rot=rot)


def ball(name, r, loc=(0, 0, 0), m=None, atlas=None, parent=None, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return finish(new_ob(name, bm), 0, 0, m, atlas, parent=parent, loc=loc)


def rrect_pts(w, h, r, n=10):
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def rrect(name, w, h, d, r, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.004, seg=2, m=None, atlas=None, parent=None):
    """Rounded rectangle in the XZ plane (facing -Y), d thick along Y."""
    bm = bmesh.new()
    pts = rrect_pts(w, h, r)
    f = [bm.verts.new((x, -d / 2, z)) for x, z in pts]
    b = [bm.verts.new((x, d / 2, z)) for x, z in pts]
    bm.faces.new(f)
    bm.faces.new(list(reversed(b)))
    n = len(pts)
    for i in range(n):
        bm.faces.new((f[i], b[i], b[(i + 1) % n], f[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(new_ob(name, bm), bevel, seg, m, atlas, parent=parent, loc=loc, rot=rot)


def screen_glass(name, w, h, bulge, loc, m, atlas, n=6.5, nx=28, nz=22):
    """A CRT face: a grid mapped onto a superellipse outline, bulging toward the viewer (-Y)."""
    bm = bmesh.new()
    grid = []
    for j in range(nz + 1):
        row = []
        for i in range(nx + 1):
            u, v = -1 + 2 * i / nx, -1 + 2 * j / nz
            mch = max(abs(u), abs(v))
            ln = math.hypot(u, v) or 1.0
            dx, dz = u / ln, v / ln
            rho = (abs(dx) ** n + abs(dz) ** n) ** (-1.0 / n) if mch > 0 else 0.0
            x, z = mch * rho * dx * w / 2, mch * rho * dz * h / 2
            y = -bulge * (1 - (x / (w / 2)) ** 2) * (1 - (z / (h / 2)) ** 2)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_ob(name, bm)
    # make sure the face looks at the camera (-Y)
    if sum(p.normal.y for p in ob.data.polygons) > 0:
        ob.data.flip_normals()
    return finish(ob, 0, 0, m, atlas, loc=loc)


def tube(name, pts, radius, m=None, atlas=None, res=6, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    cu = bpy.data.curves.new(name + "_c", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, co in zip(sp.points, pts):
        p.co = (co[0], co[1], co[2], 1)
    tmp = bpy.data.objects.new(name + "_c", cu)
    col.objects.link(tmp)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    me.name = name
    bpy.data.objects.remove(tmp)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    for p in ob.data.polygons:
        p.use_smooth = True
    if m is not None:
        ob.data.materials.append(m)
    if atlas:
        ob["atlas"] = atlas
    ob.location = loc
    ob.rotation_euler = rot
    if parent is not None:
        ob.parent = parent
    return ob


def plane(name, w, h, loc, rot=(0, 0, 0), m=None, parent=None):
    """Plane in XZ facing -Y with UVs 0..1 (u right, v up)."""
    bm = bmesh.new()
    vs = [bm.verts.new(c) for c in ((-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2))]
    f = bm.faces.new(vs)
    uv = bm.loops.layers.uv.new("UVMap")
    for lp, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        lp[uv].uv = c
    ob = new_ob(name, bm)
    if sum(p.normal.y for p in ob.data.polygons) > 0:
        ob.data.flip_normals()
    ob.location = loc
    ob.rotation_euler = rot
    if m is not None:
        ob.data.materials.append(m)
    if parent is not None:
        ob.parent = parent
    return ob


def empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.05
    col.objects.link(e)
    e.location = loc
    e.rotation_euler = rot
    if parent is not None:
        e.parent = parent
    return e


CUTTERS = []


def cut(target, cutter):
    """Boolean difference; must be called before finish() adds the bevel, so move it to the top of the stack."""
    md = target.modifiers.new("cut", "BOOLEAN")
    md.operation = "DIFFERENCE"
    md.solver = "EXACT"
    md.object = cutter
    # booleans first, then bevel, then weighted normals
    n = len(target.modifiers)
    first_non_bool = next(i for i, x in enumerate(target.modifiers) if x.type != "BOOLEAN")
    target.modifiers.move(n - 1, first_non_bool)
    cutter.display_type = "WIRE"
    cutter.hide_render = True
    cutter.modifiers.clear()
    CUTTERS.append(cutter)


def finalize():
    """Apply every modifier, then drop the cutters."""
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    done = []
    for ob in list(scene.objects):
        if ob.type != "MESH" or ob in CUTTERS or not ob.modifiers:
            continue
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        done.append((ob, me))
    for ob, me in done:
        ob.modifiers.clear()
        ob.data = me
    for c in CUTTERS:
        bpy.data.objects.remove(c)
    CUTTERS.clear()
    bpy.context.view_layer.update()


def catmull(P, per=10):
    out = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
    out.append(P[-1])
    return out


def svg_polys(d, steps=8):
    """The closed outlines of an SVG path (absolute M L H V C Z): [[(x, y), ...], ...]. A curve becomes short runs."""
    out, cur, nums, cmd, x, y = [], [], [], "", 0.0, 0.0
    for tok in re.findall(r"[A-Za-z]|-?\d*\.?\d+", d):
        if tok.isalpha():
            assert tok in "MLHVCZ", "this reader takes absolute M L H V C Z only, got " + tok
            cmd = tok
            if tok == "Z":
                if len(cur) > 1 and (Vector(cur[0]) - Vector(cur[-1])).length < 1e-6:
                    cur.pop()
                out.append(cur)
                cur = []
            continue
        nums.append(float(tok))
        if cmd in "ML" and len(nums) == 2:
            x, y = nums
            pts = [(x, y)]
        elif cmd == "H" and len(nums) == 1:
            x = nums[0]
            pts = [(x, y)]
        elif cmd == "V" and len(nums) == 1:
            y = nums[0]
            pts = [(x, y)]
        elif cmd == "C" and len(nums) == 6:
            (x1, y1), (x2, y2), (x3, y3) = nums[0:2], nums[2:4], nums[4:6]
            pts = []
            for k in range(1, steps + 1):
                t = k / steps
                u = 1 - t
                pts.append((u ** 3 * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3, u ** 3 * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3))
            x, y = x3, y3
        else:
            continue
        nums = []
        cur.extend(pts)
        if cmd == "M":
            cmd = "L"
    return out


def fit(polys, width, zc=0.0):
    """Outlines in SVG units (y down), centred on x = 0 and z = zc, `width` metres wide, z up."""
    x0, x1 = min(v[0] for p in polys for v in p), max(v[0] for p in polys for v in p)
    y0, y1 = min(v[1] for p in polys for v in p), max(v[1] for p in polys for v in p)
    k = width / (x1 - x0)
    return [[((x - (x0 + x1) / 2) * k, zc - (y - (y0 + y1) / 2) * k) for x, y in p] for p in polys]


def binance_mark():
    return svg_polys(re.search(r'<path d="([^"]+)"', open(os.path.join(TEX, "binance-mark.svg")).read()).group(1))


def binance_word(which):
    """The letters of the official lockup: "BINANCE" (they share a path with the mark, which is cut away) or "WALLET"."""
    svg = open(os.path.join(TEX, "binance-wallet-logo.svg")).read()
    if which == "WALLET":
        return [p for d in re.findall(r'<path d="([^"]+)" fill="white"', svg) for p in svg_polys(d)]
    both = svg_polys(re.search(r'<path d="([^"]+)" fill="#F0B90B"', svg).group(1))
    return [p for p in both if min(v[0] for v in p) > 14.0]  # the mark spans 0 to 13.07


def raised(name, polys, depth, m, atlas, parent, loc, bevel=0.0008):
    """Official outlines as a solid: closed 2D outlines (x right, y up, metres) standing in the XZ plane and raised
    toward -Y by depth. An outline inside another is a hole. The edge is eased by a small bevel, and the outline is
    pulled in by the same amount so the mark keeps its drawn size."""
    def area(p):
        return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2

    cu = bpy.data.curves.new(name + "_c", "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = depth / 2 - bevel
    cu.bevel_depth = bevel
    cu.bevel_resolution = 2
    cu.offset = -bevel
    for poly in polys:
        # one winding for every outer outline, the other for holes, so the offset pulls them all the same way
        inside = any(q is not poly and abs(area(q)) > abs(area(poly)) and min(v[0] for v in q) <= poly[0][0] <= max(v[0] for v in q) and min(v[1] for v in q) <= poly[0][1] <= max(v[1] for v in q) for q in polys)
        if (area(poly) > 0) == inside:
            poly = list(reversed(poly))
        sp = cu.splines.new("POLY")
        sp.points.add(len(poly) - 1)
        for p, (x, y) in zip(sp.points, poly):
            p.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    tmp = bpy.data.objects.new(name + "_c", cu)
    col.objects.link(tmp)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    me.name = name
    bpy.data.objects.remove(tmp)
    me.transform(Matrix.Rotation(math.pi / 2, 4, "X"))  # the curve's plane stands up; its extrusion faces -Y
    drawn = max(v[0] for p in polys for v in p) - min(v[0] for p in polys for v in p)
    built = max(v.co.x for v in me.vertices) - min(v.co.x for v in me.vertices)
    assert abs(built - drawn) < 0.0004, f"{name}: the bevel changed the mark's width ({drawn:.4f} drawn, {built:.4f} built)"
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(35))
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    ob.data.materials.append(m)
    if atlas:
        ob["atlas"] = atlas
    ob.location = loc
    ob.parent = parent
    return ob


def wrap(ob, surf, depth):
    """Bend a raised mark onto a curved body: surf(x, z) gives the body's surface point and outward normal there.
    The mark's back sinks 0.3 mm into the body and its face stands depth proud of it."""
    for v in ob.data.vertices:
        p, nrm = surf(v.co.x, v.co.z)
        v.co = p + nrm * (depth / 2 - v.co.y - 0.0003)
    return ob


FONTS = {}


def lettering(name, body, size, depth, m, atlas, parent, loc, shear=0.0, track=1.0, align="CENTER", font="BarlowCondensed-800.ttf"):
    """Raised letters in one of the app's own faces (public/fonts), standing in the XZ plane and facing -Y: the name
    on a prop, as a solid that takes the bake. loc is the middle of the line's height, at its left end, centre or
    right end, as align says. The edge is eased, and the outline pulled in by as much, so the weight stays as drawn."""
    if font not in FONTS:
        FONTS[font] = bpy.data.fonts.load(os.path.join(HERE, "..", "public", "fonts", font))
    bev = depth * 0.12
    cu = bpy.data.curves.new(name + "_c", "FONT")
    cu.body = body
    cu.font = FONTS[font]
    cu.size = size
    cu.shear = shear
    cu.space_character = track
    cu.align_x = align
    cu.align_y = "CENTER"
    cu.extrude = depth / 2 - bev
    cu.bevel_depth = bev
    cu.bevel_resolution = 1
    cu.offset = -bev
    cu.resolution_u = 6
    tmp = bpy.data.objects.new(name + "_c", cu)
    col.objects.link(tmp)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    me.name = name
    bpy.data.objects.remove(tmp)
    me.transform(Matrix.Rotation(math.pi / 2, 4, "X"))  # the line stands up; its face looks at -Y
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(35))
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    ob.data.materials.append(m)
    if atlas:
        ob["atlas"] = atlas
    ob.location = loc
    ob.parent = parent
    return ob


def lit(name, h, strength, off="#4A3A5E"):
    """A light the app drives. In a review still it glows as it will when it is on; in the bake it is plain and
    unlit, so nothing around it carries a glow the app cannot switch off."""
    if MODE == "bake":
        return mat(name + "_off", off, rough=0.5)
    return mat(name, h, rough=0.35, emit=h, estr=strength)


def lathe(name, prof, m, parent, n=56, sharp=35):
    """A body turned about Z: prof = [(radius, z), ...] from the bottom centre to the top centre (radius 0 at both)."""
    bm = bmesh.new()
    rings = [[bm.verts.new((0, 0, z))] if r < 1e-6 else [bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)] for r, z in prof]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1 and len(b) > 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1 and len(a) > 1:
                bm.faces.new((a[i], a[j], b[0]))
            elif len(a) > 1:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_ob(name, bm)
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.set_sharp_from_angle(angle=math.radians(sharp))
    ob.data.materials.append(m)
    ob.parent = parent
    return ob


# the 42 scrawl: centreline traced from 42's official logo PNG (98 x 56 px), see 42space-brand/BRAND.md
SCRAWL = [(22.4, 41.85), (29.3, 36.1), (38.05, 28.9), (46.4, 22.0), (53.45, 16.3), (56.0, 14.0), (52.9, 15.7), (46.4, 18.9), (40.15, 21.7), (32.3, 24.3), (22.75, 26.5), (12.7, 28.0), (9.7, 27.8), (21.1, 28.0), (35.5, 27.95), (51.0, 27.5), (57.3, 26.0), (61.8, 24.1), (66.4, 20.9), (69.8, 18.1), (75.05, 15.3), (80.1, 14.0), (83.9, 14.6), (85.2, 15.75), (85.6, 17.85), (84.25, 20.7), (77.45, 25.7), (71.05, 30.1), (63.75, 34.9), (58.35, 38.5), (53.4, 41.9), (56.1, 42.5), (72.8, 42.5), (88.8, 42.5)]

META = {}

# ---------------------------------------------------------------- layout constants (metres; X right, Y away from camera, Z up; desk top = 0)
WALL_Y = 0.72
WIN_X1, WIN_Z0 = 0.47, 0.25  # window's right jamb and sill height
MON = Vector((0.10, 0.20, 0.0))  # terminal footprint centre
BASE_H = 0.165
SHELL = (0.70, 0.56, 0.62)  # monitor shell w, d, h
SHELL_Z0 = BASE_H + 0.03
SCR_W, SCR_H = 0.515, 0.396  # visible screen (4:3-ish)
TROPHY_X = -0.385  # on the sill; the Blitz board stands on its left
# Centre of the screen on the front face. The recess (screen + 0.085) must sit inside the flat of the front:
# about 5 cm of bezel at the sides, 6 at the top, 8 at the chin. With 1 cm at the top the recess broke through
# the top edge and the monitor read as cut off.
SCR_C = Vector((MON.x, MON.y - SHELL[1] / 2, SHELL_Z0 + 0.32))
assert SHELL_Z0 + SHELL[2] - (SCR_C.z + (SCR_H + 0.085) / 2) > 0.05, "top bezel too thin"


def build_room():
    m_wall = mat("wall", PAL["wall"], rough=0.92)
    m_desk = mat("desk", PAL["desk"], rough=0.5)
    m_trim = mat("trim", PAL["cream"], rough=0.6)
    box("S_desk", (5.2, 1.46, 0.10), (0, -0.01, -0.05), bevel=0.035, seg=5, m=m_desk, atlas="ROOM")
    # under the desk: a counter front with drawers (only a phone's tall frame sees it)
    m_apron = mat("apron", "#A98BEA", rough=0.55)
    box("S_apron", (5.2, 0.06, 1.5), (0, -0.66, -0.85), bevel=0.0, m=m_apron, atlas="ROOM")
    for i, x in enumerate((-1.62, -0.54, 0.54, 1.62)):
        rrect(f"S_drawer_{i}", 0.98, 0.34, 0.03, 0.03, (x, -0.70, -0.34), bevel=0.008, seg=3, m=m_desk, atlas="ROOM")
        cyl(f"S_drawer_knob_{i}", 0.03, 0.03, (x, -0.728, -0.34), rot=(math.pi / 2, 0, 0), bevel=0.008, m=mat("gold", PAL["gold"], rough=0.35), atlas="ROOM")
        rrect(f"S_drawer2_{i}", 0.98, 0.52, 0.03, 0.03, (x, -0.70, -0.84), bevel=0.008, seg=3, m=m_desk, atlas="ROOM")
        cyl(f"S_drawer2_knob_{i}", 0.03, 0.03, (x, -0.728, -0.84), rot=(math.pi / 2, 0, 0), bevel=0.008, m=mat("gold", PAL["gold"], rough=0.35), atlas="ROOM")
    # wall: the pier right of the window, the strip under it; the opening runs off frame to the left and top
    box("S_wall_pier", (2.7, 0.12, 3.4), (WIN_X1 + 1.35, WALL_Y + 0.06, 1.2), bevel=0.0, m=m_wall, atlas="ROOM")
    box("S_wall_low", (4.4, 0.12, 0.9), (WIN_X1 - 2.2, WALL_Y + 0.06, WIN_Z0 - 0.45), bevel=0.0, m=m_wall, atlas="ROOM")
    # frame: jamb, sill board, mullion
    box("S_win_jamb", (0.075, 0.17, 2.7), (WIN_X1 + 0.0, WALL_Y + 0.03, WIN_Z0 + 1.35), bevel=0.02, seg=4, m=m_trim, atlas="ROOM")
    box("S_win_sill", (4.5, 0.30, 0.04), (WIN_X1 - 2.2, WALL_Y - 0.05, WIN_Z0), bevel=0.016, seg=4, m=m_trim, atlas="ROOM")
    box("S_win_mullion", (0.05, 0.10, 2.7), (-1.02, WALL_Y + 0.05, WIN_Z0 + 1.35), bevel=0.016, seg=4, m=m_trim, atlas="ROOM")
    # the track outside: a still of 42's brand loop for review renders and for the bounce colour (the app plays the loop here)
    bw, bh = 5.9, 5.9 * 720 / 1274
    bc = Vector((-1.22, 3.5, 0.93))
    bd = plane("X_backdrop", bw, bh, bc, m=img_mat("backdrop", os.path.join(TEX, "track-still.png"), emit=K["back"], rough=1.0))
    META["backdrop"] = dict(center=list(bc), w=bw, h=bh)


def fillet_profile(pts, radii, k=5):
    """Round the inside corners of a 2D polyline. pts = [(s, d), ...]; radii = one per inside corner (0 keeps it sharp)."""
    out = [tuple(pts[0])]
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[i + 1])
        r = radii[i - 1]
        if r <= 0:
            out.append(tuple(p1))
            continue
        a, b = (p0 - p1).normalized(), (p2 - p1).normalized()
        half = a.angle(b) / 2
        t = min(r / math.tan(half), (p0 - p1).length * 0.49, (p2 - p1).length * 0.49)
        rr = t * math.tan(half)
        centre = p1 + (a + b).normalized() * (rr / math.sin(half))
        v0, v1 = p1 + a * t - centre, p1 + b * t - centre
        a0, a1 = math.atan2(v0.y, v0.x), math.atan2(v1.y, v1.x)
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        for j in range(k + 1):
            th = a0 + da * j / k
            out.append((centre.x + rr * math.cos(th), centre.y + rr * math.sin(th)))
    out.append(tuple(pts[-1]))
    return out


def monitor_shell(name, m):
    """The monitor's moulded shell: one loft of rounded-rectangle rings, from the back, round the front edge, across
    the bezel and down two drafted steps to the glass. No booleans and no bevel modifier, so every fillet is a
    clean ring and the whole front (bezel, steps, walls) unwraps as ONE island seen from the front: no seams
    where the docked camera looks. The walls are drafted (sloped), as on a real moulding, which is also what lets
    a front projection give them texels."""
    W, D, H = SHELL
    cx, cz = MON.x, SHELL_Z0 + H / 2
    yf, yb = MON.y - D / 2, MON.y + D / 2
    n = 12  # points per corner arc
    Ro, rf, k = 0.03, 0.018, 6  # silhouette corner radius, front edge fillet, fillet segments

    def ring(w, h, r, x0, z0, y):
        return [(x0 + x, y, z0 + z) for x, z in rrect_pts(w, h, max(r, 0.0006), n)]

    rings = [ring(W, H, Ro, cx, cz, yb), ring(W, H, Ro, cx, cz, yf + rf)]
    for j in range(1, k + 1):
        a = math.pi / 2 * j / k
        ins = rf * (1 - math.cos(a))
        rings.append(ring(W - 2 * ins, H - 2 * ins, Ro - ins, cx, cz, yf + rf * (1 - math.sin(a))))
    # outer step: lip, drafted wall down 15 mm, floor
    w1, h1, r1 = SCR_W + 0.085, SCR_H + 0.085, 0.06
    prof = fillet_profile([(-0.008, 0.0), (0.0, 0.0), (0.012, 0.015), (0.020, 0.015)], (0.005, 0.005), 5)[:-1]
    for s_, d_ in prof:
        rings.append(ring(w1 - 2 * s_, h1 - 2 * s_, r1 - s_, SCR_C.x, SCR_C.z, yf + d_))
    # inner step: floor, lip, drafted wall down to 45 mm (the glass crosses it at about 40)
    w2, h2, r2 = SCR_W + 0.012, SCR_H + 0.012, 0.046
    prof = fillet_profile([(-0.0175, 0.015), (-0.010, 0.015), (0.0, 0.045)], (0.004,), 5)[1:]
    for s_, d_ in prof:
        rings.append(ring(w2 - 2 * s_, h2 - 2 * s_, r2 - s_, SCR_C.x, SCR_C.z, yf + d_))

    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("bake")
    N = len(rings[0])
    vr = [[bm.verts.new(c) for c in rg] for rg in rings]
    # arc length along the silhouette, for the side band's unwrap
    acc = [0.0]
    for j in range(N):
        acc.append(acc[-1] + (Vector(rings[1][(j + 1) % N]) - Vector(rings[1][j])).length)
    S = 0.84 / W  # the front island: 84% of the sheet's width
    for i in range(len(rings) - 1):
        for j in range(N):
            j1 = (j + 1) % N
            f = bm.faces.new((vr[i][j], vr[i][j1], vr[i + 1][j1], vr[i + 1][j]))
            f.smooth = True
            for lp, (ri, rj) in zip(f.loops, ((i, j), (i, j1), (i + 1, j1), (i + 1, j))):
                co = lp.vert.co
                if i == 0:  # side band: unrolled round the silhouette, back edge up
                    t = (acc[rj] if not (rj == 0 and j1 == 0) else acc[N]) / acc[N]
                    lp[uv].uv = (0.02 + 0.96 * t, 0.79 + (0.19 if ri == 0 else 0.0))
                else:  # everything facing the viewer: a straight front projection
                    lp[uv].uv = (0.02 + (co.x - (cx - W / 2)) * S, 0.02 + (co.z - (cz - H / 2)) * S)
    cap = bm.faces.new(list(reversed(vr[0])))
    for lp in cap.loops:
        lp[uv].uv = (0.985 + 0.01 * (lp.vert.co.x - cx) / W, 0.985 + 0.01 * (lp.vert.co.z - cz) / H)
    for e in bm.edges:
        if all(v in vr[0] for v in e.verts):
            e.smooth = False  # the back edge stays sharp, so the cap does not bend the side walls' normals
    ob = new_ob(name, bm)
    ob.data.materials.append(m)
    wn = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    wn.weight = 60
    ob["atlas"] = "SHELL"
    ob["own_uv"] = 1
    return ob


def build_terminal():
    m_shell = mat("shell", PAL["shell"], rough=0.42)
    m_dk = mat("shell_dk", PAL["shell_dk"], rough=0.45)
    m_ink = mat("ink", PAL["ink"], rough=0.6)
    m_glass = mat("glass", "#0B0610", rough=0.22, spec=0.35, coat=0.25)
    m_cream = mat("cream", PAL["cream"], rough=0.55)
    # base unit
    bz = BASE_H / 2
    base = box("S_base", (0.76, 0.60, BASE_H), (MON.x, MON.y, bz), bevel=0.028, seg=5, m=m_shell, atlas="HERO")
    fy = MON.y - 0.30  # base front face
    # vent grille on the left third
    for i in range(7):
        c = box("cut", (0.013, 0.05, 0.085), (MON.x - 0.31 + i * 0.027, fy, bz + 0.004), bevel=0)
        cut(base, c)
    # ticket slot on the right: a darker lip with a deep slit
    slot_c = Vector((MON.x + 0.17, fy, bz + 0.012))
    lip = rrect("S_slot_lip", 0.345, 0.062, 0.03, 0.022, (slot_c.x, fy - 0.006, slot_c.z), bevel=0.006, seg=3, m=m_dk, atlas="HERO")
    c = box("cut", (0.282, 0.08, 0.016), (slot_c.x, fy - 0.01, slot_c.z), bevel=0)
    cut(lip, c)
    c = box("cut", (0.282, 0.2, 0.016), (slot_c.x, fy + 0.02, slot_c.z), bevel=0)
    cut(base, c)
    box("S_slot_dark", (0.29, 0.02, 0.03), (slot_c.x, fy + 0.13, slot_c.z), bevel=0, m=m_ink, atlas="HERO")
    META["slot"] = dict(center=list(slot_c), w=0.282)
    # button + LED
    cyl("S_btn", 0.016, 0.014, (MON.x - 0.075, fy - 0.004, bz - 0.03), rot=(math.pi / 2, 0, 0), bevel=0.004, m=mat("red", PAL["red"], rough=0.35), atlas="HERO")
    cyl("S_led", 0.007, 0.008, (MON.x - 0.03, fy - 0.002, bz - 0.03), rot=(math.pi / 2, 0, 0), bevel=0.002, m=mat("mint_led", PAL["mint"], rough=0.3, emit=PAL["mint"], estr=2.5), atlas="HERO")
    # neck
    box("S_neck", (0.44, 0.36, 0.036), (MON.x, MON.y + 0.02, BASE_H + 0.014), bevel=0.012, seg=3, m=m_dk, atlas="HERO")
    # monitor shell with a stepped recess for the screen (its own atlas: it fills the frame when docked)
    monitor_shell("S_shell", m_shell)
    front = MON.y - SHELL[1] / 2
    # the glass tucks in behind the bezel: its superellipse must enclose the opening's round corners, or the
    # cavity behind shows as a bright nick at each corner
    screen_glass("S_screen", SCR_W + 0.07, SCR_H + 0.07, 0.012, (SCR_C.x, front + 0.04, SCR_C.z), m_glass, "HERO")
    META["screen"] = dict(center=[SCR_C.x, front + 0.03, SCR_C.z], w=SCR_W, h=SCR_H, radius=0.04)
    # chin: brand plate + power button
    chin_z = SHELL_Z0 + 0.052
    rrect("S_plate", 0.12, 0.026, 0.006, 0.008, (MON.x - 0.215, front - 0.001, chin_z), bevel=0.002, m=m_dk, atlas="HERO")
    cyl("S_power", 0.013, 0.01, (MON.x + 0.265, front - 0.002, chin_z), rot=(math.pi / 2, 0, 0), bevel=0.003, m=m_cream, atlas="HERO")
    rrect("S_mat", 1.02, 0.40, 0.006, 0.03, (MON.x - 0.05, -0.415, 0.003), rot=(-math.pi / 2, 0, math.radians(-4.0)), bevel=0.002, seg=2, m=mat("mat", "#A88EEC", rough=0.8), atlas="ROOM")
    # keyboard: a tilted wedge with chunky keys, turned a few degrees off axis
    kb = empty("KB", (MON.x - 0.05, -0.43, 0.0), rot=(math.radians(5.0), 0, math.radians(-4.0)))
    box("S_kb_body", (0.70, 0.235, 0.034), (0, 0, 0.021), bevel=0.012, seg=4, m=m_cream, atlas="HERO", parent=kb)
    m_key = mat("key", "#FFFFFF", rough=0.5)
    m_key_l = mat("key_lav", PAL["lav"], rough=0.45)
    m_key_g = mat("key_gold", PAL["gold"], rough=0.45)
    pitch, kw, kh = 0.0465, 0.039, 0.016
    k = 0
    for r in range(4):
        cols = 14
        for c_ in range(cols):
            if r == 0 and 4 <= c_ <= 9:
                continue  # space bar row gap
            x = (c_ - (cols - 1) / 2) * pitch
            y = -0.07 + r * pitch
            mk = m_key_l if (r == 3 and c_ in (0,)) or (r == 1 and c_ == 13) else m_key
            box(f"K_{k:02d}", (kw, kw, kh), (x, y, 0.038 + kh / 2), bevel=0.006, seg=3, m=mk, atlas="HERO", parent=kb)
            k += 1
    box("K_space", (pitch * 6 - 0.0075, kw, kh), (0, -0.07, 0.038 + kh / 2), bevel=0.006, seg=3, m=m_key_g, atlas="HERO", parent=kb)
    META["keys"] = k


def build_printer():
    m_body = mat("cream", PAL["cream"], rough=0.55)
    m_cap = mat("shell_dk", PAL["shell_dk"], rough=0.45)
    m_ink = mat("ink", PAL["ink"], rough=0.6)
    px, py = -0.68, -0.05  # (the left group sits 11 cm further left than at first, to seat the Binance Wallet block beside the terminal)
    body = box("S_printer", (0.34, 0.26, 0.14), (px, py, 0.07), bevel=0.03, seg=5, m=m_body, atlas="HERO")
    cap = box("S_printer_cap", (0.31, 0.16, 0.04), (px, py + 0.03, 0.147), bevel=0.016, seg=4, m=m_cap, atlas="HERO")
    c = box("cut", (0.252, 0.015, 0.2), (px, py + 0.03, 0.165), rot=(math.radians(-10), 0, 0), bevel=0)
    cut(cap, c)
    c = box("cut", (0.252, 0.015, 0.2), (px, py + 0.03, 0.165), rot=(math.radians(-10), 0, 0), bevel=0)
    cut(body, c)
    # front: dial + status light + a little tray lip
    cyl("S_printer_dial", 0.028, 0.02, (px - 0.095, py - 0.131, 0.072), rot=(math.pi / 2, 0, 0), bevel=0.006, m=mat("gold", PAL["gold"], rough=0.35, metal=0.0), atlas="HERO")
    cyl("S_printer_led", 0.009, 0.01, (px + 0.115, py - 0.131, 0.09), rot=(math.pi / 2, 0, 0), bevel=0.002, m=mat("mint_led", PAL["mint"]), atlas="HERO")
    for i in range(3):
        box(f"S_printer_rib{i}", (0.07, 0.008, 0.006), (px + 0.05, py - 0.131, 0.052 + i * 0.016), bevel=0.002, seg=2, m=m_ink, atlas="HERO")
    # ticket rest pose in the printer's mouth (standing, leaning back 10 degrees)
    tilt = math.radians(-10)
    rest = Vector((px, py + 0.03, 0.167)) + Matrix.Rotation(tilt, 4, "X") @ Vector((0, 0, 0.042))
    META["ticket_printer"] = dict(pos=list(rest), rot=[tilt, 0, 0])
    return rest, tilt


def build_ticket(rest, tilt):
    m_t = mat("ticket", PAL["ticket"], rough=0.6)
    t = rrect("D_ticket", 0.24, 0.114, 0.005, 0.014, rest, rot=(tilt, 0, 0), bevel=0.0015, seg=2, m=m_t)
    for sx in (-1, 1):
        c = cyl("cut", 0.015, 0.05, (rest.x + sx * 0.12, rest.y, rest.z), rot=(math.pi / 2 + tilt, 0, 0), bevel=0)
        cut(t, c)
    plane("D_ticket_print", 0.24, 0.114, (0, -0.0032, 0), parent=t)
    META["ticket"] = dict(w=0.24, h=0.114, t=0.005)


def build_radio():
    m_body = mat("soft", PAL["soft"], rough=0.45)
    m_cream = mat("cream", PAL["cream"], rough=0.55)
    m_dk = mat("shell_dk", PAL["shell_dk"], rough=0.45)
    m_gold = mat("gold", PAL["gold"], rough=0.35)
    root = empty("M_radio", (-1.17, 0.30, 0.0), rot=(0, 0, math.radians(7)))
    body = box("S_radio_body", (0.58, 0.27, 0.35), (0, 0, 0.175), bevel=0.045, seg=6, m=m_body, atlas="PROPS", parent=root)
    grille = rrect("S_radio_grille", 0.50, 0.215, 0.02, 0.035, (0, -0.132, 0.16), bevel=0.006, seg=3, m=m_cream, atlas="PROPS", parent=root)
    for i in range(9):
        box(f"S_radio_slat{i}", (0.30, 0.008, 0.007), (-0.075, -0.145, 0.085 + i * 0.019), bevel=0.002, seg=2, m=m_dk, atlas="PROPS", parent=root)
    # tuning dial on the grille's right
    cyl("S_radio_dial", 0.052, 0.018, (0.165, -0.146, 0.165), rot=(math.pi / 2, 0, 0), bevel=0.006, m=m_gold, atlas="PROPS", parent=root)
    cyl("S_radio_dial2", 0.02, 0.026, (0.165, -0.15, 0.165), rot=(math.pi / 2, 0, 0), bevel=0.005, m=m_dk, atlas="PROPS", parent=root)
    for i, x in enumerate((-0.19, -0.115, -0.04)):
        cyl(f"S_radio_knob{i}", 0.023, 0.03, (x, 0.0, 0.362), bevel=0.007, m=m_gold, atlas="PROPS", parent=root)
    # handle
    hp = [(-0.2 + 0.4 * i / 16, 0.0, 0.35 + 0.075 * math.sin(math.pi * i / 16) ** 0.6) for i in range(17)]
    tube("S_radio_handle", [(x + 0.06, y + 0.06, z) for x, y, z in hp], 0.011, m=m_dk, atlas="PROPS", parent=root)
    # antenna: its own pivot so it can wag
    ant = empty("M_antenna", (0.235, 0.085, 0.345), rot=(math.radians(-8), math.radians(24), 0), parent=root)
    tube("S_antenna_rod", [(0, 0, 0), (0, 0, 0.52)], 0.0055, m=mat("steel", "#E6E0F2", rough=0.3, metal=0.0, coat=0.6), atlas="PROPS", parent=ant)
    ball("S_antenna_tip", 0.014, (0, 0, 0.53), m=m_gold, atlas="PROPS", parent=ant)
    cyl("S_antenna_foot", 0.016, 0.02, (0.235, 0.085, 0.352), bevel=0.004, m=m_dk, atlas="PROPS", parent=root)


def build_coins():
    m_rack = mat("cream", PAL["cream"], rough=0.55)
    rx, ry = -1.09, -0.36
    rack = box("S_coin_rack", (0.50, 0.10, 0.034), (rx, ry, 0.017), rot=(0, 0, math.radians(9)), bevel=0.012, seg=4, m=m_rack, atlas="PROPS")
    rot = Matrix.Rotation(math.radians(9), 4, "Z")
    for i, (name, colr) in enumerate((("btc", PAL["btc"]), ("eth", PAL["eth"]), ("sol", PAL["sol"]))):
        off = rot @ Vector(((i - 1) * 0.155, 0.0, 0.0))
        p = Vector((rx, ry, 0.0)) + off
        root = empty(f"M_coin_{name}", (p.x, p.y, 0.024), rot=(math.radians(-9), 0, math.radians(9)))
        m_c = mat(f"coin_{name}", colr, rough=0.32, metal=0.0, coat=0.6)
        cyl(f"S_coin_{name}_rim", 0.072, 0.02, (0, 0, 0.072), rot=(math.pi / 2, 0, 0), bevel=0.005, seg=3, m=m_c, atlas="PROPS", parent=root, verts=72)
        cyl(f"S_coin_{name}_face", 0.058, 0.026, (0, 0, 0.072), rot=(math.pi / 2, 0, 0), bevel=0.003, seg=2, m=mat(f"coin_{name}_f", colr, rough=0.4), atlas="PROPS", parent=root, verts=72)
        plane(f"D_coin_{name}_mark", 0.118, 0.118, (0, -0.0138, 0.072), parent=root)
        c = cyl("cut", 0.074, 0.024, (p.x, p.y, 0.024 + 0.060), rot=(math.pi / 2 + math.radians(-9), 0, math.radians(9)), bevel=0, verts=48)
        cut(rack, c)


def build_trophy():
    m_gold = mat("gold_shiny", "#FFC247", rough=0.28, metal=0.0, coat=0.9, spec=0.8)
    m_base = mat("ink", PAL["ink"], rough=0.6)
    root = empty("M_trophy", (TROPHY_X, WALL_Y - 0.07, WIN_Z0 + 0.02), rot=(0, 0, math.radians(-10)))
    box("S_trophy_base", (0.15, 0.15, 0.05), (0, 0, 0.025), bevel=0.012, seg=3, m=m_base, atlas="PROPS", parent=root)
    box("S_trophy_plate", (0.09, 0.006, 0.026), (0, -0.076, 0.026), bevel=0.002, seg=2, m=mat("gold", PAL["gold"], rough=0.35), atlas="PROPS", parent=root)
    # cup: a lathe profile
    prof = [(0.0, 0.05), (0.05, 0.05), (0.052, 0.058), (0.02, 0.07), (0.014, 0.10), (0.016, 0.125), (0.03, 0.14), (0.058, 0.16), (0.078, 0.20), (0.086, 0.25), (0.088, 0.288), (0.08, 0.288), (0.076, 0.25), (0.066, 0.205), (0.045, 0.175), (0.0, 0.165)]
    bm = bmesh.new()
    vs = [bm.verts.new((x, 0, z)) for x, z in prof]
    for a, b in zip(vs, vs[1:]):
        bm.edges.new((a, b))
    cup = new_ob("S_trophy_cup", bm)
    sc = cup.modifiers.new("screw", "SCREW")
    sc.steps = 64
    sc.render_steps = 64
    sc.use_merge_vertices = True
    sc.use_normal_calculate = True
    sc.use_normal_flip = True  # this profile runs bottom-up, so the lathe faces inward without it (and bakes black)
    for p in cup.data.polygons:
        p.use_smooth = True
    cup.data.materials.append(m_gold)
    cup["atlas"] = "PROPS"
    cup["smooth_all"] = 1
    cup.parent = root
    for sx in (-1, 1):
        hp = [(sx * (0.078 + 0.05 * math.sin(math.pi * i / 14)), 0, 0.185 + 0.085 * i / 14) for i in range(15)]
        tube(f"S_trophy_handle{sx}", hp, 0.008, m=m_gold, atlas="PROPS", parent=root)


def build_lamp():
    m_dk = mat("shell_dk", PAL["shell_dk"], rough=0.45)
    m_cream = mat("cream", PAL["cream"], rough=0.55)
    bx, by = 1.38, 0.42
    cyl("S_lamp_base", 0.105, 0.028, (bx, by, 0.014), bevel=0.01, seg=4, m=m_dk, atlas="PROPS")
    elbow = Vector((bx + 0.04, by, 0.47))
    head = Vector((bx - 0.21, by - 0.10, 0.63))
    tube("S_lamp_arm1", [(bx, by, 0.028), tuple(elbow)], 0.011, m=m_cream, atlas="PROPS")
    tube("S_lamp_arm2", [tuple(elbow), tuple(head)], 0.011, m=m_cream, atlas="PROPS")
    ball("S_lamp_elbow", 0.02, tuple(elbow), m=m_dk, atlas="PROPS")
    # head: pivot at the arm's end; the shade opens along local -Z, aimed at the keyboard
    aim = (Vector((0.75, -0.40, 0.0)) - head).normalized()
    q = aim.to_track_quat("-Z", "Y")
    hd = empty("M_lamp_head", tuple(head), parent=None)
    hd.rotation_mode = "QUATERNION"
    hd.rotation_quaternion = q
    # shade: open cone, built as a thin shell
    bm = bmesh.new()
    n, r_top, r_bot, h, th = 64, 0.04, 0.115, 0.15, 0.006
    rings = []
    for (r, z) in ((r_top, 0.02), (r_bot, -h + 0.02), (r_bot - th, -h + 0.02), (r_top - th, 0.02 - th)):
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(list(reversed(rings[3])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sh = finish(new_ob("S_lamp_shade", bm), 0.002, 2, m_cream, "PROPS", parent=hd)
    cyl("S_lamp_cap", 0.03, 0.03, (0, 0, 0.03), bevel=0.008, m=m_dk, atlas="PROPS", parent=hd)
    ball("D_lamp_bulb", 0.036, (0, 0, -0.055), m=mat("bulb", "#FFF6E0", rough=0.4), parent=hd)
    META["lamp"] = dict(pivot=list(head), aim=list(aim))


def build_standees():
    m_base = mat("cream", PAL["cream"], rough=0.55)
    m_acr = mat("acrylic", "#EFE6FF", rough=0.04, trans=1.0, spec=0.7)
    spots = (("codex", 0.69, -0.27, 8, 744 / 1268), ("claude", 0.95, 0.06, -2, 499 / 995), ("grok", 1.20, -0.25, -10, 673 / 937))  # aspect of tex/standee-*.png (tools/diecut.py prints it)
    out = {}
    for name, x, y, yaw, asp in spots:
        root = empty(f"M_standee_{name}", (x, y, 0.0), rot=(0, 0, math.radians(yaw)))
        cyl(f"S_standee_{name}_base", 0.105, 0.018, (0, 0, 0.008), bevel=0.005, m=m_base, atlas="PROPS", parent=root)
        hh = 0.42
        ww = min(0.32, (hh - 0.03) * asp + 0.03)
        rrect(f"D_standee_{name}_slab", ww, hh, 0.010, 0.018, (0, 0, 0.016 + hh / 2 - 0.004), bevel=0.002, seg=2, m=m_acr, parent=root)
        ah = hh - 0.03
        plane(f"D_standee_{name}_art", ah * asp, ah, (0, -0.0056, 0.016 + hh / 2 - 0.004), m=img_mat(f"art_{name}", os.path.join(TEX, f"standee-{name}.png"), alpha=True, emit=0.85), parent=root)
        out[name] = dict(pos=[x, y, 0.0], yaw=yaw)
    META["standees"] = out


def build_wall():
    m_cream = mat("cream", PAL["cream"], rough=0.55)
    m_mag = mat("pin", PAL["magenta"], rough=0.3)
    wy = WALL_Y - 0.004
    cards = ((0.78, 0.985, -7), (1.03, 1.03, 2), (1.28, 0.975, 9))
    META["cards"] = []
    for i, (x, z, rz) in enumerate(cards):
        root = empty(f"M_card_{i}", (x, wy, z), rot=(0, math.radians(rz), 0))
        rrect(f"S_card_{i}_body", 0.225, 0.315, 0.008, 0.016, (0, 0, 0), bevel=0.002, seg=2, m=m_cream, atlas="PROPS", parent=root)
        plane(f"D_card_{i}_art", 0.201, 0.291, (0, -0.0046, 0), m=mat(f"card_art_{i}", ("#3A6B4A", "#B8863B", "#5B3FA8")[i], rough=0.5), parent=root)
        ball(f"S_card_{i}_pin", 0.012, (0, -0.008, 0.14), m=m_mag, atlas="PROPS", parent=root)
        META["cards"].append(dict(pos=[x, wy, z], rz=rz, w=0.201, h=0.291))
    # the neon 42: a tube bent along the official scrawl, on two stand-offs
    s = 0.66 / 98
    pts = [((x - 49) * s, 0.0, -(y - 28) * s) for x, y in catmull(SCRAWL, 10)]
    nc = Vector((1.05, wy - 0.035, 1.40))
    tube("D_neon", pts, 0.0125, m=mat("neon", "#FFFFFF", rough=0.4, emit="#C95CFF", estr=K["neon"]), res=8, loc=tuple(nc))
    for dx in (-0.2, 0.22):
        cyl(f"S_neon_post{dx}", 0.006, 0.035, (nc.x + dx, wy - 0.017, nc.z - 0.105), rot=(math.pi / 2, 0, 0), bevel=0.001, m=m_cream, atlas="PROPS")
    META["neon"] = dict(center=list(nc), w=0.66)
    # garland across the window top
    a, b, sag = Vector((-2.9, WALL_Y - 0.02, 1.70)), Vector((WIN_X1 + 0.02, WALL_Y - 0.02, 1.62)), 0.14
    n = 48
    line = []
    for i in range(n + 1):
        t = i / n
        p = a.lerp(b, t)
        p.z -= sag * 4 * t * (1 - t)
        line.append(tuple(p))
    tube("D_garland_line", line, 0.0035, m=mat("ink", PAL["ink"]))
    cols_ = (PAL["lav"], PAL["gold"], PAL["soft"], PAL["cream"], PAL["shell_dk"])
    k = 0
    for i in range(3, n - 1, 4):
        p = Vector(line[i])
        d = (Vector(line[i + 1]) - Vector(line[i - 1])).normalized()
        ang = math.atan2(d.z, d.x)
        bm = bmesh.new()
        w, h, th = 0.10, 0.135, 0.004
        for y in (-th / 2, th / 2):
            vs = [bm.verts.new(c) for c in ((-w / 2, y, 0), (w / 2, y, 0), (0, y, -h))]
            bm.faces.new(vs)
        bm.verts.ensure_lookup_table()
        v = bm.verts
        for i0, i1 in ((0, 1), (1, 2), (2, 0)):
            bm.faces.new((v[i0], v[i1], v[i1 + 3], v[i0 + 3]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        fl = new_ob(f"S_flag_{k}", bm)
        finish(fl, 0.0015, 2, mat(f"flag{k % 5}", cols_[k % 5], rough=0.7), "PROPS", loc=(p.x, p.y, p.z - 0.004), rot=(math.radians(random.uniform(-5, 5)), -ang, 0))
        k += 1


def build_sill():
    m_dk = mat("ink", PAL["ink"], rough=0.5)
    m_gold = mat("gold", PAL["gold"], rough=0.35)
    root = empty("M_binoculars", (-0.47, WALL_Y - 0.09, WIN_Z0 + 0.02), rot=(0, 0, math.radians(20)))
    for sx in (-1, 1):
        cyl(f"S_bino_tube{sx}", 0.034, 0.13, (sx * 0.042, 0, 0.036), rot=(math.pi / 2, 0, 0), bevel=0.006, m=m_dk, atlas="PROPS", parent=root)
        cyl(f"S_bino_ring{sx}", 0.04, 0.03, (sx * 0.042, -0.06, 0.036), rot=(math.pi / 2, 0, 0), bevel=0.006, m=m_gold, atlas="PROPS", parent=root)
        cyl(f"S_bino_eye{sx}", 0.024, 0.03, (sx * 0.042, 0.075, 0.036), rot=(math.pi / 2, 0, 0), bevel=0.005, m=m_gold, atlas="PROPS", parent=root)
    box("S_bino_bridge", (0.05, 0.05, 0.02), (0, 0, 0.05), bevel=0.006, m=m_dk, atlas="PROPS", parent=root)


def build_stand_ins():
    top = SHELL_Z0 + SHELL[2]
    for nm, r, sc, z in (("body", 0.075, (1.0, 0.8, 1.25), 0.11), ("head", 0.085, (1.15, 1.0, 0.9), 0.235)):
        o = ball("X_mascot_" + nm, r, (MON.x + 0.20, MON.y, top + z), m=mat("gobo", "#000000"), scale=sc)
        o.visible_camera = False
        o.visible_diffuse = False
        o.visible_glossy = False
    META["mascot"] = dict(pos=[MON.x + 0.20, MON.y, top])


def binance_mats():
    # Blender-side only (review stills, and the shadows they cast in the bake): the app lights every D_bn_ part
    # live, like the mascot, because the bake's orange sun turns Binance yellow to tan. The last letter of a
    # part's name tells the app its material: k black plastic, f black fabric, y yellow, w white.
    return dict(k=mat("bw_black", "#0B0E11", rough=0.42, spec=0.4), f=mat("bw_fabric", "#101116", rough=0.95, spec=0.2),
                y=mat("bw_yellow", "#F0B90B", rough=0.45), w=mat("bw_white", "#F3EFFF", rough=0.35))


def build_partner():
    """Binance Wallet, 42's partner for Agentic Mining, as a desk block between the printer and the terminal (in
    frame on a phone as well as on a wide screen; the ticket flies over it on its way to the slot). It carries the
    lockup of Binance Wallet's own avatar (the diamond over WALLET, yellow on black): the official vector outlines
    (tex/binance-mark.svg, tex/binance-wallet-logo.svg) raised as solids, not redrawn. Proportions measured from
    the avatar: the mark 49.5% of the side, centred 36.1% down; the word 53.5% wide, centred 74.9% down."""
    S, D = 0.18, 0.05
    M = binance_mats()
    # Turned a little toward the camera. Turned to the window (first try) the face sat at the mirror angle between
    # the sun and the camera, and the sun's highlight washed the black to brown.
    root = empty("M_partner", (MON.x - 0.495, MON.y - 0.26, 0.003), rot=(math.radians(-7), 0, math.radians(10)))
    rrect("D_bn_block_k", S, S, D, 0.041, (0, 0, S / 2), bevel=0.010, seg=4, m=M["k"], parent=root)
    raised("D_bn_block_mark_y", fit(binance_mark(), 0.495 * S, (1 - 0.361) * S), 0.011, M["y"], None, root, (0, -D / 2 - 0.0035, 0), bevel=0.001)
    raised("D_bn_block_word_y", fit(binance_word("WALLET"), 0.535 * S, (1 - 0.749) * S), 0.005, M["y"], None, root, (0, -D / 2 - 0.0015, 0), bevel=0.0005)
    META["partner"] = dict(pos=[root.location.x, root.location.y, root.location.z], size=S)


def build_tumbler():
    """Binance's yellow tumbler (the one in the 2025 New Year gift box): ribbed upper body, a smooth foot with
    BINANCE in black, a big side handle, a lid and a straw. It stands on the right end of the keyboard mat. Half its
    real height against the terminal, like the coins: the booth is a toy box, not a scale model."""
    M = binance_mats()
    root = empty("M_tumbler", (MON.x + 0.40, -0.50, 0.006), rot=(0, 0, math.radians(14)))
    rf, rb = 0.036, 0.0462  # foot and body radii
    prof = [(0.0, 0.0), (rf - 0.003, 0.0), (rf, 0.004), (rf, 0.058), (rb - 0.0017, 0.066)]
    for k in range(8):
        z0 = 0.070 + k * 0.0125
        prof += [(rb, z0), (rb, z0 + 0.0075), (rb - 0.0017, z0 + 0.0095), (rb - 0.0017, z0 + 0.0125)]
    prof += [(rb + 0.0005, 0.172), (rb + 0.0005, 0.178), (0.0, 0.178)]
    lathe("D_bn_cup_y", prof, M["y"], root)
    lathe("D_bn_cup_lid_w", [(0.0, 0.178), (rb - 0.0015, 0.178), (rb - 0.0015, 0.186), (rb - 0.010, 0.193), (0.0, 0.193)], M["w"], root)
    tube("D_bn_cup_straw_w", [(0.012, 0.0, 0.188), (0.016, -0.002, 0.225), (0.022, -0.005, 0.262)], 0.0048, m=M["w"], parent=root)
    # the handle: a D on the side, a little behind the wordmark
    hp = [(rb - 0.004, 0.0, 0.156), (rb + 0.022, 0.0, 0.158), (rb + 0.036, 0.0, 0.146), (rb + 0.040, 0.0, 0.115), (rb + 0.036, 0.0, 0.086), (rb + 0.022, 0.0, 0.076), (rf + 0.002, 0.0, 0.070)]
    hx = [(x, z) for x, _, z in hp]
    tube("D_bn_cup_handle_y", [(x, 0.0, z) for x, z in catmull(hx, 6)], 0.0085, m=M["y"], parent=root, rot=(0, 0, math.radians(-38)))
    # BINANCE round the foot, bent onto it
    word = raised("D_bn_cup_word_k", fit(binance_word("BINANCE"), 0.062, 0.031), 0.0016, M["k"], None, root, (0, 0, 0), bevel=0.0003)
    wrap(word, lambda x, z: (Vector((rf * math.sin(x / rf), -rf * math.cos(x / rf), z)), Vector((math.sin(x / rf), -math.cos(x / rf), 0.0))), 0.0016)


def build_cap():
    """Binance's black cap with the yellow mark (in the anniversary boxes, and on most of the people opening them),
    left at the front of the desk by the printer. Crown, a curved bill, panel seams, the button, and the official
    mark bent onto the front panel as embroidery."""
    M = binance_mats()
    rx, ry, rz, band = 0.088, 0.100, 0.082, 0.014
    # Three-quarter view: the bill points to the front left, so the camera (off to the right) sees the front panel
    # and one side, which is what makes it read as a cap and not a brimmed hat. This far right and this near the
    # desk's edge it hides only the printer's lowest 4 cm.
    root = empty("M_cap", (-0.565, -0.50, 0.0), rot=(0, 0, math.radians(-24)))
    # crown: a low band, then half an ellipsoid; its front is -Y
    prof_n, n = 14, 56
    bm = bmesh.new()
    rings = [[bm.verts.new((rx * math.cos(2 * math.pi * i / n), ry * math.sin(2 * math.pi * i / n), 0.0)) for i in range(n)]]
    for j in range(prof_n):
        ph = math.pi / 2 * j / prof_n
        rings.append([bm.verts.new((rx * math.cos(ph) * math.cos(2 * math.pi * i / n), ry * math.cos(ph) * math.sin(2 * math.pi * i / n), band + rz * math.sin(ph))) for i in range(n)])
    top = bm.verts.new((0, 0, band + rz))
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    for i in range(n):
        bm.faces.new((rings[-1][i], rings[-1][(i + 1) % n], top))
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    crown = new_ob("D_bn_cap_f", bm)
    for p in crown.data.polygons:
        p.use_smooth = True
    crown.data.set_sharp_from_angle(angle=math.radians(50))
    crown.data.materials.append(M["f"])
    crown.parent = root
    # the bill: from the crown's front edge, arched across and falling a little to its tip
    span, nt, ns, th = math.radians(58), 28, 7, 0.0045
    bm = bmesh.new()
    def bill(i, k, under):
        t = -span + 2 * span * i / nt
        s_ = k / ns
        R = 1 / math.sqrt((math.sin(t) / rx) ** 2 + (math.cos(t) / ry) ** 2) - 0.003
        L = 0.092 * max(0.0, math.cos(t / span * math.pi / 2)) ** 0.6
        r = R + s_ * L
        z = band + 0.005 - 0.010 * s_ - 0.026 * (math.sin(t) / math.sin(span)) ** 2 * (0.3 + 0.7 * s_)
        return (r * math.sin(t), -r * math.cos(t), max(0.0015, z) - (th if under else 0.0))
    up = [[bm.verts.new(bill(i, k, False)) for k in range(ns + 1)] for i in range(nt + 1)]
    dn = [[bm.verts.new(bill(i, k, True)) for k in range(ns + 1)] for i in range(nt + 1)]
    for i in range(nt):
        for k in range(ns):
            bm.faces.new((up[i][k], up[i][k + 1], up[i + 1][k + 1], up[i + 1][k]))
            bm.faces.new((dn[i][k], dn[i + 1][k], dn[i + 1][k + 1], dn[i][k + 1]))
        bm.faces.new((up[i][ns], dn[i][ns], dn[i + 1][ns], up[i + 1][ns]))
    for k in range(ns):
        bm.faces.new((up[0][k], dn[0][k], dn[0][k + 1], up[0][k + 1]))
        bm.faces.new((up[nt][k], up[nt][k + 1], dn[nt][k + 1], dn[nt][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    brim = new_ob("D_bn_cap_bill_f", bm)
    for p in brim.data.polygons:
        p.use_smooth = True
    brim.data.set_sharp_from_angle(angle=math.radians(50))
    brim.data.materials.append(M["f"])
    brim.parent = root
    # six panel seams (none down the front, so the mark sits on a clear panel) and the button
    for k in range(6):
        a = math.radians(60 * k)
        pts = [(1.004 * rx * math.cos(ph) * math.cos(a), 1.004 * ry * math.cos(ph) * math.sin(a), band + 1.004 * rz * math.sin(ph)) for ph in [math.pi / 2 * j / 12 for j in range(13)]]
        tube(f"D_bn_cap_seam{k}_f", pts, 0.0012, m=M["f"], res=3, parent=root)
    ball("D_bn_cap_button_f", 0.009, (0, 0, band + rz + 0.001), m=M["f"], parent=root, scale=(1, 1, 0.5))
    # the mark, embroidered on the front panel
    def front(x, z):
        y = -ry * math.sqrt(max(1e-6, 1 - (x / rx) ** 2 - ((z - band) / rz) ** 2))
        nrm = Vector((x / rx ** 2, y / ry ** 2, (z - band) / rz ** 2)).normalized()
        return Vector((x, y, z)), nrm
    mark = raised("D_bn_cap_mark_y", fit(binance_mark(), 0.046, band + 0.038), 0.0022, M["y"], None, root, (0, 0, 0), bevel=0.0004)
    wrap(mark, front, 0.0022)


def build_note():
    """The sticky note on the monitor's right bezel: glued by its top strip, hanging past the monitor's edge, its
    free end curling toward the room. The paper is baked (so the window's light and its own soft shadow are on it);
    the writing is a separate clear sheet just over it (D_note_text), which the app textures from public/art/note.png
    so the words stay sharp. tools/note.py makes that image."""
    N, g, t = 0.115, 9, 0.0006
    front = MON.y - SHELL[1] / 2
    root = empty("M_note", (MON.x + SHELL[0] / 2 + 0.012, front - 0.0012, SCR_C.z + 0.155), rot=(0, math.radians(-5), 0))

    def sheet(i, k):
        x = -N / 2 + N * i / g
        z = -N * k / g
        f = max(0.0, (k / g - 0.22) / 0.78)
        return x, -0.014 * f ** 1.8 * (1 + 0.5 * x / N), z

    bm = bmesh.new()
    fr = [[bm.verts.new(sheet(i, k)) for k in range(g + 1)] for i in range(g + 1)]
    bk = [[bm.verts.new((v.co.x, v.co.y + t, v.co.z)) for v in col_] for col_ in fr]
    for i in range(g):
        for k in range(g):
            bm.faces.new((fr[i][k], fr[i + 1][k], fr[i + 1][k + 1], fr[i][k + 1]))
            bm.faces.new((bk[i][k], bk[i][k + 1], bk[i + 1][k + 1], bk[i + 1][k]))
        bm.faces.new((fr[i][0], bk[i][0], bk[i + 1][0], fr[i + 1][0]))
        bm.faces.new((fr[i][g], fr[i + 1][g], bk[i + 1][g], bk[i][g]))
        bm.faces.new((fr[0][i], fr[0][i + 1], bk[0][i + 1], bk[0][i]))
        bm.faces.new((fr[g][i], bk[g][i], bk[g][i + 1], fr[g][i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    paper = new_ob("S_note", bm)
    for p in paper.data.polygons:
        p.use_smooth = True
    paper.data.set_sharp_from_angle(angle=math.radians(50))
    # (a little light of its own: in the bezel's shade the violet sky turns plain yellow paper to mustard)
    paper.data.materials.append(mat("note", "#FFE873", rough=0.9, emit="#FFE873", estr=0.35))
    paper["atlas"] = "HERO"
    paper.parent = root
    # the writing: the same sheet, a hair nearer the room, mapped 0..1
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vs = [[bm.verts.new((sheet(i, k)[0], sheet(i, k)[1] - 0.0004, sheet(i, k)[2])) for k in range(g + 1)] for i in range(g + 1)]
    for i in range(g):
        for k in range(g):
            f = bm.faces.new((vs[i][k], vs[i + 1][k], vs[i + 1][k + 1], vs[i][k + 1]))
            for lp, (a, b) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))):
                lp[uv].uv = (a / g, 1 - b / g)
    text = new_ob("D_note_text", bm)
    if sum(p.normal.y for p in text.data.polygons) > 0:
        text.data.flip_normals()
    for p in text.data.polygons:
        p.use_smooth = True
    text.data.materials.append(img_mat("note_text", os.path.join(TEX, "note-text.png"), alpha=True, rough=0.9))
    text.parent = root
    META["note"] = dict(pos=list(root.location), size=N)


def build_blitz():
    """Blitz, 42's token race, as a race board on the window sill between the radio's antenna and the trophy (one of
    the two free spots a phone's frame also shows). A cream toy frame, a dark face, the name on a violet header
    beside three start lamps, and a lane each for BTC, ETH and SOL with a chequered post at the far end.
    The app runs it (components/Room.tsx): the lamps count down, the three coins roll along their rails to the post,
    and the counter shows the visitor's own wins once a ticket is printed. So the coins, the lamps and the counter's
    figures are D_ parts; everything else is baked. A coin's travel is one full turn of its rim, so its mark is
    upright at both ends of the lane."""
    m_frame = mat("cream", PAL["cream"], rough=0.55)
    m_face = mat("ink", PAL["ink"], rough=0.6)
    m_lane = mat("blitz_lane", "#3F2D55", rough=0.55)
    m_head = mat("shell", PAL["shell"], rough=0.42)
    m_gold = mat("gold", PAL["gold"], rough=0.35)
    W, H, D = 0.35, 0.30, 0.034
    # leaning back 4 degrees on its feet, turned 7 toward the camera
    root = empty("M_blitz", (-0.70, WALL_Y - 0.10, WIN_Z0 + 0.02), rot=(math.radians(-4), 0, math.radians(7)))
    zb = 0.012  # the body's foot above the sill
    zc = zb + H / 2
    fy = -D / 2
    rrect("S_blitz_body", W, H, D, 0.034, (0, 0, zc), bevel=0.006, seg=3, m=m_frame, atlas="PROPS", parent=root)
    for sx in (-1, 1):
        box(f"S_blitz_foot{sx}", (0.05, 0.085, 0.022), (sx * 0.122, 0.0, 0.011), bevel=0.008, seg=3, m=m_frame, atlas="PROPS", parent=root)
    rrect("S_blitz_face", W - 0.03, H - 0.03, 0.006, 0.024, (0, fy - 0.001, zc), bevel=0.002, m=m_face, atlas="PROPS", parent=root)
    # header: the name, and the start lamps in their sockets
    hz = zb + H - 0.042
    rrect("S_blitz_head", W - 0.05, 0.046, 0.008, 0.021, (0, fy - 0.004, hz), bevel=0.002, m=m_head, atlas="PROPS", parent=root)
    lettering("S_blitz_name", "BLITZ", 0.045, 0.006, m_frame, "PROPS", root, (-0.062, fy - 0.0085, hz - 0.001), shear=0.2, track=1.06)
    for i, (hcol, on) in enumerate(((PAL["red"], 0.25), (PAL["gold"], 0.25), (PAL["mint"], 3.2))):
        lx = 0.056 + i * 0.031
        cyl(f"S_blitz_socket{i}", 0.0135, 0.005, (lx, fy - 0.0085, hz), rot=(math.pi / 2, 0, 0), bevel=0.0015, seg=2, m=m_face, atlas="PROPS", parent=root, verts=40)
        cyl(f"D_blitz_lamp{i}", 0.0105, 0.011, (lx, fy - 0.0105, hz), rot=(math.pi / 2, 0, 0), bevel=0.004, m=lit(f"blitz_lamp{i}", hcol, on), parent=root, verts=40)
    # three lanes, each with a rail and its coin; a coin starts at the left and stops against the post
    pitch, lane_w, lane_h, r = 0.064, 0.265, 0.052, 0.027  # (a lane's far end tucks under the post)
    lx0 = -0.148  # the lanes' left end
    z0 = zb + 0.077
    travel = 2 * math.pi * r
    xs = lx0 + 0.004 + r
    caught = (0.74, 0.34, 0.55)  # in a review still the race is on; the bake and the app start it from the left
    for i, (name, hcol) in enumerate((("btc", PAL["btc"]), ("eth", PAL["eth"]), ("sol", PAL["sol"]))):
        lz = z0 + (2 - i) * pitch
        rrect(f"S_blitz_lane{i}", lane_w, lane_h, 0.006, lane_h / 2 - 0.001, (lx0 + lane_w / 2, fy - 0.004, lz), bevel=0.0015, m=m_lane, atlas="PROPS", parent=root)
        box(f"S_blitz_rail{i}", (travel + 0.03, 0.004, 0.0035), (xs + travel / 2, fy - 0.007, lz), bevel=0.001, seg=2, m=m_face, atlas="PROPS", parent=root)
        at = 0.0 if MODE == "bake" else caught[i]
        coin = empty(f"M_blitz_{name}", (xs + at * travel, fy - 0.009, lz), parent=root)
        cyl(f"D_blitz_{name}_rim", r, 0.012, (0, -0.004, 0), rot=(math.pi / 2, 0, 0), bevel=0.003, m=mat(f"coin_{name}", hcol, rough=0.32, metal=0.0, coat=0.6), parent=coin, verts=64)
        plane(f"D_blitz_{name}_mark", 0.049, 0.049, (0, -0.0107, 0), m=img_mat(f"blitz_mark_{name}", os.path.join(TEX, f"coin-{name}.png"), emit=0.9, alpha=True), parent=coin)
    # the post: a raised bar with a chequered inlay, one flat sheet in the frame's cream and the face's ink
    n = 9
    sq = (3 * pitch - 0.012) / n
    px = xs + travel + r + 0.002  # its left edge, 2 mm past a coin that has arrived
    pz = z0 - pitch / 2 + 0.006
    box("S_blitz_post", (2 * sq, 0.004, n * sq), (px + sq, fy - 0.008, pz + n * sq / 2), bevel=0.001, seg=2, m=m_face, atlas="PROPS", parent=root)
    bm = bmesh.new()
    vs = [[bm.verts.new((c * sq, 0, k * sq)) for c in range(3)] for k in range(n + 1)]
    for k in range(n):
        for c in range(2):
            f = bm.faces.new((vs[k][c], vs[k][c + 1], vs[k + 1][c + 1], vs[k + 1][c]))
            f.material_index = (k + c) % 2
    flag = new_ob("S_blitz_flag", bm)
    if sum(p.normal.y for p in flag.data.polygons) > 0:
        flag.data.flip_normals()
    flag.data.materials.append(m_frame)
    flag.data.materials.append(m_face)
    flag["atlas"] = "PROPS"
    flag.location = (px, fy - 0.0102, pz)
    flag.parent = root
    # the visitor's wins: a window with the count behind it (the app writes the figures), and 42's own scrawl
    wz = zb + 0.033
    rrect("S_blitz_window", 0.074, 0.026, 0.004, 0.006, (0.098, fy - 0.005, wz), bevel=0.001, m=m_lane, atlas="PROPS", parent=root)
    plane("D_blitz_count", 0.068, 0.0215, (0.098, fy - 0.0075, wz), m=mat("blitz_count", "#2A1E3A", rough=0.6), parent=root)
    lettering("S_blitz_wins", "WINS", 0.0125, 0.002, m_gold, "PROPS", root, (0.054, fy - 0.0045, wz), track=1.25, align="RIGHT")
    k = 0.05 / 98
    tube("S_blitz_42", [((x - 49) * k, 0.0, -(y - 28) * k) for x, y in catmull(SCRAWL, 6)], 0.0015, m=m_frame, atlas="PROPS", res=3, parent=root, loc=(-0.118, fy - 0.0042, wz))
    for o in root.children_recursive:
        if o.type == "MESH" and o.name.startswith("S_"):
            o["cull"] = 1  # the board only shivers: its back never turns to the camera
    META["blitz"] = dict(pos=list(root.location), r=r, travel=travel, tokens=["btc", "eth", "sol"])


# Agentic Mining: 42's three agents, each with the light its pass art is drawn in
AGENTS = (("codex", "#3F86FF", 5), ("claude", "#FF4B55", 4), ("grok", "#CFC6FF", 2))  # agent, light, pips lit in a review still


def build_rig():
    """Agentic Mining, as a rig on the terminal, left of the mascot (the other free spot a phone's frame shows): a
    cream dock with a blade for each of 42's agents, Codex, Claude and Grok. A blade is a miniature Agentic Pass
    (its art is the booth's own, public/art/pass-*.jpg) rimmed with the agent's light, over five charge pips on
    the dock's front. The app runs the lights: the pips fill to each agent's share of the Points empowered this week
    (42's own feed) and the rims breathe. So the rims, the art and the pips are D_ parts; the dock and the blades'
    bodies are baked."""
    m_base = mat("cream", PAL["cream"], rough=0.55)
    m_face = mat("ink", PAL["ink"], rough=0.6)
    top = SHELL_Z0 + SHELL[2]
    root = empty("M_rig", (MON.x - 0.165, MON.y - 0.10, top), rot=(0, 0, math.radians(3)))
    BW, BD, BH = 0.31, 0.12, 0.046
    w, h = 0.086, 0.128
    base = box("S_rig_base", (BW, BD, BH), (0, 0, BH / 2), bevel=0.016, seg=4, m=m_base, atlas="PROPS", parent=root)
    plate = rrect("S_rig_plate", BW - 0.03, BH - 0.016, 0.004, 0.008, (0, -BD / 2 - 0.0005, BH / 2), bevel=0.001, m=m_face, atlas="PROPS", parent=root)
    base["cull"] = plate["cull"] = 1
    for i, (name, hcol, pips) in enumerate(AGENTS):
        x = (i - 1) * 0.098
        # the blade stands in the dock, leaning back 6 degrees; its root is where it enters the dock
        blade = empty(f"M_rig_{name}", (x, 0.0, BH - 0.006), rot=(math.radians(-6), 0, 0), parent=root)
        rrect(f"D_rig_{name}_halo", w + 0.009, h + 0.009, 0.005, 0.012, (0, 0.002, h / 2), bevel=0.001, m=lit(f"rig_halo_{name}", hcol, 2.3, off="#B9AEDB"), parent=blade)
        rrect(f"S_rig_{name}_card", w, h, 0.008, 0.009, (0, 0, h / 2), bevel=0.0015, m=m_face, atlas="PROPS", parent=blade)
        aw = w - 0.009
        plane(f"D_rig_{name}_art", aw, aw * 1.5, (0, -0.0046, h / 2), m=img_mat(f"rig_art_{name}", os.path.join(HERE, "..", "public", "art", f"pass-{i}.jpg"), emit=0.0 if MODE == "bake" else 0.95), parent=blade)
        for k in range(5):
            box(f"D_rig_{name}_pip{k}", (0.011, 0.004, 0.006), (x + (k - 2) * 0.0145, -BD / 2 - 0.003, BH / 2), bevel=0.0015, seg=2, m=lit(f"rig_pip_{name}", hcol, 2.3) if k < pips else lit(f"rig_pip_{name}_dark", "#4A3A5E", 0.0), parent=root)
    META["rig"] = dict(pos=list(root.location), agents=[a[0] for a in AGENTS], light=[a[1] for a in AGENTS])


def build_lights():
    w = bpy.data.worlds.new("sky")
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = rgb("#CFC4FF")
    bg.inputs["Strength"].default_value = K["world"]
    # key: low warm sun from front-left, cut by an off-screen window frame
    d = Vector((0.66, 0.64, -0.40)).normalized()
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = K["sun"]
    sun.angle = math.radians(1.5)
    sun.color = (1.0, 0.64, 0.38)
    so = bpy.data.objects.new("sun", sun)
    col.objects.link(so)
    so.rotation_mode = "QUATERNION"
    so.rotation_quaternion = d.to_track_quat("-Z", "Y")
    META["sun"] = dict(dir=list(d), color=[1.0, 0.80, 0.60])
    # gobo: a wall with a paned opening, 3.2 m up-light of the hero
    target = Vector((0.60, 0.45, 0.42))
    gc = target - d * 3.2
    q = d.to_track_quat("-Z", "Y") @ Matrix.Rotation(math.radians(17), 4, "Z").to_quaternion()
    g = empty("X_gobo", tuple(gc))
    g.rotation_mode = "QUATERNION"
    g.rotation_quaternion = q
    m_g = mat("gobo", "#000000", rough=1.0)
    ow, oh = 1.75, 1.95  # opening
    big = 8.0
    for name, size, loc in (
        ("l", (big, big, 0.02), (-(ow / 2 + big / 2), 0, 0)), ("r", (big, big, 0.02), ((ow / 2 + big / 2), 0, 0)),
        ("t", (ow, big, 0.02), (0, (oh / 2 + big / 2), 0)), ("b", (ow, big, 0.02), (0, -(oh / 2 + big / 2), 0)),
        ("m1", (0.13, oh, 0.02), (-ow / 6, 0, 0)), ("m2", (0.13, oh, 0.02), (ow / 6, 0, 0)), ("h1", (ow, 0.13, 0.02), (0, 0.16, 0)),
    ):
        o = box("X_gobo_" + name, size, loc, bevel=0, m=m_g, parent=g)
        o.visible_camera = False
        o.visible_diffuse = False
        o.visible_glossy = False
    # fill: a big cool soft box from above the camera, left
    fl = bpy.data.lights.new("fill", "AREA")
    fl.shape = "RECTANGLE"
    fl.size, fl.size_y = 5.0, 3.0
    fl.energy = K["fill"]
    fl.color = (0.86, 0.82, 1.0)
    fo = bpy.data.objects.new("fill", fl)
    col.objects.link(fo)
    fo.location = (-1.6, -3.2, 3.0)
    fo.rotation_mode = "QUATERNION"
    fo.rotation_quaternion = (Vector((0.1, 0.2, 0.4)) - Vector(fo.location)).normalized().to_track_quat("-Z", "Y")


def build_cameras():
    def cam(name, loc, look, lens=50):
        c = bpy.data.cameras.new(name)
        c.lens = lens
        c.sensor_width = 36
        c.clip_start, c.clip_end = 0.05, 60
        o = bpy.data.objects.new(name, c)
        col.objects.link(o)
        o.location = loc
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = (Vector(look) - Vector(loc)).normalized().to_track_quat("-Z", "Y")
        META.setdefault("cams", {})[name] = dict(pos=list(loc), look=list(look), lens=lens)
        return o

    sc = Vector(META["screen"]["center"])
    hub = cam("hub", (0.30, -4.05, 0.68), (0.02, 0.25, 0.635))
    # dock: square on the screen; the app refines the distance per aspect ratio
    dock = cam("dock", (sc.x, sc.y - 1.12, sc.z), (sc.x, sc.y, sc.z))
    wide = cam("wide", (1.6, -5.2, 1.5), (0.0, 0.1, 0.45), lens=35)
    # review only: the terminal from the hub position on a long lens
    mon = cam("mon", (0.30, -4.05, 0.68), (sc.x, sc.y, sc.z + 0.07), lens=120)
    # review only, all from the hub position on long lenses: the desk left of the terminal (cap, printer, Binance
    # Wallet block), the desk right of the keyboard (tumbler), and the sticky note
    left = cam("left", (0.30, -4.05, 0.68), (-0.56, -0.20, 0.10), lens=135)
    right = cam("right", (0.30, -4.05, 0.68), (0.55, -0.40, 0.13), lens=170)
    note = cam("note", (0.30, -4.05, 0.68), (MON.x + 0.36, sc.y, sc.z + 0.09), lens=260)
    # review only: the Blitz board on the sill, and the Agentic Mining rig on the terminal
    sill = cam("sill", (0.30, -4.05, 0.68), (-0.67, WALL_Y - 0.10, WIN_Z0 + 0.185), lens=250)
    rig = cam("rig", (0.30, -4.05, 0.68), (MON.x - 0.105, MON.y - 0.10, SHELL_Z0 + SHELL[2] + 0.085), lens=250)
    return dict(hub=hub, dock=dock, wide=wide, mon=mon, left=left, right=right, note=note, sill=sill, rig=rig)


def setup_render(samples, w=1600, h=900):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for dv in prefs.devices:
            dv.use = True
        scene.cycles.device = "GPU"
    except Exception as e:
        print("GPU not set:", e)
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 8
    scene.cycles.transparent_max_bounces = 8
    scene.cycles.caustics_reflective = False
    scene.cycles.caustics_refractive = False
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    if LOOK == "agx":
        scene.view_settings.view_transform = "AgX"
        try:
            scene.view_settings.look = "AgX - Punchy"
        except Exception as e:
            print("look not set", e)
    else:
        scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.0
    scene.render.image_settings.file_format = "PNG"


# ---------------------------------------------------------------- build
build_room()
build_terminal()
rest, tilt = build_printer()
build_ticket(rest, tilt)
build_radio()
build_coins()
build_trophy()
build_lamp()
build_standees()
build_wall()
build_stand_ins()
build_partner()
build_tumbler()
build_cap()
build_note()
build_blitz()
build_rig()
build_lights()
cams = build_cameras()
finalize()
for ob in scene.objects:
    if ob.type == "MESH" and ob.get("smooth_all"):
        for p in ob.data.polygons:
            p.use_smooth = True
def is_static(o):
    q = o
    while q is not None:
        if q.name.startswith("M_"):
            return False
        q = q.parent
    return True


# Faces no camera can ever face are dropped before the unwrap, so the atlases spend their texels on what is seen.
# The app's camera stays inside the hull of these eye points (the hub on wide and on tall screens, docked near and far).
# Facing is linear in the eye position, so a face that turns away from every corner turns away from the whole hull.
_sc = Vector(META["screen"]["center"])
EYES = [
    Vector((0.30, -4.05, 0.68)), Vector((0.43, -5.99, 0.76)),  # hub: 16:9, pulled back to a square window
    Vector((-0.01, -2.70, 0.54)), Vector((0.19, -6.60, 0.66)),  # hub on a phone: wide to narrow
    Vector((_sc.x, _sc.y - 0.85, _sc.z)), Vector((_sc.x, _sc.y - 2.45, _sc.z)),  # docked: desktop to narrow phone
]
culled = 0
for ob in scene.objects:
    # (a mover keeps all its faces, since it turns; one that only shifts in place says so with "cull")
    if ob.type != "MESH" or not ob.get("atlas") or not (is_static(ob) or ob.get("cull")) or ob.name.startswith("S_screen"):
        continue
    mw = ob.matrix_world
    nm = mw.to_3x3()
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    dead = []
    for f in bm.faces:
        n = (nm @ f.normal).normalized()
        c = mw @ f.calc_center_median()
        # 0.12 is about 7 degrees past edge-on: a margin for bevel segments and for a pose just outside the hull
        if all((e - c).normalized().dot(n) < -0.12 for e in EYES):
            dead.append(f)
    if dead and len(dead) < len(bm.faces):
        culled += len(dead)
        # The dropped faces still block and bounce light: they stay in the scene as an X_ object (not baked, not
        # exported), or an object with its lit side removed would let the sun through and lose its shadow.
        keep_idx = {f.index for f in bm.faces} - {f.index for f in dead}
        rest = ob.copy()
        rest.data = ob.data.copy()
        rest.name = "X_dead_" + ob.name
        for key in ("atlas", "own_uv", "smooth_all"):
            if key in rest:
                del rest[key]
        col.objects.link(rest)
        rb = bmesh.new()
        rb.from_mesh(rest.data)
        rb.faces.ensure_lookup_table()
        bmesh.ops.delete(rb, geom=[f for f in rb.faces if f.index in keep_idx], context="FACES")
        rb.to_mesh(rest.data)
        rb.free()
        bmesh.ops.delete(bm, geom=dead, context="FACES")
        bm.to_mesh(ob.data)
    bm.free()
print("objects", len(scene.objects), "meshes", sum(1 for o in scene.objects if o.type == "MESH"), "culled faces", culled)

if MODE == "still":
    out = argv[1]
    which = argv[2] if len(argv) > 2 else "hub"
    samples = int(argv[3]) if len(argv) > 3 else 64
    width = int(argv[4]) if len(argv) > 4 else 1600
    setup_render(samples, width, round(width * 9 / 16))
    scene.camera = cams[which]
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("STILL_OK", out)


# ---------------------------------------------------------------- cut-outs for the share card
# `-- cutout <out.png> terminal|trophy [samples] [size]`: one prop on a clear background, lit by the room. Everything
# else stays in the scene, unseen by the camera, so the window's light and the room's bounce are still on the prop.
# scripts/card_art.py sets these on the share card's paper.
if MODE == "cutout":
    out = argv[1]
    which = argv[2] if len(argv) > 2 else "terminal"
    samples = int(argv[3]) if len(argv) > 3 else 96
    size = int(argv[4]) if len(argv) > 4 else 1400
    top = SHELL_Z0 + SHELL[2]
    groups = dict(
        # seen from its own front left, a little above: the screen looks into the card from the top right corner
        terminal=dict(names=("S_base", "S_slot_lip", "S_slot_dark", "S_btn", "S_led", "S_neck", "S_shell", "S_screen", "S_plate", "S_power", "S_note", "D_note_text", "X_scrawl"),
                      roots=(), eye=(-1.55, -3.35, 1.75), look=(MON.x + 0.02, MON.y, top * 0.5), lens=85),
        trophy=dict(names=(), roots=("M_trophy",), eye=(-0.95, -3.3, 1.45), look=(TROPHY_X, WALL_Y - 0.07, WIN_Z0 + 0.17), lens=200),
    )
    g = groups[which]
    if len(argv) > 5:  # another eye point, "x,y,z", to try an angle
        g["eye"] = tuple(float(v) for v in argv[5].split(","))
    if which == "terminal":
        # the screen is on: the 42 scrawl glows on the glass
        front = MON.y - SHELL[1] / 2
        k = SCR_W * 0.62 / 79.0
        pts = [((x - 49) * k, 0.0, -(y - 28) * k) for x, y in catmull(SCRAWL, 10)]
        tube("X_scrawl", pts, 0.0062, m=mat("screen_neon", "#FFFFFF", rough=0.4, emit="#D06BFF", estr=3.2), res=8, loc=(SCR_C.x, front + 0.02, SCR_C.z + 0.005))

    def shown(o):
        if o.name.removeprefix("X_dead_") in g["names"]:
            return True
        q = o
        while q is not None:
            if q.name in g["roots"]:
                return True
            q = q.parent
        return False

    n = 0
    for o in scene.objects:
        if o.type in ("MESH", "CURVE") and not shown(o):
            o.visible_camera = False
        elif o.type in ("MESH", "CURVE"):
            n += 1
    c = bpy.data.cameras.new("cutout")
    c.lens = g["lens"]
    c.sensor_width = 36
    c.clip_start, c.clip_end = 0.05, 60
    co = bpy.data.objects.new("cutout", c)
    col.objects.link(co)
    co.location = g["eye"]
    co.rotation_mode = "QUATERNION"
    co.rotation_quaternion = (Vector(g["look"]) - Vector(g["eye"])).normalized().to_track_quat("-Z", "Y")
    setup_render(samples, size, size)
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.camera = co
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("CUTOUT_OK", out, which, n, "objects")


# ---------------------------------------------------------------- the gate's coins
# `-- coins <outdir> [samples] [size]`: the three coins that roll along the lanes of the gate (the screen the site
# opens on, before the room has loaded; components/Gate.tsx). Each stands on its edge, seen face-on from a little
# above, on a clear background, lit by the room's sun and sky with the window frame taken away. The face is left
# blank: a coin is a solid of revolution, so as it rolls this picture does not change, and the page turns only the
# token's mark on top of it. A second render with the face painted black keeps what the lacquer reflects, to lay
# back over the mark. scripts/gate_art.py turns these into public/art/gate.
if MODE == "coins":
    from bpy_extras.object_utils import world_to_camera_view

    outdir = argv[1]
    samples = int(argv[2]) if len(argv) > 2 else 128
    size = int(argv[3]) if len(argv) > 3 else 768
    os.makedirs(outdir, exist_ok=True)
    for o in scene.objects:
        if o.type in ("MESH", "CURVE"):
            o.visible_camera = False
        if o.name.startswith("X_gobo"):
            o.hide_render = True
    P = Vector((0.0, -1.0, 0.6))  # clear air in front of the desk, in full sun
    R_RIM, R_FACE, T_RIM, T_FACE = 0.072, 0.058, 0.036, 0.046  # chunkier than the rack's coins: these are seen alone
    m_rim = mat("gate_rim", PAL["btc"], rough=0.3, coat=0.7)
    m_face = mat("gate_face", PAL["btc"], rough=0.36, coat=0.5)
    cyl("G_rim", R_RIM, T_RIM, tuple(P), rot=(math.pi / 2, 0, 0), bevel=0.008, seg=5, m=m_rim, verts=96)
    cyl("G_face", R_FACE, T_FACE, tuple(P), rot=(math.pi / 2, 0, 0), bevel=0.0035, seg=3, m=m_face, verts=96)
    pitch = math.radians(16)
    eye = P + 4.0 * Vector((0, -math.cos(pitch), math.sin(pitch)))
    c = bpy.data.cameras.new("coins")
    c.sensor_width = 36
    c.lens = 18 / ((R_RIM / 0.84) / 4.0)  # the coin fills 84% of the frame
    c.clip_start, c.clip_end = 0.05, 60
    co = bpy.data.objects.new("coins", c)
    col.objects.link(co)
    co.location = eye
    co.rotation_mode = "QUATERNION"
    co.rotation_quaternion = (P - eye).normalized().to_track_quat("-Z", "Y")
    setup_render(samples, size, size)
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.camera = co
    bpy.context.view_layer.update()

    def px(v):
        q = world_to_camera_view(scene, co, Vector(v))
        return [q.x * size, (1 - q.y) * size]

    front = P + Vector((0, -T_FACE / 2, 0))
    cx, cy = px(front)
    geo = dict(size=size, cx=cx, cy=cy, rx=px(front + Vector((R_FACE, 0, 0)))[0] - cx, ry=cy - px(front + Vector((0, 0, R_FACE)))[1],
               rim=px(P + Vector((R_RIM, 0, 0)))[0] - px(P)[0], foot=px(P + Vector((0, 0, -R_RIM)))[1], pitch=round(math.degrees(pitch), 2))
    json.dump(geo, open(os.path.join(outdir, "coins.json"), "w"), indent=1)
    for name in ("btc", "eth", "sol"):
        for m in (m_rim, m_face):
            m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = rgb(PAL[name])
        scene.render.filepath = os.path.join(outdir, f"coin-{name}.png")
        bpy.ops.render.render(write_still=True)
        m_face.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0, 0, 0, 1)
        scene.render.filepath = os.path.join(outdir, f"spec-{name}.png")
        bpy.ops.render.render(write_still=True)
    print("COINS_OK", outdir, geo)


# ---------------------------------------------------------------- bake + export
def T(v):
    """Blender (x right, y away, z up) -> three.js (x right, y up, z toward camera)."""
    return [round(v[0], 5), round(v[2], 5), round(-v[1], 5)]


def atlas_objects(name):
    return [o for o in scene.objects if o.type == "MESH" and o.get("atlas") == name]


def bake_atlas(name, size, samples, outdir):
    obs = atlas_objects(name)
    for o in scene.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
        for old in [u for u in o.data.uv_layers if u.name != "bake"]:
            o.data.uv_layers.remove(old)
        uv = o.data.uv_layers.get("bake") or o.data.uv_layers.new(name="bake")
        o.data.uv_layers.active = uv
        uv.active_render = True
    path = os.path.join(outdir, f"bake_{name.lower()}.jpg")
    uvpath = os.path.join(outdir, f"uv_{name.lower()}.npz")
    # REUSE=ROOM,HERO keeps an atlas already baked into outdir. An image only fits the unwrap it was baked with, and
    # smart_project does not repeat itself exactly (small islands of equal size can trade places between runs: a
    # reused PROPS atlas once left the trophy's plate black), so the unwrap is saved beside the image and put back
    # here, never made again. No saved unwrap, or a mesh that changed: the atlas is baked afresh.
    if name in os.environ.get("REUSE", "").split(","):
        saved = np.load(uvpath) if os.path.exists(path) and os.path.exists(uvpath) else {}
        if all(o.name in saved and len(saved[o.name]) == 2 * len(o.data.loops) for o in obs):
            for o in obs:
                o.data.uv_layers["bake"].data.foreach_set("uv", saved[o.name])
            print("REUSED", name, len(obs), "objects ->", path)
            return path, obs
        print("REUSE refused for", name, "(no saved unwrap, or the meshes changed): baking it")
    if not all(o.get("own_uv") for o in obs):
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0035 if size >= 4096 else 0.006, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode="OBJECT")
    unwrap = {}
    for o in obs:
        unwrap[o.name] = np.empty(2 * len(o.data.loops), dtype=np.float32)
        o.data.uv_layers["bake"].data.foreach_get("uv", unwrap[o.name])
    np.savez_compressed(uvpath, **unwrap)
    img = bpy.data.images.new("bake_" + name, size, size, alpha=False, float_buffer=True)
    mats = {s.material for o in obs for s in o.material_slots if s.material}
    for m in mats:
        nt = m.node_tree
        n = nt.nodes.get("BAKE") or nt.nodes.new("ShaderNodeTexImage")
        n.name = "BAKE"
        n.image = img
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.render.bake.margin = 12 if size >= 4096 else 8
    scene.render.bake.use_clear = True
    try:
        scene.render.bake.view_from = "ACTIVE_CAMERA"
    except Exception as e:
        print("view_from not set", e)
    # Bake ONE joined copy (a bake per object costs a full scene sync each); the originals share its UVs, so the image fits them.
    for o in scene.objects:
        o.select_set(False)
    dups = []
    for o in obs:
        d = o.copy()
        d.data = o.data.copy()
        mw = o.matrix_world.copy()
        d.parent = None
        d.matrix_world = mw
        col.objects.link(d)
        d.select_set(True)
        dups.append(d)
        o.hide_render = True
    bpy.context.view_layer.objects.active = dups[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = "JOINED_" + name
    joined.data.uv_layers.active = joined.data.uv_layers["bake"]
    for o in scene.objects:
        o.select_set(False)
    joined.select_set(True)
    bpy.context.view_layer.objects.active = joined
    bpy.ops.object.bake(type="COMBINED")
    bpy.data.objects.remove(joined)
    for o in obs:
        o.hide_render = False
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 93
    scene.render.image_settings.color_mode = "RGB"
    img.save_render(path, scene=scene)
    tris = sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in obs)
    print("BAKED", name, len(obs), "objects", tris, "tris ->", path)
    return path, obs


if MODE == "bake":
    outdir = argv[1]
    samples = int(argv[2]) if len(argv) > 2 else 256
    scale = float(argv[3]) if len(argv) > 3 else 1.0
    os.makedirs(outdir, exist_ok=True)
    setup_render(samples)
    scene.camera = cams["hub"]
    # movers that travel, and overlay planes, must not shade the bake
    for o in scene.objects:
        if o.name.startswith("D_ticket") or o.name == "D_note_text" or (o.name.startswith("D_coin_") and o.name.endswith("_mark")):
            o.hide_render = True
        # the Blitz board's coins run their lanes, and its counter is written by the app
        if re.match(r"D_blitz_(btc|eth|sol)_|D_blitz_count$", o.name):
            o.hide_render = True
    baked = {}
    for name, size in (("ROOM", 4096), ("HERO", 4096), ("PROPS", 4096), ("SHELL", 3072)):
        baked[name] = bake_atlas(name, int(size * scale), samples, outdir)
    # export materials: one per atlas, textured with the bake
    for name, (path, obs) in baked.items():
        m = bpy.data.materials.new("BAKED_" + name)
        m.use_nodes = True
        nt = m.node_tree
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(path)
        nt.links.new(t.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
        nt.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
        for o in obs:
            o.data.materials.clear()
            o.data.materials.append(m)
            for pl in o.data.polygons:
                pl.material_index = 0  # (a mesh that wore two materials, such as the chequered sheet, wears one now)
    # dynamic parts keep plain placeholder materials; the app dresses them
    plain = {}
    for o in scene.objects:
        if o.type == "MESH" and o.name.startswith("D_"):
            key = o.name
            pm = bpy.data.materials.new("DYN_" + key[2:])
            pm.use_nodes = True
            o.data.materials.clear()
            o.data.materials.append(pm)
    for o in scene.objects:
        o.select_set(False)
    n = 0
    for o in scene.objects:
        if o.name.startswith("X_") or o.type in ("LIGHT", "CAMERA"):
            continue
        o.hide_render = False
        o.select_set(True)
        n += 1
    glb = os.path.join(outdir, "room.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=False, export_yup=True, export_image_format="AUTO", export_cameras=False, export_lights=False, export_extras=False, export_materials="EXPORT", export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=12)
    # sidecar: anchors in three.js space
    def conv(dct):
        out = {}
        for k, v in dct.items():
            if isinstance(v, dict):
                out[k] = conv(v)
            elif isinstance(v, (list, tuple)) and len(v) == 3 and k in ("pos", "look", "center", "pivot", "aim", "dir"):
                out[k] = T(v)
            elif isinstance(v, list) and v and isinstance(v[0], dict):
                out[k] = [conv(x) for x in v]
            else:
                out[k] = v
        return out

    meta = conv(META)
    meta["lens"] = dict(focal=50, sensor=36)
    json.dump(meta, open(os.path.join(outdir, "room.json"), "w"), indent=1)
    print("EXPORT_OK", glb, n, "objects", round(os.path.getsize(glb) / 1e6, 2), "MB")
