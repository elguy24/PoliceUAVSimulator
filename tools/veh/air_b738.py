"""Boeing 737-800 in El Al livery (El Al narrow-body fleet: 737-800 4X-EKA.., 737-900ER) - CARS_J key 'b738'; replaces the procedural airliner.
Sources: Boeing 737 Airplane Characteristics for Airport Planning (D6-58325-6): length 39.47 m, span 35.79 m (blended winglets),
tail height 12.55 m, fuselage width 3.76 m / height 4.01 m, wheelbase 15.60 m, main-gear track 5.72 m, CFM56-7B nacelles,
cabin window pitch 20 in (0.508 m). Livery: white fuselage, blue 'EL AL' titles, blue tail with white stripes (estimate - photos needed)."""
import math, numpy as np
import vehlib as V, airlib as A
from parts import strip, ellipse, rect
from carbuild import ring

RED, GREEN, WHITE = (1.0, 0.08, 0.06), (0.1, 1.0, 0.3), (1.0, 1.0, 0.95)
# nose after the 737NG side/top drawings: ~6 m taper, radome tip at ~38 % of fuselage height (z 2.6), lower line rising in a long
# curve, upper line dropping steeply from the cockpit roof; cockpit section a narrower oval than the 3.76 m cabin circle.
_ZT = [(0, 2.74), (0.3, 3.08), (0.59, 3.33), (1.0, 3.58), (1.49, 3.84), (1.75, 4.07), (2.03, 4.30), (2.4, 4.50), (2.82, 4.65), (3.3, 4.79),
       (3.81, 4.90), (4.8, 5.03), (5.5, 5.08), (5.94, 5.11)]
_ZB = [(0, 2.62), (0.25, 2.28), (0.54, 2.04), (1.0, 1.74), (1.53, 1.50), (2.2, 1.32), (3.02, 1.20), (4.5, 1.11), (5.94, 1.10)]
_HW = [(0, 0.04), (0.16, 0.50), (0.5, 0.88), (1.0, 1.20), (1.7, 1.48), (2.5, 1.67), (3.5, 1.80), (4.7, 1.87), (5.94, 1.88)]
def _nose():
    aft = sorted(set([a for a, _ in _ZT] + [a for a, _ in _ZB] + [a for a, _ in _HW]))
    f = lambda T, a: float(np.interp(a, [t[0] for t in T], [t[1] for t in T]))
    return [(19.74 - a, f(_HW, a), f(_ZB, a), f(_ZT, a), 2.0 + 0.1 * min(1, a / 5.94)) for a in aft]
# nose measured from a side photo of a 737-800 (vertical scale from the 4.01 m fuselage height; see ref/SOURCES.md):
# radome tip at z 2.68 (~40 % of the height), long rising lower line, windshield raked ~53 deg, cockpit roof falling to the tip.
FUS = _nose() + [(13.0, 1.88, 1.10, 5.11, 2.1), (-9.0, 1.88, 1.10, 5.11, 2.1), (-12.0, 1.74, 1.62, 5.10, 2.1), (-15.0, 1.35, 2.62, 5.02, 2.05), (-17.5, 0.85, 3.60, 4.88, 2.0),
       (-19.0, 0.45, 4.20, 4.76, 2.0), (-19.72, 0.14, 4.46, 4.62, 2.0)]

def surf(aft, z=None, x=None):
    """Point on the nose skin at station aft-of-tip, given its height z (right side) or its half-width x (upper surface)."""
    y = 19.74 - aft; hw, zb, zt, e = A._interp(FUS, y); zc = (zb + zt) / 2; hh = (zt - zb) / 2
    if z is not None:
        s_ = min(1.0, max(-1.0, (z - zc) / hh)); s_ = math.copysign(abs(s_) ** (e / 2), s_); a = math.asin(s_)
    else:
        c_ = min(1.0, (x / hw) ** (e / 2)); a = math.acos(c_)
    c, sn = math.cos(a), math.sin(a)
    return (hw * abs(c) ** (2 / e), y, zc + hh * math.copysign(abs(sn) ** (2 / e), sn))

# flight-deck windows of the 737NG, 3 per side (W1 windshield, W2 sliding window, W3 aft side window), no eyebrow windows.
# Corner points traced from the side photo: (aft of tip, z) on the side, or (aft, x) next to the centre post.
W1 = [('x', 1.50, 0.04), ('z', 1.58, 3.68), ('z', 2.33, 3.58), ('z', 2.50, 3.95), ('x', 1.88, 0.04)]
W2 = [('z', 2.56, 3.95), ('z', 3.00, 3.96), ('z', 2.94, 3.45), ('z', 2.40, 3.57)]
W3 = [('z', 3.07, 3.97), ('z', 3.50, 3.97), ('z', 3.61, 3.84), ('z', 3.61, 3.57), ('z', 3.00, 3.44)]
CK_C = (0.0, 17.15, 3.05)   # projection centre inside the flight deck
def pane(defn, sx=1):
    out = []
    for k, aft, v in defn:
        p = surf(aft, z=v) if k == 'z' else surf(aft, x=v)
        out.append((sx * p[0], p[1], p[2]))
    return out if sx > 0 else out[::-1]

NAC = [(6.95, 0.78, 0.82, 2.30, 2.0), (6.6, 0.98, 0.58, 2.50, 2.0), (5.2, 1.02, 0.55, 2.55, 2.1), (3.6, 0.92, 0.70, 2.42, 2.0), (2.4, 0.62, 1.00, 2.12, 2.0), (2.0, 0.50, 1.10, 2.02, 2.0)]

def build():
    V.clear_scene(); hi = []
    fus = A.loft(FUS, 'fus', 'white', nseg=56, nsec=120); bvh = V.bvh_of(fus)
    # cabin windows (20-in pitch), cockpit glazing, doors
    for s in (1, -1):
        for k in range(50):
            y = 13.75 - k * 0.508
            if -0.4 < y < 0.75 or -1.45 < y < -0.55: continue   # over-wing exits
            hi += V.decal(bvh, ellipse(y, 3.62, 0.13, 0.18, 10), 'side', 'glass', off=0.004, h=0.2, sign=s, name='win')
        # cheat line of the current livery: blue over silver along the lower fuselage, rising to the tail
        for z0, z1, cat in ((1.95, 2.02, 'blue'), (1.86, 1.93, 'grey')):
            hi += V.decal(bvh, [(16.5, z0), (-9.0, z0), (-15.5, z0 + 1.35), (-15.5, z1 + 1.35), (-9.0, z1), (16.5, z1)], 'side', cat, off=0.003, h=0.12, sign=s)
        for (y0, w, h) in ((14.45, 0.86, 1.83), (-14.6, 0.76, 1.83), (0.15, 0.51, 0.97), (-1.0, 0.51, 0.97)):
            z0 = 2.62 if h > 1 else 3.15
            for a, b in (((y0 - w / 2, z0), (y0 + w / 2, z0)), ((y0 - w / 2, z0 + h), (y0 + w / 2, z0 + h)), ((y0 - w / 2, z0), (y0 - w / 2, z0 + h)), ((y0 + w / 2, z0), (y0 + w / 2, z0 + h))):
                hi += V.decal(bvh, strip([a, b], 0.02), 'side', 'dark', off=0.003, h=0.1, sign=s)
        hi += A.text_decal(bvh, 9.0, 4.35, 6.4, 0.95, 'side', s, flip_u=(s < 0), off=0.005, uvr=(0, 0.5, 1, 1))   # atlas row 0: titles
        hi += A.text_decal(bvh, -12.8, 4.30, 1.8, 0.45, 'side', s, flip_u=(s < 0), off=0.005, uvr=(0, 0, 0.5, 0.5))  # atlas row 1 left: registration, rear fuselage
    # flight-deck glazing: 6 flush panes following the nose curvature, dark tinted glass, thin dark seal outline;
    # the posts and surround are the white skin itself
    for sx in (1, -1):
        for d_ in (W1, W2, W3):
            P = pane(d_, sx); rr = 0.03 if d_ is W1 else 0.045
            hi += A.radial_decal(bvh, P, CK_C, 'glass', 'ckpt', off=0.005, h=0.09, round_r=rr)
            hi += A.radial_ring(bvh, P, CK_C, 'dark', 0.022, 'ckf', off=0.0045, h=0.10, round_r=rr)
    hi += V.decal(bvh, ellipse(0, 2.62, 1.00, 0.92, 64), 'front', 'grey', off=0.003, h=0.008, sign=1, holes=[ellipse(0, 2.62, 0.982, 0.902, 64)])   # radome joint (radome painted white like the nose)   # radome
    # nose-gear doors, pitot probes
    for a, b in (((-0.32, 17.6), (0.32, 17.6)), ((-0.32, 15.0), (0.32, 15.0)), ((0, 15.0), (0, 17.6)), ((-0.32, 15.0), (-0.32, 17.6)), ((0.32, 15.0), (0.32, 17.6))):
        hi += V.decal(bvh, strip([a, b], 0.025), 'top', 'dark', off=0.003, h=0.06, sign=-1)
    for sx in (1, -1):
        p0 = surf(1.95, z=3.20); hi.append(A.tube([(sx * (p0[0] - 0.02), p0[1], 3.20), (sx * (p0[0] + 0.16), p0[1] + 0.12, 3.20)], 0.02, 'pitot', 'steel', 6))
    hi.append(A.tube([(0, -19.55, 4.54), (0, -19.80, 4.54)], 0.13, 'apu', 'dark', 14))   # APU exhaust in the tail cone
    # wing-body fairing
    hi.append(A.sdf_obj((-2.3, -6.5, 0.7), (2.3, 7.5, 2.6), 0.06, lambda g: V.ellipsoid(g.X, g.Y, g.Z, (0, 0.5, 1.75), (2.05, 6.8, 0.95)), 'wbf', 'white', 3000))
    # wings with blended winglets, tailplane, fin
    wing = [(1.6, 3.6, 2.02, 7.7, 0.03), (6.0, 1.35, 2.48, 4.85, 0.0), (16.9, -5.1, 3.55, 1.40, -0.03), (17.2, -5.3, 3.62, 1.25, -0.03)]
    wr = A.surface(wing, 'wingR', 'grey', t=0.12, camber=0.03); hi += [wr, A.mirror_obj(wr, 'wingL')]
    wlg = A.surface([(3.62, -5.30, 0, 1.25), (4.6, -5.95, 0, 0.95), (6.0, -6.85, 0, 0.55)], 'winglet', 'blue', t=0.09, vertical=True)
    for v in wlg.data.vertices: v.co.x += 17.2 + (v.co.z - 3.62) * 0.18
    hi += [wlg, A.mirror_obj(wlg, 'wingletL')]
    hi += A.text_decal(V.bvh_of(hi[-3]) if False else V.bvh_of(wr), 10.5, -3.0, 4.8, 1.2, 'top', -1, flip_u=True, off=0.006, uvr=(0, 0, 0.5, 0.5))   # registration under the right wing
    ht = [(0.4, -14.6, 4.62, 4.05), (7.15, -18.55, 5.45, 1.30)]
    hr = A.surface(ht, 'htR', 'grey', t=0.10, camber=0.0); hi += [hr, A.mirror_obj(hr, 'htL')]
    fin = A.surface([(4.6, -11.9, 0, 6.6), (5.4, -13.0, 0, 5.9), (12.55, -18.25, 0, 2.30)], 'fin', 'blue', t=0.10, vertical=True); hi.append(fin)
    fb = V.bvh_of(fin)
    for s in (1, -1):   # white stripes across the tail (estimate of the El Al tail design)
        for z0 in (7.4, 9.6):
            hi += V.decal(fb, [(-13.6, z0), (-15.2, z0), (-17.0, z0 + 0.55), (-15.4, z0 + 0.55)][::-1], 'side', 'white', off=0.004, h=0.12, sign=s)
    for s_ in (1, -1):   # Israeli flag on the fin (atlas row 1, right half)
        hi += A.text_decal(fb, -18.45, 10.95, 2.5, 0.62, 'side', s_, flip_u=(s_ < 0), off=0.004, uvr=(0.5, 0, 1, 0.5))
    hi.append(A.sdf_obj((-0.5, -13.5, 4.5), (0.5, -8.0, 6.3), 0.04, lambda g: V.smax(V.ellipsoid(g.X, g.Y, g.Z, (0, -12.0, 4.95), (0.22, 3.0, 0.65)), -(g.Z - 4.95), 0.02), 'dorsal', 'blue', 700))
    # engines: CFM56-7B nacelles with the flat 'hamster-pouch' lower lip, pylons, fan faces, exhaust cones
    for sx in (1, -1):
        n = A.loft(NAC, 'nac', 'white', nseg=40, nsec=40, xoff=sx * 4.9, cap=False); hi.append(n)
        hi += [V.lathe([(0.0, 0.0), (0.82, 0.0)], 28, 'fan', 'dark')]; hi[-1].rotation_euler = (0, 0, math.pi / 2); hi[-1].location = (sx * 4.9, 6.75, 1.55)
        hi += [V.lathe([(0.84, 0.25), (0.98, 0.0), (0.84, -0.12)], 36, 'lip', 'steel')]; hi[-1].rotation_euler = (0, 0, math.pi / 2); hi[-1].location = (sx * 4.9, 6.85, 1.55)
        hi += [V.lathe([(0.0, -0.95), (0.25, -0.6), (0.42, 0.0), (0.0, 0.0)], 20, 'cone', 'steel')]; hi[-1].rotation_euler = (0, 0, math.pi / 2); hi[-1].location = (sx * 4.9, 2.05, 1.56)
        hi.append(A.sdf_obj((sx * 4.9 - 0.4, 1.0, 2.0), (sx * 4.9 + 0.4, 6.0, 3.2), 0.04, lambda g, sx=sx: V.rbox(g.X, g.Y, g.Z, (sx * 4.9, 3.4, 2.55), (0.18, 2.1, 0.45), 0.12), 'pylon', 'white', 500))
    # landing gear (static, extended)
    for sx in (1, -1):
        hi.append(A.tube([(sx * 2.86, -1.0, 2.1), (sx * 2.86, -1.0, 0.57)], 0.12, 'mleg', 'steel', 12))
        for dx in (-0.43, 0.43):
            t = V.lathe([(0.25, -0.19), (0.52, -0.19), (0.57, -0.12), (0.57, 0.12), (0.52, 0.19), (0.25, 0.19)], 28, 'mt', 'dark'); t.location = (sx * 2.86 + dx, -1.0, 0.57); hi.append(t)
            h = V.lathe([(0.0, 0.17), (0.26, 0.17), (0.26, -0.17), (0.0, -0.17)], 18, 'mh', 'steel'); h.location = (sx * 2.86 + dx, -1.0, 0.57); hi.append(h)
    hi.append(A.tube([(0, 15.6, 1.6), (0, 15.6, 0.35)], 0.08, 'nleg', 'steel', 10))
    for dx in (-0.22, 0.22):
        t = V.lathe([(0.15, -0.11), (0.31, -0.11), (0.345, -0.06), (0.345, 0.06), (0.31, 0.11), (0.15, 0.11)], 22, 'nt', 'dark'); t.location = (dx, 15.6, 0.345); hi.append(t)
    def lamp(c, r, col):
        o = A.sdf_obj(tuple(np.array(c) - r - 0.03), tuple(np.array(c) + r + 0.03), r / 4, lambda g: V.ellipsoid(g.X, g.Y, g.Z, c, (r, r * 1.4, r)), 'lamp', 'light', 80, blur=0)
        V.set_vcol(o, col); return o
    hi += [lamp((-17.25, -5.0, 3.66), 0.07, RED), lamp((17.25, -5.0, 3.66), 0.07, GREEN), lamp((-17.25, -5.9, 3.66), 0.06, WHITE), lamp((17.25, -5.9, 3.66), 0.06, WHITE),
           lamp((0, -19.75, 4.54), 0.06, WHITE), lamp((0, 4.0, 5.16), 0.10, RED), lamp((0, -3.0, 1.06), 0.10, RED)]
    V.decimate(fus, 10500)
    obs = [fus] + hi
    V.bake_ao([o for o in obs if o.data.materials and o.data.materials[0].name not in ('glass', 'light', 'text')], rays=12, dist=4.0)
    ca = fus.data.color_attributes.get('ao')   # the nose has nothing that shades it: keep the decimated skin's AO noise off it
    for i, v in enumerate(fus.data.vertices):
        if v.co.y > 12.5: a = max(ca.data[i].color[0], 0.92); ca.data[i].color = (a, a, a, 1)
    E = V.export(obs, scale=24.0, cats_with_color=('white', 'blue', 'grey', 'dark', 'steel', 'light'), uv_cats=('text',))
    E['meta'] = dict(L=39.47, span=35.79, H=12.55, reg='4X-EKI')
    return E
