"""Airbus H125 (AS350 B3e) - CARS_J key 'h125', Israel Police air unit (4X-BMK/BML/BMM/BMN).
Sources: Airbus H125 technical data: fuselage length 10.93 m, overall height 3.34 m, main rotor 10.69 m (3 blades),
tail rotor 1.86 m (2 blades, left side), cabin width ~1.80 m, skid track ~2.28 m. Station shapes from 3-view drawings (estimate).
Cabin: rounded pod with soft creases (close to the earlier model, slightly more angular), glazing traced from AS350/H125 photos:
raked split windshield with a centre post, chin windows, roof windows, flat cabin sides with roof/belly creases,
separate front and rear door windows, engine deck with intake grilles and the Arriel exhaust stack (right side).
Rotor head: Starflex star hub, sleeves, pitch links, swashplate, mast fairing. Tail: swept fin, ventral fin with tail
skid, stabiliser with blue end plates, 2-blade tail rotor on the left. Police kit: FLIR turret under the nose (right),
searchlight (left), skid steps, handholds, antennas, beacon/strobe/nav lights.
Livery: white with police-blue lower body and boom band, 'משטרה' and the 4X- registration (estimate - photos needed)."""
import math, numpy as np
import vehlib as V, airlib as A
from carbuild import offset_poly, ring
from parts import strip, ellipse

RED, GREEN, WHITE = (1.0, 0.08, 0.06), (0.1, 1.0, 0.3), (1.0, 1.0, 0.95)
# text atlas rows (the sim draws them into one canvas): 0 'משטרה' blue, 1 'משטרה' white, 2 registration, 3 'POLICE' white
ROW = lambda r: (0, 1 - (r + 1) / 4, 1, 1 - r / 4)
FRONT_HALF = [(0, 0.48), (0.55, 0.51), (0.80, 0.66), (0.89, 0.92), (0.895, 1.50), (0.86, 1.84), (0.72, 2.07), (0.42, 2.20), (0, 2.23)]
POD_SIDE = [(3.24, 1.22), (3.22, 1.02), (3.08, 0.82), (2.85, 0.64), (2.45, 0.52), (2.05, 0.50), (-0.70, 0.50), (-1.30, 0.70), (-1.30, 2.16),
            (-0.95, 2.17), (1.30, 2.20), (1.75, 2.20), (2.20, 2.06), (2.65, 1.78), (3.04, 1.46), (3.18, 1.32)]
PLAN_HALF = [(0, 3.26), (0.32, 3.20), (0.56, 3.05), (0.74, 2.80), (0.85, 2.45), (0.89, 2.05), (0.895, 1.60), (0.895, -1.40), (0, -1.40)]
TAIL = [(-0.90, 0.86, 0.56, 2.15, 3.4), (-1.50, 0.66, 0.88, 2.14, 2.9), (-2.20, 0.42, 1.30, 2.10, 2.4), (-2.90, 0.245, 1.60, 2.06, 2.1),
        (-3.30, 0.215, 1.66, 2.05, 2.0), (-7.20, 0.11, 1.84, 2.05, 2.0), (-7.62, 0.05, 1.90, 2.01, 2.0)]
DECK_SIDE = [(1.05, 2.05), (1.05, 2.14), (0.78, 2.44), (0.30, 2.60), (-0.40, 2.62), (-1.40, 2.59), (-2.30, 2.42), (-2.88, 2.12), (-2.88, 2.02)]
DECK_PLAN = [(0, 1.10), (0.40, 1.03), (0.57, 0.72), (0.59, -1.60), (0.46, -2.50), (0.30, -2.92), (0, -2.95)]
DECK_FRONT = [(0, 1.95), (0.61, 1.95), (0.61, 2.30), (0.52, 2.52), (0.32, 2.64), (0, 2.67)]

def half(h): return list(h) + [(-x, y) for x, y in h[::-1]][1:-1] if h[0][0] == 0 and h[-1][0] == 0 else list(h) + [(-x, y) for x, y in h[::-1]]

def fuselage():
    g = V.Grid((-0.98, -7.70, 0.40), (0.98, 3.30, 2.98), 0.017)
    k = 0.055   # soft creases: close to the earlier rounded cabin, slightly more faceted
    pod = V.smax(g.view(POD_SIDE, 1, 2), g.view(half(FRONT_HALF), 0, 2), k)
    pod = V.smax(pod, g.view(half(PLAN_HALF), 0, 1), k)
    tail = A.sect_sdf(g, TAIL)
    body = V.smin(pod, tail, 0.10)
    deck = V.smax(V.smax(g.view(DECK_SIDE, 1, 2), g.view(half(DECK_PLAN), 0, 1), 0.02), g.view(half(DECK_FRONT), 0, 2), 0.03)
    body = V.smin(body, deck, 0.035)
    # main gearbox / mast fairing (cone round the mast) and the tail-rotor gearbox fairing at the end of the boom
    r = np.sqrt(g.X ** 2 + g.Y ** 2); t = np.clip((g.Z - 2.55) / 0.40, 0, 1)
    mast = np.maximum(r - (0.30 - 0.14 * t), np.maximum(2.50 - g.Z, g.Z - 2.95))
    body = V.smin(body, mast, 0.05)
    body = V.smin(body, V.ellipsoid(g.X, g.Y, g.Z, (-0.10, -7.40, 1.98), (0.14, 0.24, 0.15)), 0.05)
    o = g.mesh(body.astype(np.float32), 'fus', blur=0.55); V.set_cat(o, 'white')
    return o

def build():
    V.clear_scene(); hi = []
    fus = fuselage(); bvh = V.bvh_of(fus)
    # ---- glazing after photos of AS350 B3 / H125 (side view, 111 px/m; 3/4 view): one large curved windscreen each side of a
    # centre post, wrapping over the cockpit roof; separate chin bubbles; front door with an upper window and a small lower
    # window; rear door window; door frames between them. Glass is dark tinted (the sim material is mostly opaque).
    WS = [(0.035, 3.17, 1.37), (0.50, 3.05, 1.33), (0.86, 2.30, 1.33), (0.89, 2.05, 1.72), (0.76, 1.70, 2.12), (0.36, 1.62, 2.22), (0.035, 1.62, 2.23)]
    CHIN = [(0.20, 3.14, 1.17), (0.58, 3.00, 1.19), (0.84, 2.62, 1.16), (0.84, 2.52, 0.94), (0.60, 2.86, 0.84), (0.24, 3.06, 0.92)]
    C_WS, C_CH = (0.0, 1.30, 1.40), (0.0, 2.30, 1.05)
    for sx in (1, -1):
        for P0, c_, rr in ((WS, C_WS, 0.06), (CHIN, C_CH, 0.14)):
            P = [(sx * x, y, z) for x, y, z in P0]; P = P if sx > 0 else P[::-1]
            hi += A.radial_decal(bvh, P, c_, 'glass', 'glass', off=0.005, h=0.09, round_r=rr)
            hi += A.radial_ring(bvh, P, c_, 'dark', 0.02, 'frame', off=0.0045, h=0.08, round_r=rr)
            A.radial_cut(fus, P, c_, shrink=0.02)
    # side windows traced from the side photo (111 px/m): tops follow the roofline with large rounded upper corners, a clear
    # pillar (door seam) between the front-door and rear-door windows; per-corner radii in the order of the points
    side = [
        ([0.24, 0.06, 0.06, 0.10], [(1.70, 1.90), (1.93, 1.28), (1.27, 1.28), (1.27, 1.90)]),   # front door, upper window
        (0.12, [(2.12, 1.19), (1.48, 1.19), (1.48, 0.87), (2.02, 0.87)]),                      # front door, lower window
        ([0.17, 0.07, 0.07, 0.12], [(1.12, 1.89), (1.12, 1.28), (0.30, 1.28), (0.30, 1.89)])]  # rear door window
    for rr, poly in side:
        poly = A.round_poly(poly, rr, n=7)
        for s_ in (1, -1):
            hi += V.decal(bvh, poly, 'side', 'glass', off=0.004, h=0.12, sign=s_, name='glass')
            outer, holes = ring(poly, 0.02, 0.0)
            hi += V.decal(bvh, outer, 'side', 'dark', off=0.0035, h=0.12, sign=s_, holes=holes, name='frame')
        V.cut_under(fus, offset_poly(poly, -0.02), 'side', sign=1, both=True)
    # ---- livery: police blue lower body sweeping up into the boom, boom band, lettering + registration (text atlas)
    for s in (1, -1):
        hi += V.decal(bvh, [(3.22, 0.98), (2.95, 0.66), (2.4, 0.50), (-0.7, 0.50), (-1.4, 0.80), (-2.4, 1.36), (-3.1, 1.66), (-3.1, 1.78),
                            (-2.4, 1.56), (-1.4, 1.16), (-0.6, 1.00), (1.8, 0.98), (2.9, 0.99)], 'side', 'blue', off=0.0025, h=0.05, sign=s)
        hi += V.decal(bvh, [(-3.4, 1.73), (-6.7, 1.87), (-6.7, 1.92), (-3.4, 1.80)], 'side', 'blue', off=0.0025, h=0.03, sign=s)
        hi += A.text_decal(bvh, -4.95, 1.90, 1.30, 0.17, 'side', s, flip_u=(s < 0), off=0.004, uvr=ROW(0))
        hi += A.text_decal(bvh, -2.35, 1.80, 0.95, 0.15, 'side', s, flip_u=(s < 0), off=0.004, uvr=ROW(2))
        hi += A.text_decal(bvh, 0.0, 0.76, 1.00, 0.20, 'side', s, flip_u=(s < 0), off=0.004, uvr=ROW(1))
        # door frames, B-pillar, cargo door (right side only on the real aircraft, both here for symmetry of the model), handles
        for poly in ([(2.14, 0.58), (1.83, 2.07)], [(1.20, 0.55), (1.20, 2.08)], [(0.20, 0.56), (0.20, 2.08)], [(2.14, 0.58), (0.20, 0.58)], [(1.83, 2.07), (0.20, 2.08)]):
            hi += V.decal(bvh, strip(poly, 0.010), 'side', 'dark', off=0.0035, h=0.04, sign=s)
        for a_, b_ in zip([(-0.83, 0.86), (-0.83, 1.58), (-1.28, 1.58), (-1.28, 0.86)], [(-0.83, 1.58), (-1.28, 1.58), (-1.28, 0.86), (-0.83, 0.86)]):
            hi += V.decal(bvh, strip([a_, b_], 0.010), 'side', 'dark', off=0.0035, h=0.04, sign=s)
        for (yh, zh) in ((1.42, 1.17), (0.42, 1.17), (-0.88, 1.15)):
            hi += V.decal(bvh, [(yh, zh), (yh - 0.16, zh), (yh - 0.16, zh + 0.035), (yh, zh + 0.035)], 'side', 'steel', off=0.006, h=0.02, sign=s)
        # engine air intake grilles on the deck sides + cowling access-panel seams
        hi += V.decal(bvh, [(-0.20, 2.22), (-1.05, 2.22), (-1.05, 2.48), (-0.20, 2.48)], 'side', 'dark', off=0.003, h=0.03, sign=s)
        for k in range(7):
            yk = -0.26 - k * 0.12; hi += V.decal(bvh, strip([(yk, 2.24), (yk - 0.06, 2.46)], 0.016), 'side', 'steel', off=0.0045, h=0.02, sign=s)
        hi += V.decal(bvh, strip([(0.85, 2.21), (0.60, 2.45)], 0.008), 'side', 'dark', off=0.0035, h=0.03, sign=s)
        hi += V.decal(bvh, strip([(-1.45, 2.10), (-1.45, 2.58)], 0.008), 'side', 'dark', off=0.0035, h=0.03, sign=s)
    hi += V.decal(bvh, strip([(0.0, 3.10), (0.0, 1.75)], 0.05), 'top', 'white', off=0.002, h=0.03, sign=1) if False else []
    # ---- tail: swept fin, ventral fin, stabiliser with blue end plates, tail skid (also guards the tail rotor)
    fin = A.surface([(1.98, -6.78, 0, 0.92), (2.50, -7.10, 0, 0.72), (2.98, -7.42, 0, 0.50)], 'fin', 'white', t=0.10, vertical=True); A.sharp(fin)
    vfin = A.surface([(1.88, -6.95, 0, 0.72), (1.42, -7.18, 0, 0.44)], 'vfin', 'white', t=0.10, vertical=True)
    hi += [fin, vfin, A.tube([(0, -7.05, 1.45), (0, -7.40, 1.30), (0, -7.75, 1.36)], 0.025, 'tskid', 'steel', 8)]
    hs = A.surface([(0.05, -5.75, 1.92, 0.52), (1.18, -5.83, 1.92, 0.44)], 'hs', 'white', t=0.11); hi += [hs, A.mirror_obj(hs)]
    for sx in (1, -1):
        ep = A.surface([(1.70, -5.78, 0, 0.42), (2.16, -5.90, 0, 0.30)], 'ep', 'blue', t=0.08, vertical=True); ep.location.x = sx * 1.20; hi.append(ep)
    # ---- skids, cross tubes, boarding steps, handholds
    for sx in (1, -1):
        hi.append(A.tube([(sx * 1.14, -1.65, 0.07), (sx * 1.14, 1.55, 0.07), (sx * 1.14, 1.95, 0.16), (sx * 1.12, 2.15, 0.33)], 0.045, 'skid', 'steel', 10))
        for y0 in (1.05, -0.85):
            hi.append(A.tube([(sx * 1.14, y0, 0.07), (sx * 1.02, y0, 0.42), (sx * 0.62, y0, 0.55)], 0.05, 'xtube', 'steel', 10))
        hi.append(A.sdf_obj((sx * 1.0 - 0.2, 0.55, 0.25), (sx * 1.0 + 0.2, 1.0, 0.45), 0.01, lambda g, sx=sx: V.rbox(g.X, g.Y, g.Z, (sx * 1.0, 0.78, 0.35), (0.12, 0.17, 0.012), 0.005), 'step', 'dark', 200))
        hi.append(A.tube([(sx * 0.90, 2.25, 1.00), (sx * 0.95, 2.25, 1.02), (sx * 0.95, 2.22, 1.25), (sx * 0.90, 2.22, 1.27)], 0.013, 'hold', 'steel', 6))
    # ---- engine exhaust: short curved stack on the right of the deck, rear end, turning up and back
    hi.append(A.tube([(0.32, -2.25, 2.28), (0.50, -2.36, 2.31), (0.60, -2.50, 2.38), (0.63, -2.62, 2.50)], 0.10, 'exh', 'dark', 16))
    # ---- rotor head: mast, swashplate, pitch links, Starflex star, sleeves; 3 main blades with yellow tips. 'blade' spins.
    hi.append(A.tube([(0, 0.0, 2.70), (0, 0.0, 3.22)], 0.075, 'mast', 'steel', 16))
    hi.append(A.tube([(0, 0, 2.92), (0, 0, 2.97)], 0.22, 'swash', 'steel', 24))
    def star(g):
        d = 9.0
        for k in range(3):
            a = 2 * math.pi * k / 3 + math.pi / 6; c, s = math.cos(a), math.sin(a)
            u = g.X * c + g.Y * s; w = -g.X * s + g.Y * c
            d = np.minimum(d, V.rbox(u, w, g.Z, (0.20, 0, 3.17), (0.22, 0.07, 0.035), 0.02))
        return np.minimum(d, V.ellipsoid(g.X, g.Y, g.Z, (0, 0, 3.22), (0.13, 0.13, 0.08)))
    hi.append(A.sdf_obj((-0.5, -0.5, 3.05), (0.5, 0.5, 3.35), 0.01, star, 'hub', 'steel', 900))
    for k in range(3):
        a = 2 * math.pi * k / 3 + math.pi / 6; c, s = math.cos(a), math.sin(a)
        rot = lambda x, y: (x * c - y * s, x * s + y * c)
        b = A.surface([(0.42, 0.17, 3.20, 0.34, 0.12), (1.20, 0.18, 3.19, 0.35, 0.08), (4.93, 0.18, 3.135, 0.35, 0.0), (4.97, 0.18, 3.135, 0.35, 0.0), (5.20, 0.18, 3.13, 0.35, 0.0), (5.345, 0.17, 3.13, 0.30, 0.0)], 'mr', 'blade', t=0.12, camber=0.02)
        for v in b.data.vertices: v.co.x, v.co.y = rot(v.co.x, v.co.y)
        hi.append(b)
        sl = A.tube([(*rot(0.30, 0.0), 3.19), (*rot(0.62, 0.0), 3.19)], 0.06, 'sleeve', 'blade', 12); hi.append(sl)
        hi.append(A.tube([(*rot(0.20, -0.10), 2.96), (*rot(0.36, -0.10), 3.16)], 0.014, 'plink', 'steel', 6))
    tr = (-0.32, -7.40, 1.98)
    for sgn in (1, -1):
        b = A.surface([(0.10, 0.08, 0, 0.19), (0.93, 0.08, 0, 0.17)], 'tr', 'blade', t=0.12, vertical=True)
        for v in b.data.vertices:
            v.co.z *= sgn; v.co.x, v.co.y, v.co.z = tr[0] + v.co.x * 0.4, tr[1] + v.co.y * 1.0, tr[2] + v.co.z
        hi.append(b)
    hi.append(A.tube([(tr[0] + 0.25, tr[1], tr[2]), (tr[0] - 0.08, tr[1], tr[2])], 0.06, 'trhub', 'steel', 10))
    # ---- police kit: FLIR ball under the nose (right), searchlight (left), antennas
    hi.append(A.tube([(0.40, 2.62, 0.52), (0.40, 2.62, 0.62)], 0.07, 'flirm', 'dark', 10))
    hi.append(A.sdf_obj((0.15, 2.35, 0.15), (0.65, 2.90, 0.60), 0.008, lambda g: V.ellipsoid(g.X, g.Y, g.Z, (0.40, 2.62, 0.36), (0.17, 0.17, 0.18)), 'flir', 'white', 600))
    hi.append(A.sdf_obj((0.25, 2.70, 0.25), (0.55, 2.86, 0.48), 0.006, lambda g: V.rbox(g.X, g.Y, g.Z, (0.40, 2.76, 0.36), (0.10, 0.03, 0.07), 0.02), 'flirw', 'glass', 200))
    hi.append(A.sdf_obj((-1.05, 0.90, 0.25), (-0.50, 1.55, 0.65), 0.01, lambda g: V.smin(V.ellipsoid(g.X, g.Y, g.Z, (-0.80, 1.22, 0.42), (0.15, 0.21, 0.15)), V.rbox(g.X, g.Y, g.Z, (-0.72, 1.22, 0.55), (0.05, 0.05, 0.08), 0.01), 0.03), 'slight', 'steel', 500))
    hi.append(A.tube([(0, 1.20, 2.20), (0, 0.95, 2.42)], 0.012, 'ant1', 'dark', 6))
    hi.append(A.tube([(0, -0.60, 0.50), (0, -0.85, 0.20)], 0.010, 'ant2', 'dark', 6))
    hi.append(A.tube([(0, -4.20, 1.70), (0, -4.60, 1.35)], 0.010, 'ant3', 'dark', 6))
    hi.append(A.sdf_obj((-0.05, -1.95, 2.40), (0.05, -1.55, 2.75), 0.006, lambda g: V.rbox(g.X, g.Y, g.Z, (0, -1.75, 2.55), (0.008, 0.10, 0.10), 0.006), 'ant4', 'dark', 150))
    # ---- cabin interior (seats, panel, floor)
    def cabin(g):
        d = V.rbox(g.X, g.Y, g.Z, (0, 2.35, 1.25), (0.72, 0.18, 0.12), 0.05)
        for sx in (-0.42, 0.42): d = np.minimum(d, V.rbox(g.X, g.Y, g.Z, (sx, 1.5, 0.95), (0.25, 0.25, 0.07), 0.04)); d = np.minimum(d, V.rbox(g.X, g.Y, g.Z, (sx, 1.22, 1.35), (0.24, 0.06, 0.38), 0.05))
        d = np.minimum(d, V.rbox(g.X, g.Y, g.Z, (0, 0.55, 0.95), (0.80, 0.26, 0.07), 0.04)); d = np.minimum(d, V.rbox(g.X, g.Y, g.Z, (0, 0.20, 1.40), (0.80, 0.07, 0.40), 0.05))
        return np.minimum(d, V.rbox(g.X, g.Y, g.Z, (0, 0.9, 0.62), (0.85, 2.0, 0.03), 0.01))
    hi.append(A.sdf_obj((-0.9, -0.4, 0.55), (0.9, 2.7, 1.9), 0.025, cabin, 'cabin', 'dark', 1800))
    def lamp(c, r, col):
        o = A.sdf_obj(tuple(np.array(c) - r - 0.02), tuple(np.array(c) + r + 0.02), r / 4, lambda g: V.ellipsoid(g.X, g.Y, g.Z, c, (r, r, r)), 'lamp', 'light', 80, blur=0)
        V.set_vcol(o, col); return o
    hi += [lamp((-1.22, -5.84, 2.17), 0.035, RED), lamp((1.22, -5.84, 2.17), 0.035, GREEN), lamp((0, -7.64, 1.98), 0.03, WHITE),
           lamp((0, -7.44, 3.02), 0.04, WHITE), lamp((0, -2.60, 2.30), 0.05, RED), lamp((0, -1.0, 0.54), 0.05, RED),
           lamp((0.0, 2.98, 0.70), 0.06, WHITE)]
    V.decimate(fus, 16000); A.sharp(fus, 30)
    obs = [fus] + hi
    V.bake_ao([o for o in obs if o.data.materials and o.data.materials[0].name not in ('glass', 'light', 'text')], rays=14, dist=1.4)
    # blades: dark grey with yellow tips (vertex colours; the sim's blade material is white so these show through)
    for o in obs:
        if o.data.materials and o.data.materials[0].name == 'blade':
            A.tint(o, lambda p: (0.95, 0.72, 0.05) if math.hypot(p.x, p.y) > 4.95 and p.z > 3.0 else (0.10, 0.105, 0.11))
    E = V.export(obs, scale=8.0, cats_with_color=('white', 'blue', 'dark', 'steel', 'blade', 'light'), uv_cats=('text',))
    E['meta'] = dict(L=10.93, rotorR=5.345, H=3.34, hub=[0, 3.2, 0], tr=[-0.32, 1.98, 7.40], trR=0.93, reg='4X-BMK')
    return E
