"""Vehicle modelling library for the Police UAV Simulator (run with the Blender `bpy` module).

Shapes are signed-distance fields sampled on a voxel grid, meshed with marching cubes and decimated in Blender.
Crisp details (glass, lamps, panel seams, livery) are 2D outlines projected onto the body surface.
Everything is in metres. Builder axes: X right, Y forward (nose at +Y), Z up. The export turns this into the
simulator's three.js axes (x right, y up, nose at -z) and the CARS_J format read by carPartsJ().
"""
import math, base64, json
import numpy as np
import bpy, bmesh
from mathutils import Vector, geometry
from mathutils.bvhtree import BVHTree
from scipy import ndimage
from skimage import measure, draw

# ---------------------------------------------------------------- SDF primitives (vectorised over grid arrays)
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)

def rbox(X, Y, Z, c, half, r=0.0):
    q = np.stack([np.abs(X - c[0]) - half[0] + r, np.abs(Y - c[1]) - half[1] + r, np.abs(Z - c[2]) - half[2] + r])
    return np.linalg.norm(np.maximum(q, 0), axis=0) + np.minimum(q.max(axis=0), 0) - r
def ellipsoid(X, Y, Z, c, rad):
    k0 = np.sqrt(((X - c[0]) / rad[0]) ** 2 + ((Y - c[1]) / rad[1]) ** 2 + ((Z - c[2]) / rad[2]) ** 2)
    return (k0 - 1) * min(rad)
def cyl_x(X, Y, Z, cy, cz, r, x0, x1):   # cylinder along X between x0..x1
    d = np.sqrt((Y - cy) ** 2 + (Z - cz) ** 2) - r
    e = np.maximum(x0 - X, X - x1)
    return np.minimum(np.maximum(d, e), 0) + np.sqrt(np.maximum(d, 0) ** 2 + np.maximum(e, 0) ** 2)
def capsule(X, Y, Z, a, b, r):
    a = np.array(a, float); b = np.array(b, float); ba = b - a
    pa = np.stack([X - a[0], Y - a[1], Z - a[2]])
    h = np.clip((pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / ba.dot(ba), 0, 1)
    return np.sqrt((pa[0] - ba[0] * h) ** 2 + (pa[1] - ba[1] * h) ** 2 + (pa[2] - ba[2] * h) ** 2) - r

class Grid:
    """Voxel grid with helpers to turn 2D outlines (side / plan / front views) into extruded 3D SDFs."""
    def __init__(self, lo, hi, step):
        self.lo = np.array(lo, float); self.step = step
        self.n = np.ceil((np.array(hi, float) - self.lo) / step).astype(int) + 1
        ax = [self.lo[i] + np.arange(self.n[i]) * step for i in range(3)]
        self.ax = ax
        self.X, self.Y, self.Z = np.meshgrid(ax[0], ax[1], ax[2], indexing='ij')
    def view(self, poly, a, b, fine=0.004, mirror_x=False, warp=None):
        """SDF of a 2D polygon in the plane of axes a,b (0=X,1=Y,2=Z), extruded along the third axis."""
        poly = np.array(poly, float)
        if mirror_x and a == 0: poly = np.concatenate([poly, (poly * [-1, 1])[::-1]])
        A0, A1 = self.ax[a][0] - 0.05, self.ax[a][-1] + 0.05; B0, B1 = self.ax[b][0] - 0.05, self.ax[b][-1] + 0.05
        na, nb = int((A1 - A0) / fine) + 1, int((B1 - B0) / fine) + 1
        rr, cc = draw.polygon((poly[:, 0] - A0) / fine, (poly[:, 1] - B0) / fine, (na, nb))
        m = np.zeros((na, nb), bool); m[rr, cc] = True
        sd = (ndimage.distance_transform_edt(~m) - ndimage.distance_transform_edt(m)) * fine
        G = [self.X, self.Y, self.Z]
        Ga, Gb = (G[a], G[b]) if warp is None else warp(self.X, self.Y, self.Z)
        ia = (Ga - A0) / fine; ib = (Gb - B0) / fine
        return ndimage.map_coordinates(sd, [ia.ravel(), ib.ravel()], order=1, mode='nearest').reshape(G[a].shape)
    def mesh(self, sdf, name, iso=0.0, blur=0.0):
        if blur: sdf = ndimage.gaussian_filter(sdf, blur)
        v, f, nrm, _ = measure.marching_cubes(sdf, iso, spacing=(self.step,) * 3)
        v = v + self.lo
        me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], f.tolist()); me.update()
        ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
        return ob

# ---------------------------------------------------------------- Blender helpers
CATS = ['paint', 'dark', 'glass', 'light', 'rim', 'grey', 'livery', 'white', 'blue', 'steel', 'blade', 'stripe', 'text']
def mat(cat):
    m = bpy.data.materials.get(cat) or bpy.data.materials.new(cat); return m
def set_cat(ob, cat):
    ob.data.materials.clear(); ob.data.materials.append(mat(cat))
    for p in ob.data.polygons: p.material_index = 0
    return ob
def add_cat_slot(ob, cat):
    names = [m.name for m in ob.data.materials]
    if cat not in names: ob.data.materials.append(mat(cat)); names.append(cat)
    return names.index(cat)
def obj_from(verts, faces, name, cat, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces]); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); set_cat(ob, cat)
    for p in me.polygons: p.use_smooth = smooth
    return ob
def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev); old = ob.data; ob.modifiers.clear(); ob.data = me
    bpy.data.meshes.remove(old); return ob
def decimate(ob, tris):
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if n > tris:
        m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True
        apply_mods(ob)
    return ob
def smooth_all(ob, flag=True, angle=None):
    for p in ob.data.polygons: p.use_smooth = flag
    return ob
def join(obs, name):
    obs = [o for o in obs if o]
    bm = bmesh.new(); mats = []
    for o in obs:
        me = o.data; mp = []
        for m in me.materials:
            if m.name not in mats: mats.append(m.name)
            mp.append(mats.index(m.name))
        tmp = me.copy(); tmp.transform(o.matrix_basis)
        for p in tmp.polygons: p.material_index = mp[p.material_index] if mp else 0
        bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for n in mats: me.materials.append(mat(n))
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    for o in obs: bpy.data.objects.remove(o)
    return ob
def clear_scene():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
def bvh_of(ob):
    bpy.context.view_layer.update()
    me = ob.data; return BVHTree.FromPolygons([ob.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])

# ---------------------------------------------------------------- outline projection (decals with real geometry)
AXES = {   # plane -> (2D axes, ray direction for the +side copy, ray origin coordinate)
    'side': ((1, 2), 0), 'front': ((0, 2), 1), 'top': ((0, 1), 2)}
def resample(poly, h):
    poly = [Vector((p[0], p[1])) for p in poly]; out = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]; n = max(1, int((b - a).length / h))
        out += [a.lerp(b, k / n) for k in range(n)]
    return out
def tri2d(poly, h, holes=()):
    """Triangulate a 2D outline (optionally with holes) with interior points every h metres."""
    outer = resample(poly, h); loops = [outer] + [resample(H, h) for H in holes]
    verts, edges = [], []
    for L in loops:
        s = len(verts); verts += L; edges += [(s + i, s + (i + 1) % len(L)) for i in range(len(L))]
    P = np.array([(p.x, p.y) for p in outer]); mn, mx = P.min(0), P.max(0)
    gx, gy = np.meshgrid(np.arange(mn[0] + h / 2, mx[0], h), np.arange(mn[1] + h / 2, mx[1], h))
    pts = np.stack([gx.ravel(), gy.ravel()], 1)
    if len(pts):
        ins = measure.points_in_poly(pts, P)
        for H in holes: ins &= ~measure.points_in_poly(pts, np.array(H))
        # keep interior points away from the outline so no sliver triangles
        for p in pts[ins]:
            verts.append(Vector((p[0], p[1])))
    r = geometry.delaunay_2d_cdt(verts, edges, [], 1, 1e-7)
    V = [(v.x, v.y) for v in r[0]]; F = [tuple(f) for f in r[2]]
    if holes:
        HP = [np.array(H) for H in holes]
        F = [f for f in F if not any(measure.points_in_poly([np.mean([V[i] for i in f], 0)], H)[0] for H in HP)]
    return V, F
def project(V2, F, plane, sign, bvh, off, far=6.0):
    (a, b), ax = AXES[plane]
    out, keep = [], []
    for p in V2:
        o = [0.0, 0.0, 0.0]; o[a], o[b] = p; o[ax] = far * sign
        d = [0.0, 0.0, 0.0]; d[ax] = -sign
        hit = bvh.ray_cast(Vector(o), Vector(d), far * 2)
        if hit[0] is None: out.append(None); continue
        n = hit[1]
        if abs(n.dot(Vector(d))) < 0.28: out.append(None); continue   # grazing hit: would smear the outline down a steep side
        if n.dot(Vector(d)) > 0: n = -n
        out.append(hit[0] + n * off)
    idx, V3 = {}, []
    for i, q in enumerate(out):
        if q is not None: idx[i] = len(V3); V3.append(q)
    def ok(f):   # drop triangles stretched across two surfaces (e.g. one corner on the roof, one on the side)
        for i, j in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])):
            d2 = math.hypot(V2[i][0] - V2[j][0], V2[i][1] - V2[j][1]); d3 = (out[i] - out[j]).length
            if d3 > 2.2 * d2 + 0.01: return False
        return True
    F3 = [tuple(idx[i] for i in f) for f in F if all(i in idx for i in f) and ok(f)]
    if sign < 0 or plane == 'top' and False: pass
    # face winding: outward facing (towards the ray origin)
    return V3, F3
def orient_out(V3, F3, outward):
    res = []
    for f in F3:
        a, b, c = (V3[i] for i in f); n = (b - a).cross(c - a)
        res.append(f if n.dot(outward) >= 0 else f[::-1])
    return res
def decal(bvh, poly, plane, cat, off=0.003, h=0.02, sign=1, mirror=False, holes=(), name='decal'):
    V2, F = tri2d(poly, h, holes)
    obs = []
    for sg in ([sign, -sign] if mirror and plane != 'side' else [sign]):
        V3, F3 = project(V2, F, plane, sg, bvh, off)
        if not F3: continue
        o = [0, 0, 0]; o[AXES[plane][1]] = sg
        obs.append(obj_from(V3, orient_out(V3, F3, Vector(o)), name, cat))
    if mirror and plane == 'side':   # left side = right side mirrored through X=0
        for sg in (1, -1):
            V3, F3 = project(V2, F, 'side', sg, bvh, off)
            if F3: obs.append(obj_from(V3, orient_out(V3, F3, Vector((sg, 0, 0))), name, cat))
    elif plane == 'side' and not mirror:
        pass
    return obs
def cut_under(body, poly, plane, sign=1, both=False, h=None):
    """Delete body faces whose centre projects inside the outline (to open windows for see-through glass)."""
    (a, b), ax = AXES[plane]; P = np.array(poly)
    me = body.data; bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    kill = []
    for f in bm.faces:
        c = f.calc_center_median(); n = f.normal
        if not both and (c[ax] * sign) <= 0: continue
        if abs(n[ax]) < 0.15: continue
        if measure.points_in_poly([[c[a], c[b]]], P)[0]: kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(me); bm.free()

# ---------------------------------------------------------------- lathe (tyres, discs, hubs) and wheels
def lathe(profile, seg, name, cat, axis_x=True, start=0.0, sweep=2 * math.pi, closed=True):
    """profile: list of (r, x). Revolved around the X axis."""
    V, F = [], []; n = len(profile); S = seg if closed else seg + 1
    for k in range(S):
        t = start + sweep * k / seg; c, s = math.cos(t), math.sin(t)
        for r, x in profile: V.append((x, r * c, r * s))
    for k in range(seg):
        k2 = (k + 1) % S if closed else k + 1
        for i in range(n - 1):
            F.append((k * n + i, k * n + i + 1, k2 * n + i + 1, k2 * n + i))
    return obj_from(V, F, name, cat)
def ring_face(r0, r1, x, seg, name, cat, facing=1):
    V, F = [], []
    for k in range(seg):
        t = 2 * math.pi * k / seg; V += [(x, r0 * math.cos(t), r0 * math.sin(t)), (x, r1 * math.cos(t), r1 * math.sin(t))]
    for k in range(seg):
        a, b, c, d = 2 * k, 2 * k + 1, 2 * ((k + 1) % seg) + 1, 2 * ((k + 1) % seg)
        F.append((a, b, c, d) if facing > 0 else (d, c, b, a))
    return obj_from(V, F, name, cat)
def extrude2d(V2, F, z0, z1, name, cat, outline=None):
    """Prism from a triangulated 2D shape in the YZ plane between x=z0 and x=z1 (side walls from the boundary)."""
    n = len(V2); V = [(z1, p[0], p[1]) for p in V2] + [(z0, p[0], p[1]) for p in V2]
    Fs = [f for f in F] + [tuple(i + n for i in f[::-1]) for f in F]
    # boundary edges
    cnt = {}
    for f in F:
        for i in range(3):
            e = (f[i], f[(i + 1) % 3]); k = tuple(sorted(e)); cnt[k] = cnt.get(k, []) + [e]
    for k, es in cnt.items():
        if len(es) == 1:
            a, b = es[0]; Fs.append((b, a, a + n, b + n))
    return obj_from(V, Fs, name, cat)

def tyre(R, w, rim_r, name='tyre', seg=40, grooves=3):
    """Tyre with rounded shoulders, bulged sidewall and circumferential tread grooves (profile revolved)."""
    hw = w / 2; P = []
    side = [(rim_r - 0.005, -hw * 0.86), (rim_r + 0.02, -hw * 0.93), (rim_r + (R - rim_r) * 0.45, -hw * 1.0), (R - 0.035, -hw * 0.96), (R - 0.012, -hw * 0.86)]
    P += side
    tx = np.linspace(-hw * 0.8, hw * 0.8, grooves * 3 + 1)
    for i, x in enumerate(tx):
        g = (i % 3 == 0) and 0 < i < len(tx) - 1
        P.append((R - (0.008 if g else 0.0), float(x)))
    P += [(r, -x) for r, x in side[::-1]]
    P = [(rim_r - 0.005, -hw * 0.86)] + P[1:]
    return lathe(P, seg, name, 'dark')

def rim_face(rim_r, nsp, style, name, depth=0.035, seg=44):
    """Alloy wheel face: N spokes, windows between them. Returns objects in YZ plane centred at 0, face at +x."""
    hub = rim_r * 0.30; lip = rim_r * 0.93
    holes = []
    for k in range(nsp):
        a0 = 2 * math.pi * k / nsp
        if style == 'twin':
            ws = [(0.17, 0.5, 0.83)]   # (spoke gap start frac, slot, end)
        def win(a_mid, half0, half1, r0, r1):
            pts = []
            for i in range(9):
                t = i / 8; r = r0 + (r1 - r0) * t; hf = half0 + (half1 - half0) * t
                pts.append((r * math.cos(a_mid - hf), r * math.sin(a_mid - hf)))
            for i in range(8, -1, -1):
                t = i / 8; r = r0 + (r1 - r0) * t; hf = half0 + (half1 - half0) * t
                pts.append((r * math.cos(a_mid + hf), r * math.sin(a_mid + hf)))
            return pts
        am = a0 + math.pi / nsp; span = math.pi / nsp
        if style == 'twin':
            holes.append(win(am, span * 0.42, span * 0.62, hub * 1.35, lip * 0.97))
            holes.append(win(a0, 0.018 / (hub * 2.0), 0.045 / lip, hub * 2.0, lip * 0.9))   # slot inside each twin spoke
        elif style == 'multi':
            holes.append(win(am, span * 0.55, span * 0.75, hub * 1.4, lip * 0.97))
        elif style == 'steel':   # pressed steel / plain with small holes
            holes.append(win(am, span * 0.25, span * 0.25, lip * 0.55, lip * 0.75))
        else:   # 'five' wide spokes
            holes.append(win(am, span * 0.5, span * 0.68, hub * 1.4, lip * 0.97))
    outer = [(lip * math.cos(2 * math.pi * k / seg), lip * math.sin(2 * math.pi * k / seg)) for k in range(seg)]
    V2, F = tri2d(outer, 0.045, holes)
    # dish the face: centre pushed out, rim inward (concave spokes)
    ob = extrude2d(V2, F, -0.012, 0.0, name, 'rim')
    for v in ob.data.vertices:
        r = math.hypot(v.co.y, v.co.z); v.co.x += depth * max(0.0, 1 - r / lip) ** 1.3
    return ob

def wheel(R, w, rim_in, spokes, style, centre, side, name, caliper='grey', lo=False):
    """Complete wheel at centre (x_outer_face, y, z); side = +1 right / -1 left. Returns list of objects."""
    rim_r = rim_in * 0.0254 / 2 + 0.012; obs = []
    if lo:
        t = lathe([(rim_r * 0.9, -w / 2), (R - 0.03, -w / 2), (R, -w * 0.3), (R, w * 0.3), (R - 0.03, w / 2), (rim_r * 0.9, w / 2)], 14, name + 't', 'dark'); obs.append(t)
        f = ring_face(0.0, rim_r * 0.95, w / 2 - 0.02, 14, name + 'r', 'rim'); obs.append(f)
    else:
        obs.append(tyre(R, w, rim_r, name + 't', seg=32))
        lipo = lathe([(rim_r * 0.92, w / 2 - 0.03), (rim_r + 0.004, w / 2 - 0.022), (rim_r + 0.006, w / 2 - 0.012), (rim_r - 0.004, w / 2 - 0.005), (rim_r * 0.9, w / 2 - 0.025)], 40, name + 'lip', 'rim'); obs.append(lipo)
        face = rim_face(rim_r, spokes, style, name + 'face'); face.location.x = w / 2 - 0.03; obs.append(face)
        obs.append(lathe([(rim_r * 0.9, -w / 2 + 0.02), (rim_r * 0.9, w / 2 - 0.05)], 24, name + 'barrel', 'dark'))
        obs.append(lathe([(0.0, w / 2 - 0.06), (rim_r * 0.24, w / 2 - 0.06), (rim_r * 0.24, w / 2 - 0.04), (0.0, w / 2 - 0.04)], 20, name + 'hub', 'rim'))
        disc_r = rim_r * 0.78
        obs.append(lathe([(0.05, w / 2 - 0.12), (disc_r, w / 2 - 0.12), (disc_r, w / 2 - 0.095), (0.05, w / 2 - 0.095)], 40, name + 'disc', 'grey'))
        # caliper behind the spokes, rear-top quadrant
        cv, cf = [], []
        for k in range(9):
            a = math.radians(95 + 70 * k / 8)
            for rr in (disc_r * 0.72, disc_r * 1.06):
                for x in (w / 2 - 0.135, w / 2 - 0.08):
                    cv.append((x, rr * math.cos(a), rr * math.sin(a)))
        for k in range(8):
            b0, b1 = 4 * k, 4 * (k + 1)
            cf += [(b0 + 1, b1 + 1, b1 + 3, b0 + 3), (b0 + 2, b0 + 3, b1 + 3, b1 + 2), (b0, b0 + 2, b1 + 2, b1), (b0, b1, b1 + 1, b0 + 1)]
        cf += [(0, 1, 3, 2), (32, 34, 35, 33)]
        obs.append(obj_from(cv, cf, name + 'cal', caliper))
        nuts = [(w / 2 - 0.035, rim_r * 0.17 * math.cos(2 * math.pi * k / 5), rim_r * 0.17 * math.sin(2 * math.pi * k / 5)) for k in range(5)]
        for i, p in enumerate(nuts):
            n = lathe([(0.0, -0.006), (0.011, -0.006), (0.011, 0.008), (0.0, 0.012)], 6, name + 'nut%d' % i, 'rim'); n.location = p; obs.append(n)
    W = join(obs, name)
    if side < 0:
        for v in W.data.vertices: v.co.x = -v.co.x
        W.data.flip_normals()
    W.location = centre
    return W

# ---------------------------------------------------------------- ambient occlusion baked into vertex colours
def bake_ao(obs, rays=20, dist=0.9, ground=True, strength=0.85, skip=('glass', 'light', 'text', 'livery_noao')):
    bpy.context.view_layer.update()
    allv, allf = [], []
    for o in obs:
        s = len(allv); allv += [o.matrix_world @ v.co for v in o.data.vertices]; allf += [tuple(i + s for i in p.vertices) for p in o.data.polygons]
    T = BVHTree.FromPolygons(allv, allf)
    rng = np.random.default_rng(3); dirs = []
    while len(dirs) < rays:   # cosine-weighted hemisphere directions (local frame, z = normal)
        u, v = rng.random(2); r = math.sqrt(u); t = 2 * math.pi * v; dirs.append((r * math.cos(t), r * math.sin(t), math.sqrt(1 - u)))
    for o in obs:
        me = o.data
        if not me.polygons: continue
        if not me.color_attributes.get('ao'): me.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT')
        ca = me.color_attributes['ao']; me.calc_loop_triangles() if hasattr(me, 'calc_loop_triangles') else None
        vn = [v.normal for v in me.vertices]
        for i, v in enumerate(me.vertices):
            p = o.matrix_world @ v.co; n = (o.matrix_world.to_3x3() @ vn[i]).normalized()
            t1 = n.orthogonal().normalized(); t2 = n.cross(t1); occ = 0.0
            for dx, dy, dz in dirs:
                d = (t1 * dx + t2 * dy + n * dz).normalized(); q = p + n * 0.004
                h = T.ray_cast(q, d, dist)
                hit = h[0] is not None
                if not hit and ground and d.z < -1e-3:
                    tg = -q.z / d.z; hit = tg < dist
                if hit: occ += 1
            a = 1 - strength * occ / rays
            ca.data[i].color = (a, a, a, 1)

# ---------------------------------------------------------------- export to the simulator's CARS_J format
def to_sim(p): return (p[0], p[2], -p[1])
def export(obs, scale=3.0, cats_with_color=None, uv_cats=()):
    """Gather triangles of all objects by material (category). Returns {cat: entry} in CARS_J format."""
    by = {}; bpy.context.view_layer.update()
    for o in obs:
        me = o.data; M = o.matrix_world; N3 = M.to_3x3()
        me.calc_loop_triangles()
        try: me.calc_normals_split()
        except Exception: pass
        ca = me.color_attributes.get('ao'); uvl = me.uv_layers.active
        for t in me.loop_triangles:
            cat = me.materials[t.material_index].name if me.materials else 'dark'
            b = by.setdefault(cat, {'key': {}, 'P': [], 'N': [], 'C': [], 'U': [], 'I': []})
            poly = me.polygons[t.polygon_index]
            for li, vi in zip(t.loops, t.vertices):
                p = to_sim(M @ me.vertices[vi].co)
                n = (N3 @ (me.loops[li].normal if poly.use_smooth else poly.normal)).normalized(); n = to_sim(n)
                c = tuple(ca.data[vi].color[:3]) if ca else (1, 1, 1)
                vc = me.attributes.get('vcol')
                if vc is not None: c = tuple(vc.data[vi].color[:3]) if vc.domain == 'POINT' else tuple(vc.data[li].color[:3])
                uv = tuple(uvl.data[li].uv) if uvl else (0, 0)
                k = (round(p[0], 4), round(p[1], 4), round(p[2], 4), round(n[0], 2), round(n[1], 2), round(n[2], 2), round(c[0], 3), round(c[1], 3), round(c[2], 3), round(uv[0], 4), round(uv[1], 4))
                j = b['key'].get(k)
                if j is None:
                    j = len(b['P']); b['key'][k] = j; b['P'].append(p); b['N'].append(n); b['C'].append(c); b['U'].append(uv)
                b['I'].append(j)
    out = {}
    for cat, b in by.items():
        P = np.array(b['P']); n = len(P)
        e = {'n': n, 'p': base64.b64encode(np.round(P / scale * 32767).clip(-32767, 32767).astype('<i2').tobytes()).decode(),
             'nr': base64.b64encode(np.round(np.array(b['N']) * 127).clip(-127, 127).astype('i1').tobytes()).decode(),
             'i': base64.b64encode(np.array(b['I'], dtype='<u2' if n < 65536 else '<u4').tobytes()).decode()}
        if scale != 3.0: e['s'] = scale
        C = np.array(b['C'])
        if cats_with_color is None or cat in cats_with_color:
            if np.abs(C - 1).max() > 1e-3:   # sRGB bytes; the loader linearises with ^2.2
                e['c'] = base64.b64encode(np.round(np.clip(C, 0, 1) ** (1 / 2.2) * 255).astype('u1').tobytes()).decode()
        if cat in uv_cats:
            e['uv'] = base64.b64encode(np.round(np.clip(np.array(b['U']), 0, 1) * 65535).astype('<u2').tobytes()).decode()
        out[cat] = e
    return out
def tri_count(entry): return sum(len(base64.b64decode(e['i'])) // (2 if e['n'] < 65536 else 4) // 3 for k, e in entry.items() if k not in ('meta', 'lo'))

def set_vcol(ob, rgb):
    me = ob.data
    if not me.color_attributes.get('vcol'): me.color_attributes.new('vcol', 'FLOAT_COLOR', 'POINT')
    ca = me.color_attributes['vcol']
    for d in ca.data: d.color = (rgb[0], rgb[1], rgb[2], 1)
    return ob
