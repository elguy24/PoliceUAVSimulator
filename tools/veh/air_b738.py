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
FUS = [(19.74, 0.04, 2.56, 2.66, 2.0), (19.58, 0.50, 2.20, 3.06, 2.0), (19.25, 0.88, 1.88, 3.50, 2.0), (18.75, 1.22, 1.60, 3.94, 2.0),
       (18.05, 1.50, 1.38, 4.40, 2.0), (17.25, 1.68, 1.24, 4.78, 2.02), (16.25, 1.81, 1.15, 5.01, 2.08), (15.0, 1.875, 1.11, 5.10, 2.1),
       (13.8, 1.88, 1.10, 5.11, 2.1), (-9.0, 1.88, 1.10, 5.11, 2.1), (-12.0, 1.74, 1.62, 5.10, 2.1), (-15.0, 1.35, 2.62, 5.02, 2.05), (-17.5, 0.85, 3.60, 4.88, 2.0),
       (-19.0, 0.45, 4.20, 4.76, 2.0), (-19.72, 0.14, 4.46, 4.62, 2.0)]
NAC = [(6.95, 0.78, 0.82, 2.30, 2.0), (6.6, 0.98, 0.58, 2.50, 2.0), (5.2, 1.02, 0.55, 2.55, 2.1), (3.6, 0.92, 0.70, 2.42, 2.0), (2.4, 0.62, 1.00, 2.12, 2.0), (2.0, 0.50, 1.10, 2.02, 2.0)]

def build():
    V.clear_scene(); hi = []
    fus = A.loft(FUS, 'fus', 'white', nseg=56, nsec=120); bvh = V.bvh_of(fus)
    # cabin windows (20-in pitch), cockpit glazing, doors
    for s in (1, -1):
        for k in range(52):
            y = 15.0 - k * 0.508
            if -0.4 < y < 0.75 or -1.45 < y < -0.55: continue   # over-wing exits
            hi += V.decal(bvh, ellipse(y, 3.62, 0.13, 0.18, 10), 'side', 'glass', off=0.004, h=0.2, sign=s, name='win')
        # cockpit side windows (2 per side behind the windshield pane that wraps the corner), each framed
        for poly in ([(18.62, 4.02), (18.20, 4.00), (18.20, 4.46), (18.40, 4.40)], [(18.10, 4.00), (17.55, 3.99), (17.55, 4.52), (18.10, 4.47)]):
            hi += V.decal(bvh, poly, 'side', 'glass', off=0.004, h=0.06, sign=s, name='ckpt')
            outer, holes = ring(poly, 0.05, 0.0)
            hi += V.decal(bvh, outer, 'side', 'dark', off=0.003, h=0.05, sign=s, holes=[poly], name='ckf')
        # cheat line of the current livery: blue over silver along the lower fuselage, rising to the tail
        for z0, z1, cat in ((1.95, 2.02, 'blue'), (1.86, 1.93, 'grey')):
            hi += V.decal(bvh, [(16.5, z0), (-9.0, z0), (-15.5, z0 + 1.35), (-15.5, z1 + 1.35), (-9.0, z1), (16.5, z1)], 'side', cat, off=0.003, h=0.12, sign=s)
        for (y0, w, h) in ((16.1, 0.86, 1.83), (-14.6, 0.76, 1.83), (0.15, 0.51, 0.97), (-1.0, 0.51, 0.97)):
            z0 = 2.62 if h > 1 else 3.15
            for a, b in (((y0 - w / 2, z0), (y0 + w / 2, z0)), ((y0 - w / 2, z0 + h), (y0 + w / 2, z0 + h)), ((y0 - w / 2, z0), (y0 - w / 2, z0 + h)), ((y0 + w / 2, z0), (y0 + w / 2, z0 + h))):
                hi += V.decal(bvh, strip([a, b], 0.02), 'side', 'dark', off=0.003, h=0.1, sign=s)
        hi += A.text_decal(bvh, 9.0, 4.35, 6.4, 0.95, 'side', s, flip_u=(s < 0), off=0.005, uvr=(0, 0.5, 1, 1))   # atlas row 0: titles
        hi += A.text_decal(bvh, -12.8, 4.30, 1.8, 0.45, 'side', s, flip_u=(s < 0), off=0.005, uvr=(0, 0, 0.5, 0.5))  # atlas row 1 left: registration, rear fuselage
    # windshield: two panes each side of the centre post with the 737's V-shaped lower edge, framed
    for sx in (1, -1):
        for poly in ([(0.06, 3.90), (0.62, 4.00), (0.60, 4.40), (0.06, 4.44)], [(0.72, 4.02), (1.18, 4.06), (1.10, 4.40), (0.70, 4.41)]):
            P = [(sx * x, z) for x, z in poly]
            hi += V.decal(bvh, P, 'front', 'glass', off=0.004, h=0.05, sign=1, name='ws')
            hi += V.decal(bvh, ring(P, 0.04, 0.0)[0], 'front', 'dark', off=0.003, h=0.04, sign=1, holes=[P], name='wsf')
    hi += V.decal(bvh, ellipse(0, 2.62, 0.62, 0.52, 24), 'front', 'grey', off=0.003, h=0.08, sign=1)   # radome
    # nose-gear doors, pitot probes
    for a, b in (((-0.32, 17.6), (0.32, 17.6)), ((-0.32, 15.0), (0.32, 15.0)), ((0, 15.0), (0, 17.6)), ((-0.32, 15.0), (-0.32, 17.6)), ((0.32, 15.0), (0.32, 17.6))):
        hi += V.decal(bvh, strip([a, b], 0.025), 'top', 'dark', off=0.003, h=0.06, sign=-1)
    for sx in (1, -1):
        hi.append(A.tube([(sx * 1.30, 18.2, 3.30), (sx * 1.48, 18.35, 3.30)], 0.02, 'pitot', 'steel', 6))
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
    V.decimate(fus, 9000)
    obs = [fus] + hi
    V.bake_ao([o for o in obs if o.data.materials and o.data.materials[0].name not in ('glass', 'light', 'text')], rays=12, dist=4.0)
    E = V.export(obs, scale=24.0, cats_with_color=('white', 'blue', 'grey', 'dark', 'steel', 'light'), uv_cats=('text',))
    E['meta'] = dict(L=39.47, span=35.79, H=12.55, reg='4X-EKI')
    return E
