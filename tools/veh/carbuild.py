"""Generic car builder: body from three-view SDF intersection + projected details + interior + wheels + LOD."""
import math, numpy as np, bpy, bmesh
from mathutils import Vector
import vehlib as V

def arch_sdf(g, y, z, r, xin):
    d = V.cyl_x(g.X, g.Y, g.Z, y, z, r, xin, 2.0)
    return np.minimum(d, V.cyl_x(g.X, g.Y, g.Z, y, z, r, -2.0, -xin))

def mirror_x(poly): return [(-p[0], p[1]) for p in poly[::-1]]
def sym(half):   # half outline from centreline (x>=0) -> full symmetric polygon
    return list(half) + mirror_x(half)[1:-1] if abs(half[0][0]) < 1e-9 and abs(half[-1][0]) < 1e-9 else list(half) + mirror_x(half)

def offset_poly(poly, d):
    """Grow (+d) / shrink (-d) a simple polygon by moving vertices along averaged edge normals."""
    P = np.array(poly, float); n = len(P); out = []
    area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); s = 1 if area > 0 else -1
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        e1 = b - a; e2 = c - b
        n1 = np.array([e1[1], -e1[0]]) * s; n2 = np.array([e2[1], -e2[0]]) * s
        n1 /= np.linalg.norm(n1) + 1e-12; n2 /= np.linalg.norm(n2) + 1e-12
        m = n1 + n2; m /= np.linalg.norm(m) + 1e-12; k = 1 / max(0.35, m.dot(n1))
        out.append(tuple(b + m * d * k))
    return out

def rounded(poly, r, seg=4):
    """Round the corners of a polygon (keeps it simple: cut each corner with a quadratic arc)."""
    P = [np.array(p, float) for p in poly]; out = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); rr = min(r, la * 0.45, lc * 0.45)
        p0 = b + (a - b) / la * rr; p1 = b + (c - b) / lc * rr
        for k in range(seg + 1):
            t = k / seg; out.append(tuple((1 - t) ** 2 * p0 + 2 * (1 - t) * t * b + t * t * p1))
    return out

def ring(poly, grow, shrink):
    return offset_poly(poly, grow), [offset_poly(poly, -shrink)]

def build(S, lo_only=False):
    """S: spec dict. Returns (hi_objects, lo_objects, meta)."""
    V.clear_scene()
    L, W = S['L'], S['W']; hw = W / 2; R = S['R']
    st = S.get('step', 0.014)
    g = V.Grid((-hw - 0.05, -L / 2 - 0.06, -0.02), (hw + 0.05, L / 2 + 0.06, S['H'] + 0.06), st)
    # ---- lower body: side x plan x front, rounded intersection
    cr = S.get('crown', 0.035)
    side_w = lambda X, Y, Z: (Y, Z + cr * (X / hw) ** 2)
    B = V.smax(g.view(S['side'], 1, 2, warp=side_w), g.view(sym(S['plan']), 0, 1), S.get('r_plan', 0.08))
    B = V.smax(B, g.view(sym(S['front']), 0, 2), S.get('r_front', 0.06))
    if S.get('bed'):   # pickup load bed
        y0, y1, zf = S['bed']; B = V.smax(B, -V.rbox(g.X, g.Y, g.Z, (0, (y0 + y1) / 2, zf + 0.6), (hw - 0.07, (y1 - y0) / 2, 0.6), 0.02), 0.015)
    # ---- greenhouse
    G = V.smax(g.view(S['g_side'], 1, 2, warp=lambda X, Y, Z: (Y, Z + S.get('roof_crown', 0.05) * (X / hw) ** 2)), g.view(sym(S['g_plan']), 0, 1), S.get('r_gplan', 0.05))
    G = V.smax(G, g.view(sym(S['g_front']), 0, 2), S.get('r_gfront', 0.05))
    body = V.smin(B, G, S.get('r_belt', 0.025))
    for extra in S.get('add', []): body = V.smin(body, extra(g), 0.02)
    # ---- wheel arches (cut the outer part, leaving deep wheel wells)
    ar = R + S.get('arch_gap', 0.045)
    for (y, z) in S['axles']: body = V.smax(body, -arch_sdf(g, y, z, ar, S.get('well_in', 0.5)), 0.012)
    body = body.astype(np.float32)
    bodyO = g.mesh(body, 'body', blur=S.get('blur', 1.0)); V.set_cat(bodyO, 'paint')
    del B, G
    # ---- material zones on the body by rule
    me = bodyO.data; di = V.add_cat_slot(bodyO, 'dark')
    clad = S.get('clad_z')   # SUV black lower cladding height (above ground) or None
    for p in me.polygons:
        c = p.center; n = p.normal
        well = any(math.hypot(c.y - y, c.z - z) < ar + 0.02 and abs(c.x) < hw - 0.015 for (y, z) in S['axles'])
        under = n.z < -0.55 and c.z < S.get('under_z', 0.45)
        archlip = clad and any(math.hypot(c.y - y, c.z - z) < ar + 0.075 for (y, z) in S['axles']) and abs(c.x) > hw - 0.12
        low = clad and c.z < clad and abs(n.z) < 0.9
        if well or under or archlip or low: p.material_index = di
    for p in me.polygons: p.use_smooth = True
    bvh = V.bvh_of(bodyO)
    hi = []
    # ---- glass (project before cutting the openings), frames, opening cut
    glass_specs = S['glass']   # list of (plane, outline, sign)
    for (plane, poly, sign) in glass_specs:
        mir = plane != 'side'
        if plane == 'side':
            for sg in (1, -1): hi += V.decal(bvh, poly, 'side', 'glass', off=0.004, h=0.06, sign=sg, name='glass')
        else:
            hi += V.decal(bvh, poly, plane, 'glass', off=0.004, h=0.06, sign=sign, name='glass')
        outer, holes = ring(poly, S.get('frame', 0.022) if plane == 'side' else S.get('frame_top', 0.012), 0.012)
        if plane == 'side':
            for sg in (1, -1): hi += V.decal(bvh, outer, 'side', 'dark', off=0.0025, h=0.035, sign=sg, holes=holes, name='frame')
        else:
            hi += V.decal(bvh, outer, plane, 'dark', off=0.0025, h=0.035, sign=sign, holes=holes, name='frame')
    for (plane, poly, sign) in glass_specs:
        V.cut_under(bodyO, offset_poly(poly, -0.004), plane, sign=sign, both=(plane == 'side'))
    # ---- painted details: lamps, grilles, seams, trims (each: plane, outline, cat, offset, sign, colour)
    decs = []
    for d in S['decals']:
        plane, poly, cat, off, sign = d[:5]; col = d[5] if len(d) > 5 else None; holes = d[6] if len(d) > 6 else ()
        sides = (1, -1) if plane == 'side' else (1,) if plane == 'sideR' else (-1,) if plane == 'sideL' else (sign,)
        if plane in ('sideR', 'sideL'): plane = 'side'
        for sg in sides:
            P_ = np.array(poly); ext = (P_.max(0) - P_.min(0)).min()
            obs = V.decal(bvh, poly, plane, cat, off=off, h=0.06 if ext > 0.15 else S.get('dh', 0.03), sign=sg, holes=holes, name='dec')
            for o in obs: o['off'] = off; decs.append(o)
            if col is not None:
                for o in obs: V.set_vcol(o, col)
            hi += obs
    # ---- mesh-built details (mirrors, wipers, antenna, light bars...)
    for fn in S.get('parts', []): hi += fn(bvh)
    # ---- painted lettering / emblems with UVs into a text atlas ('text' category): (cx, cy, w, h, plane, sign, flip_u, flip_v, uv_rect)
    if S.get('texts'):
        import airlib as A
        for (cx, cy, w, h, plane, sg, fu, fv, uvr) in S['texts']:
            for o in A.text_decal(bvh, cx, cy, w, h, plane, sg, off=0.004, flip_u=fu, flip_v=fv, uvr=uvr): o['off'] = 0.004; decs.append(o); hi.append(o)
    # ---- interior
    if S.get('interior'): hi += S['interior'](S)
    # ---- wheels
    wheels = []
    for (y, z) in S['axles']:
        for sd in (1, -1):
            wheels.append(V.wheel(R, S['tyre_w'], S['rim_in'], S['spokes'], S['rim_style'], (sd * S['wheel_x'], y, z), sd, 'wheel', caliper=S.get('caliper', 'grey')))
    # ---- decimate the body to budget (after cutting)
    V.decimate(bodyO, S.get('body_tris', 16000))
    for p in bodyO.data.polygons: p.use_smooth = True
    # re-seat the painted details on the decimated surface so none sink below it
    b2 = V.bvh_of(bodyO)
    for o in decs:
        for v in o.data.vertices:
            q = b2.find_nearest(v.co)
            if q[0] is not None and q[3] < 0.03:
                n = q[1] if (v.co - q[0]).dot(q[1]) >= 0 else q[1]
                v.co = q[0] + n * o['off']
    hi = [bodyO] + hi + wheels
    return hi, bvh

def build_lo(S, bvh):
    """Low-detail stand-in: uncut body decimated hard, coarse glass/lamps, simple wheels."""
    L, W = S['L'], S['W']; hw = W / 2; R = S['R']
    g = V.Grid((-hw - 0.05, -L / 2 - 0.06, -0.02), (hw + 0.05, L / 2 + 0.06, S['H'] + 0.06), 0.035)
    B = V.smax(g.view(S['side'], 1, 2), g.view(sym(S['plan']), 0, 1), S.get('r_plan', 0.08)); B = V.smax(B, g.view(sym(S['front']), 0, 2), S.get('r_front', 0.06))
    if S.get('bed'):
        y0, y1, zf = S['bed']; B = V.smax(B, -V.rbox(g.X, g.Y, g.Z, (0, (y0 + y1) / 2, zf + 0.6), (hw - 0.07, (y1 - y0) / 2, 0.6), 0.02), 0.015)
    G = V.smax(g.view(S['g_side'], 1, 2), g.view(sym(S['g_plan']), 0, 1), S.get('r_gplan', 0.05)); G = V.smax(G, g.view(sym(S['g_front']), 0, 2), S.get('r_gfront', 0.05))
    body = V.smin(B, G, 0.03)
    for (y, z) in S['axles']: body = V.smax(body, -arch_sdf(g, y, z, R + 0.045, 0.55), 0.02)
    lo = g.mesh(body.astype(np.float32), 'lo_body'); V.set_cat(lo, 'paint')
    di = V.add_cat_slot(lo, 'dark')
    for p in lo.data.polygons:
        c, n = p.center, p.normal
        if (n.z < -0.55 and c.z < 0.45) or any(math.hypot(c.y - y, c.z - z) < R + 0.07 and abs(c.x) < hw - 0.02 for (y, z) in S['axles']) or (S.get('clad_z') and c.z < S['clad_z']): p.material_index = di
    V.decimate(lo, S.get('lo_tris', 1400)); [setattr(p, 'use_smooth', True) for p in lo.data.polygons]
    out = [lo]
    for (plane, poly, sign) in S['glass']:
        for sg in ((1, -1) if plane == 'side' else (sign,)): out += V.decal(bvh, poly, plane, 'glass', off=0.012, h=0.25, sign=sg, name='lglass')
    for d in S['decals']:
        if d[2] == 'light' and d[3] >= 0.0035:
            plane, poly, cat, off, sign = d[:5]
            sides = (1, -1) if plane == 'side' else (1,) if plane == 'sideR' else (-1,) if plane == 'sideL' else (sign,)
            if plane in ('sideR', 'sideL'): plane = 'side'
            for sg in sides:
                for o in V.decal(bvh, poly, plane, cat, off=0.012, h=0.2, sign=sg, name='llight'):
                    if len(d) > 5 and d[5] is not None: V.set_vcol(o, d[5])
                    out.append(o)
    for (y, z) in S['axles']:
        for sd in (1, -1): out.append(V.wheel(R, S['tyre_w'], S['rim_in'], S['spokes'], S['rim_style'], (sd * S['wheel_x'], y, z), sd, 'lw', lo=True))
    return out

def plate_pos(bvh, zf, zr):
    hf = bvh.ray_cast(Vector((0, 4, zf)), Vector((0, -1, 0)), 8); hr = bvh.ray_cast(Vector((0, -4, zr)), Vector((0, 1, 0)), 8)
    return [round(zf, 3), round(-(hf[0].y + 0.004), 3)], [round(zr, 3), round(-(hr[0].y - 0.004), 3)]
