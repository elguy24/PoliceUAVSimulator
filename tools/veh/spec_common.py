"""Shared detail builders for the car specs (lamps, seams, handles, police light bar)."""
import math, numpy as np
from mathutils import Vector
import vehlib as V
from parts import strip, ellipse, rect, mirrorX

RED, RED2, WHITE, AMBER, BLUEW = (0.55, 0.03, 0.03), (0.95, 0.12, 0.08), (1.0, 0.97, 0.92), (1.0, 0.55, 0.05), (0.85, 0.93, 1.0)
SEAM = 0.006

def both(fn):
    out = []
    for f in (lambda p: p, mirrorX): out += fn(f)
    return out

def headlamp(f, hl, hl_in, drl, proj):
    out = [('front', f(hl), 'dark', 0.0022, 1), ('front', f(hl_in), 'rim', 0.0032, 1), ('front', f(drl), 'light', 0.0042, 1, WHITE)]
    for (cx, cz, r) in proj: out.append(('front', f(ellipse(cx, cz, r, r * 0.9)), 'light', 0.0042, 1, BLUEW))
    return out

def seams(pts_list, plane='side'):
    return [(plane, strip(p, SEAM), 'dark', 0.0015, 1) for p in pts_list]

def handle(y, z, w=0.17):
    return [('side', rect(y, z, w, 0.036), 'dark', 0.0016, 1), ('side', rect(y + 0.005, z, w - 0.02, 0.022), 'rim', 0.0035, 1)]

def lightbar(y, length=1.22, depth=0.30, h=0.075):
    """Roof light bar: dark base, blue (left) / red (right) lenses, white take-down lamps. Israel Police use blue+red."""
    def fn(bvh):
        hit = bvh.ray_cast(Vector((0, y, 4)), Vector((0, 0, -1)), 8)
        if hit[0] is None: return []
        z0 = hit[0].z
        g = V.Grid((-length / 2 - 0.05, y - depth / 2 - 0.08, z0 - 0.03), (length / 2 + 0.05, y + depth / 2 + 0.08, z0 + h + 0.08), 0.008)
        X, Y, Z = g.X, g.Y, g.Z
        base = V.rbox(X, Y, Z, (0, y, z0 + 0.025), (length / 2, depth / 2, 0.022), 0.015)
        feet = np.minimum(V.rbox(X, Y, Z, (0.45, y, z0), (0.05, 0.12, 0.03), 0.01), V.rbox(X, Y, Z, (-0.45, y, z0), (0.05, 0.12, 0.03), 0.01))
        o = g.mesh(np.minimum(base, feet).astype(np.float32), 'lb_base'); V.set_cat(o, 'dark'); V.decimate(o, 500)
        out = [o]
        for (x0, x1, col) in ((-length / 2 + 0.02, -0.07, (0.08, 0.3, 1.0)), (0.07, length / 2 - 0.02, (1.0, 0.06, 0.05)), (-0.065, 0.065, (0.95, 0.95, 0.9))):
            lens = V.rbox(X, Y, Z, ((x0 + x1) / 2, y, z0 + 0.047 + h / 2), ((x1 - x0) / 2, depth / 2 - 0.015, h / 2), 0.03)
            cat = 'bcnB' if x1 < 0 else 'bcnR' if x0 > 0 else 'light'   # flashing blue / red lenses get their own (animated) materials in the sim
            m = g.mesh(lens.astype(np.float32), 'lb_lens'); V.set_cat(m, cat); V.decimate(m, 400); V.set_vcol(m, col)
            for p in m.data.polygons: p.use_smooth = True
            out.append(m)
        return out
    return fn

def clad(axles, R, gap, width, y_front, y_rear, z_bot, z_top, seg=28):
    """Black plastic SUV cladding as side decals: lower sill band + wheel-arch eyebrows (clean edges, unlike per-face zones)."""
    ar = R + gap; out = []
    for (y, z) in axles:
        pts = [(y + (ar + width) * math.cos(t), z + (ar + width) * math.sin(t)) for t in np.linspace(0, math.pi, seg)]
        pts += [(y + ar * math.cos(t), z + ar * math.sin(t)) for t in np.linspace(math.pi, 0, seg)]
        out.append(('side', pts, 'dark', 0.0026, 1))
    (yf, _), (yr, _) = axles[0], axles[-1]
    out.append(('side', [(yf - ar - 0.01, z_bot), (yf - ar - 0.01, z_top), (yr + ar + 0.01, z_top), (yr + ar + 0.01, z_bot)], 'dark', 0.0026, 1))
    out.append(('side', [(y_front, z_bot), (y_front, z_top - 0.08), (yf + ar + 0.01, z_top - 0.08), (yf + ar + 0.01, z_bot)], 'dark', 0.0026, 1))
    out.append(('side', [(yr - ar - 0.01, z_bot), (yr - ar - 0.01, z_top - 0.05), (y_rear, z_top - 0.05), (y_rear, z_bot)], 'dark', 0.0026, 1))
    return out

def loop(pts, plane='side', sign=1, w=SEAM, cat='dark', off=0.0015):
    """Closed seam outline (fuel flap, tailgate) as one strip per edge - a single strip around a loop self-intersects."""
    return [(plane, strip([a, b], w), cat, off, sign) for a, b in zip(pts[:-1], pts[1:])]

def flares(axles, R, gap, width, x_side, thick=0.035, out=0.03, z_cut=None):
    """Real wheel-arch flares (geometry, not decals): an arc of rounded section hugging each arch on both sides."""
    def fn(bvh):
        res = []
        rc = R + gap + width / 2
        for (y, z) in axles:
            for sx in (1, -1):
                g = V.Grid((sx * x_side - 0.12, y - rc - width, z - 0.25), (sx * x_side + 0.12, y + rc + width, z + rc + width), 0.008)
                X, Y, Z = g.X, g.Y, g.Z
                r = np.sqrt((Y - y) ** 2 + (Z - z) ** 2)
                # flare skin: arc band whose outer face stands `out` proud of the body side
                d = np.maximum(np.abs(r - rc) - width / 2, np.abs(X - sx * (x_side + out - thick / 2)) - thick / 2)
                d = np.maximum(d, (z - 0.08) - Z) if z_cut is None else np.maximum(d, z_cut - Z)
                o = g.mesh(V.ndimage.gaussian_filter(d.astype(np.float32), 0.8), 'flare'); V.set_cat(o, 'dark'); V.decimate(o, 900)
                for p in o.data.polygons: p.use_smooth = True
                res.append(o)
        return res
    return fn

def angular_flares(axles, R, gap, x_side, thick=0.035, out=0.03, w=0.075):
    """Geometric (angular) wheel-arch cladding as real geometry (Hyundai NX4 style): polygonal outer edge, round inner edge."""
    def fn(bvh):
        res = []; ar = R + gap
        for (y, z) in axles:
            outer = [(y + ar + w, z - 0.06), (y + ar + w * 0.8, z + 0.20), (y + 0.30, z + ar + w), (y - 0.30, z + ar + w), (y - ar - w * 0.8, z + 0.20), (y - ar - w, z - 0.06)]
            for sx in (1, -1):
                g = V.Grid((sx * x_side - 0.10, y - ar - w - 0.06, z - 0.12), (sx * x_side + 0.10, y + ar + w + 0.06, z + ar + w + 0.06), 0.007)
                d2 = np.maximum(g.view(outer, 1, 2), ar - np.sqrt((g.Y - y) ** 2 + (g.Z - z) ** 2))
                d = np.maximum(d2, np.abs(g.X - sx * (x_side + out - thick / 2)) - thick / 2)
                d = np.maximum(d, (z - 0.06) - g.Z)
                o = g.mesh(d.astype(np.float32), 'aflare', blur=0.6); V.set_cat(o, 'dark'); V.decimate(o, 700)
                for p in o.data.polygons: p.use_smooth = True
                res.append(o)
        return res
    return fn

def side_step(y0, y1, x, z, w=0.16):
    def fn(bvh):
        res = []
        for sx in (1, -1):
            g = V.Grid((sx * x - w, y0 - 0.05, z - 0.08), (sx * x + w, y1 + 0.05, z + 0.08), 0.01)
            d = V.rbox(g.X, g.Y, g.Z, (sx * x, (y0 + y1) / 2, z), (w / 2, (y1 - y0) / 2, 0.025), 0.015)
            for yb in (y0 + 0.25, (y0 + y1) / 2, y1 - 0.25):   # brackets to the frame
                d = np.minimum(d, V.rbox(g.X, g.Y, g.Z, (sx * (x - w / 2), yb, z + 0.03), (0.03, 0.03, 0.05), 0.01))
            o = g.mesh(d.astype(np.float32), 'step'); V.set_cat(o, 'dark'); V.decimate(o, 700); res.append(o)
        return res
    return fn

# block letters (stroke polylines in a unit cell, x 0..0.6, y 0..1) for embossed badges such as TOYOTA on a tailgate
LETTERS = {'T': [[(0, 1), (0.6, 1)], [(0.3, 1), (0.3, 0)]], 'O': [[(0.3, 0), (0.6, 0.25), (0.6, 0.75), (0.3, 1), (0, 0.75), (0, 0.25), (0.3, 0)]],
           'Y': [[(0, 1), (0.3, 0.5), (0.6, 1)], [(0.3, 0.5), (0.3, 0)]], 'A': [[(0, 0), (0.3, 1), (0.6, 0)], [(0.12, 0.4), (0.48, 0.4)]]}
def word(text, cx, cz, h, plane='front', sign=-1, cat='grey', off=0.0035, w=None):
    w = w or h * 0.16; adv = h * 0.85; x0 = cx - adv * (len(text) - 1) / 2 - 0.3 * h; out = []
    for i, ch in enumerate(text):
        for pl in LETTERS[ch]:
            pts = [(x0 + i * adv + (px if sign > 0 else 0.6 - px) * h if False else x0 + i * adv + px * h, cz - h / 2 + py * h) for px, py in pl]
            for a, b in zip(pts[:-1], pts[1:]): out.append((plane, strip([a, b], w), cat, off, sign))
    return out
