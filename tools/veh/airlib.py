"""Aircraft building blocks: lofted superellipse fuselages, NACA-section wings/blades, text decals with UVs."""
import math, numpy as np, bpy
from mathutils import Vector
import vehlib as V

def _interp(st, y):
    """st: list of (y, half_w, z_bot, z_top, exp) sorted by y descending or ascending; smooth (monotone cubic) interpolation."""
    from scipy.interpolate import PchipInterpolator
    S = sorted(st, key=lambda s: s[0]); Y = np.array([s[0] for s in S])
    cols = [PchipInterpolator(Y, np.array([s[k] for s in S])) for k in range(1, 5)]
    return [float(c(y)) for c in cols]

def loft(stations, name, cat, nseg=40, nsec=60, xoff=0.0, cap=True):
    """Fuselage/boom/nacelle along Y. stations: (y, half_width, z_bottom, z_top, superellipse_exponent)."""
    ys = [s[0] for s in stations]; y0, y1 = min(ys), max(ys)
    # cosine spacing: more sections near the ends (nose/tail curvature)
    T = (1 - np.cos(np.linspace(0, math.pi, nsec))) / 2; Ys = y0 + (y1 - y0) * T
    Vt, F = [], []
    for y in Ys:
        hw, zb, zt, e = _interp(stations, y); zc = (zb + zt) / 2; hh = max(1e-4, (zt - zb) / 2); hw = max(1e-4, hw)
        for k in range(nseg):
            a = 2 * math.pi * k / nseg; c, s = math.cos(a), math.sin(a)
            x = hw * np.sign(c) * abs(c) ** (2 / e); z = hh * np.sign(s) * abs(s) ** (2 / e)
            Vt.append((xoff + x, y, zc + z))
    for i in range(nsec - 1):
        for k in range(nseg):
            a, b = i * nseg + k, i * nseg + (k + 1) % nseg
            F.append((a, b, b + nseg, a + nseg))
    if cap:
        c0 = len(Vt); Vt.append((xoff, Ys[0], np.mean([v[2] for v in Vt[:nseg]]))); c1 = len(Vt); Vt.append((xoff, Ys[-1], np.mean([v[2] for v in Vt[(nsec - 1) * nseg:(nsec) * nseg]])))
        for k in range(nseg):
            F.append((c0, (k + 1) % nseg, k)); F.append((c1, (nsec - 1) * nseg + k, (nsec - 1) * nseg + (k + 1) % nseg))
    o = V.obj_from(Vt, F, name, cat); _outward(o); return o

def _outward(o):
    _outward_wing(o)

def naca(t, n=14, camber=0.0):
    up, lo = [], []
    for i in range(n + 1):
        u = (1 - math.cos(i / n * math.pi)) / 2
        th = 5 * t * (0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4)
        yc = camber * 4 * u * (1 - u)
        up.append((u, yc + th)); lo.append((u, yc - th))
    return up[::-1] + lo[1:]   # TE -> upper -> LE -> lower -> TE

def surface(sections, name, cat, t=0.12, camber=0.02, n=14, vertical=False):
    """Wing/tail/blade from spanwise sections: (x_span, y_LE, z, chord[, twist_rad]). LE points +Y (forward), chord runs to -Y.
    vertical=True: span goes up (+Z) with x the thickness axis (fins)."""
    P = naca(t, n, camber); m = len(P); Vt, F = [], []
    for sec in sections:
        xs, yle, z, ch = sec[:4]; tw = sec[4] if len(sec) > 4 else 0.0
        for (u, v) in P:
            a, b = -u * ch, v * ch   # local chordwise (along -Y), thickness
            a, b = a * math.cos(tw) - b * math.sin(tw), a * math.sin(tw) + b * math.cos(tw)
            if vertical: Vt.append((b, yle + a, xs))
            else: Vt.append((xs, yle + a, z + b))
    ns = len(sections)
    for i in range(ns - 1):
        for k in range(m - 1):
            a0, a1 = i * m + k, i * m + k + 1
            F.append((a0, a1, a1 + m, a0 + m))
    for i, sgn in ((0, 1), (ns - 1, -1)):   # tip / root caps
        c = len(Vt); Vt.append(tuple(np.mean([Vt[i * m + k] for k in range(m)], 0)))
        for k in range(m - 1): F.append((c, i * m + k, i * m + k + 1) if sgn > 0 else (c, i * m + k + 1, i * m + k))
    o = V.obj_from(Vt, F, name, cat)
    for p in o.data.polygons: p.use_smooth = True
    _outward_wing(o); return o

def _outward_wing(o):
    """Closed thin surface: orient by signed volume (robust where a centroid test is ambiguous)."""
    me = o.data; me.update(); vol = 0.0; c0 = sum((v.co for v in me.vertices), Vector()) / max(1, len(me.vertices))
    for p in me.polygons:
        vs = [me.vertices[i].co - c0 for i in p.vertices]
        for k in range(1, len(vs) - 1): vol += vs[0].dot(vs[k].cross(vs[k + 1]))
    if vol < 0: me.flip_normals()

def mirror_obj(o, name=None):
    m = o.data.copy(); o2 = bpy.data.objects.new(name or o.name + 'M', m); bpy.context.collection.objects.link(o2)
    for v in m.vertices: v.co.x = -v.co.x
    m.flip_normals(); o2.location = (-o.location[0], o.location[1], o.location[2]); return o2

def tube(pts, r, name, cat, seg=10):
    """Swept circular tube through 3D points (r: one radius, or one per point for a flared/tapered tube)."""
    Vt, F = [], []; P = [Vector(p) for p in pts]; n = len(P)
    for i, p in enumerate(P):
        d = (P[min(n - 1, i + 1)] - P[max(0, i - 1)]).normalized(); a = d.orthogonal().normalized(); b = d.cross(a)
        for k in range(seg):
            t = 2 * math.pi * k / seg; Vt.append(p + (a * math.cos(t) + b * math.sin(t)) * (r[i] if isinstance(r, (list, tuple)) else r))
    for i in range(n - 1):
        for k in range(seg): F.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
    o = V.obj_from(Vt, F, name, cat); _outward(o); return o

def text_decal(bvh, cx, cy, w, h, plane, sign, name='text', off=0.004, flip_u=False, uvr=(0, 0, 1, 1), flip_v=False):
    """Rectangle decal carrying UVs 0..1 (the sim draws a canvas texture with the lettering into the 'text' category)."""
    poly = [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)]
    V2, F = V.tri2d(poly, min(w, h) / 3)
    V3, F3 = V.project(V2, F, plane, sign, bvh, off)
    if not F3: return []
    idx = []; (a, b), ax = V.AXES[plane]
    o_ = [0, 0, 0]; o_[ax] = sign
    F3 = V.orient_out(V3, F3, Vector(o_))
    ob = V.obj_from(V3, F3, name, 'text')
    # recover each projected vertex's 2D coords for the UVs
    uvl = ob.data.uv_layers.new(name='uv')
    for li, loop in enumerate(ob.data.loops):
        p = ob.data.vertices[loop.vertex_index].co; u = (p[a] - (cx - w / 2)) / w; v = (p[b] - (cy - h / 2)) / h
        if flip_u: u = 1 - u
        if flip_v: v = 1 - v
        uvl.data[li].uv = (uvr[0] + u * (uvr[2] - uvr[0]), uvr[1] + v * (uvr[3] - uvr[1]))   # sub-rectangle of a text atlas
    return [ob]

def sdf_obj(lo, hi, step, fn, name, cat, tris=None, blur=0.8):
    g = V.Grid(lo, hi, step); o = g.mesh(fn(g).astype(np.float32), name, blur=blur); V.set_cat(o, cat)
    if tris: V.decimate(o, tris)
    for p in o.data.polygons: p.use_smooth = True
    return o

def sharp(o, deg=32):
    """Mark edges sharper than deg as sharp so highlights break on creases (smooth elsewhere)."""
    for p in o.data.polygons: p.use_smooth = True
    try: o.data.set_sharp_from_angle(angle=math.radians(deg))
    except Exception:
        try: o.data.use_auto_smooth = True; o.data.auto_smooth_angle = math.radians(deg)
        except Exception: pass

def tint(o, fn):
    """Multiply baked AO by a per-vertex colour fn(co) -> rgb (exported through the 'vcol' attribute)."""
    me = o.data; ao = me.color_attributes.get('ao')
    if not me.color_attributes.get('vcol'): me.color_attributes.new('vcol', 'FLOAT_COLOR', 'POINT')
    vc = me.color_attributes['vcol']
    for i, v in enumerate(me.vertices):
        a = ao.data[i].color[0] if ao else 1.0; c = fn(o.matrix_world @ v.co); vc.data[i].color = (c[0] * a, c[1] * a, c[2] * a, 1)

def sect_sdf(g, stations):
    """Approximate SDF of a lofted superellipse body along Y (stations as in loft), for smooth unions with other SDF parts."""
    from scipy.interpolate import PchipInterpolator
    S = sorted(stations, key=lambda s: s[0]); Y = np.array([s[0] for s in S])
    ys = g.ax[1]; cols = [PchipInterpolator(Y, np.array([s[k] for s in S]), extrapolate=False)(ys) for k in range(1, 5)]
    hw, zb, zt, e = [np.nan_to_num(c, nan=v)[None, :, None] for c, v in zip(cols, (1e-3, 0, 0, 2))]
    hh = np.maximum((zt - zb) / 2, 1e-3); zc = (zb + zt) / 2; hw = np.maximum(hw, 1e-3)
    q = ((np.abs(g.X) / hw) ** e + (np.abs(g.Z - zc) / hh) ** e) ** (1 / e)
    d = (q - 1) * np.minimum(hw, hh)
    out = (ys < Y[0]) | (ys > Y[-1])
    d[:, out, :] = 1.0
    return d

# ---------------------------------------------------------------- radial (wrap-around) glazing
def round_poly(poly, r, n=5):
    """Round every corner of a 2D polygon with a circular-ish arc of radius ~r (n points per corner); r may be a list (one per corner)."""
    R = list(r) if isinstance(r, (list, tuple)) else [r] * len(poly)
    if max(R) <= 0: return [tuple(p) for p in poly]
    P = np.array(poly, float); out = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
        if R[i] <= 0: out.append(tuple(b)); continue
        u = a - b; w = c - b; lu, lw = np.linalg.norm(u), np.linalg.norm(w)
        rr = min(R[i], 0.45 * lu, 0.45 * lw); p0 = b + u / lu * rr; p1 = b + w / lw * rr
        for t in np.linspace(0, 1, n):   # quadratic Bezier p0 -> b -> p1
            out.append(tuple((1 - t) ** 2 * p0 + 2 * (1 - t) * t * b + t ** 2 * p1))
    return out

def _ang(p, c):
    d = np.array(p, float) - np.array(c, float)
    return (math.atan2(d[0], d[1]), math.atan2(d[2], math.hypot(d[0], d[1])))   # (azimuth from +Y toward +X, elevation)

def radial_project(V2, F, c, bvh, off):
    """Map 2D (azimuth, elevation) vertices to the surface by casting rays outward from c."""
    from mathutils import Vector
    C = Vector(c); out = []
    for az, el in V2:
        d = Vector((math.cos(el) * math.sin(az), math.cos(el) * math.cos(az), math.sin(el)))
        hit = bvh.ray_cast(C, d, 20.0)
        if hit[0] is None: out.append(None); continue
        n = hit[1] if hit[1].dot(d) > 0 else -hit[1]
        out.append(hit[0] + n * off)
    idx, V3 = {}, []
    for i, p in enumerate(out):
        if p is not None: idx[i] = len(V3); V3.append(p)
    F3 = [tuple(idx[k] for k in f) for f in F if all(k in idx for k in f)]
    return V3, F3

def radial_decal(bvh, pts3d, c, cat, name='rdecal', off=0.006, h=0.02, round_r=0.0, grow=0.0, holes=()):
    """Pane/frame that follows a wrap-around surface: outline given as approximate 3D points, triangulated in the
    angular space seen from the interior point c and projected onto the skin (no planar stretching at the corners).
    round_r / grow / h are in metres (converted with the mean distance from c)."""
    from carbuild import offset_poly
    A2 = [_ang(p, c) for p in pts3d]; R = float(np.mean([np.linalg.norm(np.array(p) - np.array(c)) for p in pts3d]))
    poly = round_poly(A2, round_r / R) if round_r else A2
    if grow: poly = offset_poly(poly, grow / R)
    H = [offset_poly(round_poly([_ang(p, c) for p in hh], round_r / R) if round_r else [_ang(p, c) for p in hh], 0) for hh in holes]
    V2, F = V.tri2d(poly, h / R, H)
    V3, F3 = radial_project([(p[0], p[1]) for p in V2], F, c, bvh, off)
    if not F3: return []
    Cv = np.array(c); res = []
    for f in F3:   # orient outward (away from c)
        a, b, d = (np.array(V3[i]) for i in f); nrm = np.cross(b - a, d - a)
        res.append(f if nrm.dot(a - Cv) >= 0 else f[::-1])
    return [V.obj_from(V3, res, name, cat)]

def radial_ring(bvh, pts3d, c, cat, w, name='rframe', off=0.005, h=0.02, round_r=0.0):
    """Thin frame/outline around a radial pane (w metres wide, just outside the pane)."""
    from carbuild import offset_poly
    A2 = [_ang(p, c) for p in pts3d]; R = float(np.mean([np.linalg.norm(np.array(p) - np.array(c)) for p in pts3d]))
    inner = round_poly(A2, round_r / R) if round_r else A2
    outer = offset_poly(inner, w / R)
    V2, F = V.tri2d(outer, h / R, [offset_poly(inner, -0.002 / R)])   # long thin triangles along the ring
    V3, F3 = radial_project([(p[0], p[1]) for p in V2], F, c, bvh, off)
    if not F3: return []
    Cv = np.array(c); res = []
    for f in F3:
        a, b, d = (np.array(V3[i]) for i in f); nrm = np.cross(b - a, d - a)
        res.append(f if nrm.dot(a - Cv) >= 0 else f[::-1])
    return [V.obj_from(V3, res, name, cat)]

def radial_cut(body, pts3d, c, shrink=0.01):
    """Delete body faces seen from c inside the pane outline (opens the skin under see-through glazing)."""
    import bmesh
    from skimage import measure
    from carbuild import offset_poly
    A2 = [_ang(p, c) for p in pts3d]; R = float(np.mean([np.linalg.norm(np.array(p) - np.array(c)) for p in pts3d]))
    P = np.array(offset_poly(A2, -shrink / R))
    me = body.data; bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    kill = [f for f in bm.faces if measure.points_in_poly([list(_ang(tuple(f.calc_center_median()), c))], P)[0]]
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(me); bm.free()

# ---------------------------------------------------------------- multi-colour paint on one skin (no overlay decals)
def paint_split(ob, cuts, fn):
    """Two-tone paint without decals: cut the skin along planes so every colour boundary is a straight, clean edge, then give each
    face the category fn(x, y, z) of its centre (one material group per colour, no extra triangles on top of the skin).
    cuts: (plane_point, plane_normal, box_lo, box_hi) - only faces with a vertex inside the box (+5 cm) are cut."""
    import bmesh
    me = ob.data; bm = bmesh.new(); bm.from_mesh(me)
    for co, no, lo, hi in cuts:
        lo = np.array(lo) - 0.05; hi = np.array(hi) + 0.05
        faces = [f for f in bm.faces if any(np.all((np.array(v.co) >= lo) & (np.array(v.co) <= hi)) for v in f.verts)]
        if not faces: continue
        edges = list({e for f in faces for e in f.edges}); verts = list({v for f in faces for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=verts + edges + faces, plane_co=co, plane_no=no, dist=1e-6)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(me); bm.free()
    idx = {}
    for p in me.polygons:
        c = fn(*(ob.matrix_world @ p.center))
        if c not in idx: idx[c] = V.add_cat_slot(ob, c)
        p.material_index = idx[c]
    return ob

def const_uv(o, uv):
    """Every corner of o samples one texel area of the text atlas (e.g. its solid white patch: white trim in the 'text' group)."""
    l = o.data.uv_layers.new(name='uv')
    for d in l.data: d.uv = uv
    return o

def round_open(pts, r, n=5):
    """Round the inner corners of an open 2D polyline (end points kept)."""
    if len(pts) < 3: return list(pts)
    out = [tuple(pts[0])]
    for i in range(1, len(pts) - 1):
        a, b, c = (np.array(pts[k], float) for k in (i - 1, i, i + 1))
        u = a - b; w = c - b; lu, lw = np.linalg.norm(u), np.linalg.norm(w); rr = min(r, 0.45 * lu, 0.45 * lw)
        p0 = b + u / lu * rr; p1 = b + w / lw * rr
        for t in np.linspace(0, 1, n): out.append(tuple((1 - t) ** 2 * p0 + 2 * (1 - t) * t * b + t ** 2 * p1))
    out.append(tuple(pts[-1])); return out

def surface_normals(o, bvh, r=0.04, crease=0.75):
    """Smooth shading normals taken from the (finer) source surface: each corner gets the average of the surface normals found
    around its vertex (radius r), keeping only those that agree with its own face (so creases stay sharp). Removes the faint
    terracing of marching-cubes skins in sharp reflections (metallic paint, glass) without moving a vertex."""
    me = o.data; M = o.matrix_world; N3 = M.to_3x3().inverted().transposed()
    samp = []
    for v in me.vertices:
        p = M @ v.co; n0 = (N3 @ v.normal).normalized(); t1 = n0.orthogonal().normalized(); t2 = n0.cross(t1); ns = []
        for k in range(7):
            q = p if k == 6 else p + (t1 * math.cos(k * 1.0472) + t2 * math.sin(k * 1.0472)) * r
            h = bvh.find_nearest(q)
            if h[0] is not None: ns.append(h[1] if h[1].dot(n0) >= 0 else -h[1])
        samp.append(ns)
    out = []
    for p in me.polygons:
        fn = (N3 @ p.normal).normalized()
        for vi in p.vertices:
            ok = [n for n in samp[vi] if n.dot(fn) > crease]
            s = sum(ok, Vector()) if ok else fn
            out.append(tuple((M.to_3x3().transposed() @ s).normalized()) if ok else tuple(p.normal))   # world -> object normal
    for p in me.polygons: p.use_smooth = True
    me.normals_split_custom_set(out)
    return o
