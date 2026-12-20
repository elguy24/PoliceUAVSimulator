"""Shared car parts: interior, mirrors, wipers, antennas, roof bars, police light bar."""
import math, numpy as np
from mathutils import Vector
import vehlib as V

def strip(pts, w):
    """Thin polygon (width w) along a 2D polyline - for panel seams and trim lines."""
    P = np.array(pts, float); L, R = [], []
    for i in range(len(P)):
        a = P[max(0, i - 1)]; b = P[min(len(P) - 1, i + 1)]; t = b - a; t /= np.linalg.norm(t) + 1e-12; n = np.array([-t[1], t[0]]) * w / 2
        L.append(tuple(P[i] + n)); R.append(tuple(P[i] - n))
    return L + R[::-1]
def ellipse(cx, cy, rx, ry, n=20, rot=0.0):
    c, s = math.cos(rot), math.sin(rot)
    return [(cx + rx * math.cos(t) * c - ry * math.sin(t) * s, cy + rx * math.cos(t) * s + ry * math.sin(t) * c) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)]
def rect(cx, cy, w, h): return [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)]
def mirrorX(poly): return [(-x, y) for x, y in poly[::-1]]

def rot_box(g, c, half, r, tilt):
    """Rounded box rotated about X by tilt (radians, + leans the top backwards)."""
    cs, sn = math.cos(tilt), math.sin(tilt); Y = g.Y - c[1]; Z = g.Z - c[2]
    Yr = Y * cs - Z * sn; Zr = Y * sn + Z * cs
    return V.rbox(g.X, Yr + c[1], Zr + c[2], c, half, r)

def interior(S):
    """Cabin seen through the glass: floor, door cards, dashboard, seats with headrests, console, steering wheel."""
    I = S['cabin']; hw = S['W'] / 2; y_dash, y_f, y_r, belt, floor = I['dash'], I['front_seat'], I['rear_seat'], I['belt'], I['floor']
    g = V.Grid((-hw, I['y_min'], floor - 0.05), (hw, I['y_max'], I['top']), 0.018)
    X, Y, Z = g.X, g.Y, g.Z
    d = V.rbox(X, Y, Z, (0, (I['y_min'] + I['y_max']) / 2, floor), (hw - 0.08, (I['y_max'] - I['y_min']) / 2, 0.03), 0.01)   # floor pan
    for sx in (1, -1): d = np.minimum(d, V.rbox(X, Y, Z, (sx * (I['door_x']), (I['y_min'] + I['y_max']) / 2, (floor + belt) / 2), (0.025, (I['y_max'] - I['y_min']) / 2 - 0.05, (belt - floor) / 2), 0.012))
    dash = V.rbox(X, Y, Z, (0, y_dash, belt - 0.06), (hw - 0.09, 0.22, 0.13), 0.08)
    dash = np.minimum(dash, V.rbox(X, Y, Z, (0, y_dash - 0.28, floor + 0.25), (0.11, 0.35, 0.16), 0.04))   # centre console
    seats = np.full(X.shape, 9.0, np.float32)
    sh = I.get('seat_h', 0.0)
    for sx in (1, -1):
        cx = sx * I['seat_x']
        seats = V.smin(seats, V.rbox(X, Y, Z, (cx, y_f, floor + 0.20 + sh), (0.24, 0.25, 0.07), 0.05), 0.03)
        seats = V.smin(seats, rot_box(g, (cx, y_f - 0.28, floor + 0.52 + sh), (0.24, 0.07, 0.30), 0.06, 0.22), 0.06)
        seats = np.minimum(seats, rot_box(g, (cx, y_f - 0.36, floor + 0.90 + sh), (0.13, 0.06, 0.09), 0.04, 0.22))
    if y_r is not None:
        seats = np.minimum(seats, V.rbox(X, Y, Z, (0, y_r, floor + 0.20 + sh), (hw - 0.14, 0.24, 0.07), 0.06))
        seats = V.smin(seats, rot_box(g, (0, y_r - 0.27, floor + 0.50 + sh), (hw - 0.14, 0.07, 0.28), 0.06, 0.26), 0.05)
        for sx in (-0.45, 0.0, 0.45): seats = np.minimum(seats, rot_box(g, (sx, y_r - 0.36, floor + 0.86 + sh), (0.11, 0.05, 0.07), 0.03, 0.26))
    if I.get('shelf'): d = np.minimum(d, V.rbox(X, Y, Z, (0, I['shelf'][0], I['shelf'][1]), (hw - 0.12, I['shelf'][2], 0.012), 0.005))
    # steering wheel (driver on the left: x < 0), tilted rim
    cx, cy, cz = -I['seat_x'], y_dash - 0.30, belt + 0.02
    t = 0.45; cs, sn = math.cos(t), math.sin(t); Yr = (Y - cy) * cs - (Z - cz) * sn; Zr = (Y - cy) * sn + (Z - cz) * cs
    q = np.sqrt((X - cx) ** 2 + Zr ** 2) - 0.185; sw = np.sqrt(q ** 2 + Yr ** 2) - 0.017
    sw = np.minimum(sw, V.capsule(X, Y, Z, (cx, cy, cz), (cx, y_dash - 0.12, cz - 0.08), 0.03))
    out = []
    for sdf, cat, tris in ((d, 'dark', 1100), (dash, 'dark', 900), (seats, 'grey', 2600), (sw, 'dark', 350)):
        o = g.mesh(sdf.astype(np.float32), 'int', blur=0.7); V.set_cat(o, cat); V.decimate(o, tris); [setattr(p, 'use_smooth', False) for p in o.data.polygons]; out.append(o)
    return out

def mirrors(y, z, x_out, size=(0.20, 0.10, 0.13), cat='paint', glass='glass'):
    """Door mirrors: rounded housing on a stalk; the rear-facing face is the mirror glass."""
    def fn(bvh):
        sx_, sy_, sz_ = size
        g = V.Grid((x_out - sx_ - 0.14, y - 0.12, z - 0.12), (x_out + 0.04, y + 0.12, z + 0.12), 0.006)
        X, Y, Z = g.X, g.Y, g.Z
        h = V.ellipsoid(X, Y, Z, (x_out - sx_ / 2, y, z), (sx_ / 2, sy_ / 2, sz_ / 2))
        h = V.smax(h, (Y - (y + 0.005)) * -1 - sy_ * 0.45, 0.01)   # flat back for the glass
        stalk = V.rbox(X, Y, Z, (x_out - sx_ - 0.05, y + 0.02, z - 0.03), (0.06, 0.025, 0.03), 0.015)
        s = V.smin(h, stalk, 0.02)
        o = g.mesh(s.astype(np.float32), 'mirror'); V.set_cat(o, cat); gi = V.add_cat_slot(o, glass); di = V.add_cat_slot(o, 'dark')
        for p in o.data.polygons:
            if p.normal.y < -0.75 and p.center.y < y - sy_ * 0.40: p.material_index = gi
            elif p.center.x < x_out - sx_ - 0.02: p.material_index = di
            p.use_smooth = True
        V.decimate(o, 700)
        m = o.data.copy(); o2 = V.bpy.data.objects.new('mirrorL', m); V.bpy.context.collection.objects.link(o2)
        for v in m.vertices: v.co.x = -v.co.x
        m.flip_normals()
        return [o, o2]
    return fn

def wipers(y_base, xs, length, ang=0.12):
    """Wiper arms + blades resting on the windscreen base (found by ray-casting down)."""
    def fn(bvh):
        out = []
        for x0 in xs:
            pts = []
            for k in range(9):
                t = k / 8; x = x0 + length * t * math.cos(ang); y = y_base + 0.02 + length * t * math.sin(ang)
                h = bvh.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1)), 6)
                if h[0] is not None: pts.append(h[0] + h[1] * 0.012)
            if len(pts) < 2: continue
            g = V.Grid((min(p.x for p in pts) - 0.03, min(p.y for p in pts) - 0.03, min(p.z for p in pts) - 0.03), (max(p.x for p in pts) + 0.03, max(p.y for p in pts) + 0.03, max(p.z for p in pts) + 0.03), 0.006)
            s = np.full(g.X.shape, 9.0, np.float32)
            for a, b in zip(pts[:-1], pts[1:]): s = np.minimum(s, V.capsule(g.X, g.Y, g.Z, a, b, 0.009))
            o = g.mesh(s, 'wiper'); V.set_cat(o, 'dark'); V.decimate(o, 300); out.append(o)
        return out
    return fn

def shark_fin(y, x=0.0):
    def fn(bvh):
        h = bvh.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1)), 6)
        if h[0] is None: return []
        z0 = h[0].z
        g = V.Grid((x - 0.05, y - 0.13, z0 - 0.02), (x + 0.05, y + 0.13, z0 + 0.08), 0.005)
        e = V.ellipsoid(g.X, g.Y, g.Z, (x, y - 0.02, z0 - 0.005), (0.035, 0.11, 0.065))
        e = V.smax(e, V.ellipsoid(g.X, g.Y, g.Z, (x, y - 0.09, z0 - 0.02), (0.05, 0.16, 0.09)), 0.01)
        e = V.smax(e, -(g.Z - z0 + 0.004), 0.002)
        o = g.mesh(e.astype(np.float32), 'fin'); V.set_cat(o, 'paint'); V.decimate(o, 260); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
        return [o]
    return fn

def roof_rails(y0, y1, x, h=0.05):
    def fn(bvh):
        out = []
        for sx in (1, -1):
            pts = []
            for k in range(13):
                y = y0 + (y1 - y0) * k / 12; hh = bvh.ray_cast(Vector((sx * x, y, 3)), Vector((0, 0, -1)), 6)
                if hh[0] is not None: pts.append(hh[0])
            if len(pts) < 2: continue
            g = V.Grid((sx * x - 0.04, min(p.y for p in pts) - 0.05, min(p.z for p in pts) - 0.02), (sx * x + 0.04, max(p.y for p in pts) + 0.05, max(p.z for p in pts) + h + 0.04), 0.008)
            s = np.full(g.X.shape, 9.0, np.float32)
            for a, b in zip(pts[:-1], pts[1:]): s = np.minimum(s, V.capsule(g.X, g.Y, g.Z, a + Vector((0, 0, h)), b + Vector((0, 0, h)), 0.016))
            for p in (pts[0], pts[-1]): s = np.minimum(s, V.capsule(g.X, g.Y, g.Z, p, p + Vector((0, 0, h)), 0.02))
            o = g.mesh(s, 'rail'); V.set_cat(o, 'rim'); V.decimate(o, 500); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; out.append(o)
        return out
    return fn
