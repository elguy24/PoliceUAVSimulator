"""Airbus H125 (AS350 B3e) - CARS_J key 'h125', Israel Police air unit (4X-BMK/BML/BMM/BMN).
Sources: Airbus H125 technical data: fuselage length 10.93 m, overall height 3.34 m, main rotor 10.69 m (3 blades),
tail rotor 1.86 m (2 blades, left side), cabin width ~1.80 m, skid track ~2.28 m. Station shapes from 3-view drawings (estimate).
Cabin: rounded pod with soft creases (close to the earlier model, slightly more angular), glazing traced from AS350/H125 photos:
raked split windshield with a centre post, chin windows, roof windows, flat cabin sides with roof/belly creases,
separate front and rear door windows, engine deck and the big bent Arriel exhaust pipe (right side, behind the mast).
Rotor head: Starflex star hub, sleeves, pitch links, swashplate, mast fairing. Tail: swept fin, ventral fin with tail
skid, stabiliser with end plates, 2-blade tail rotor on the left. Police kit: FLIR turret under the nose (right),
searchlight (white Nightsun-type under the rear belly), skid steps, handholds, roof whips, wire cutters, antennas,
beacon/strobe/nav lights.
Livery after photos of the Israel Police H125s 4X-BMN / 4X-BMM (left side on the ground and in flight, right front 3/4):
metallic royal blue nose + cabin front (both door-window rows, the whole front door, chin and belly forward of the rear door),
engine cowling top, upper tail cone / boom top with the driveshaft cover, fin leading edge and tip; metallic silver-grey for
the cabin roof, rear door, aft cabin, belly, boom, ribbed fin panel, ventral fin and stabiliser (white end plates). Thin white
pinstripes on the colour boundaries; white-outlined panel on the rear door with 'POLICE (emblem) משטרה' (same order seen from
either side), registration on the boom, Israeli flag and Airbus logo on the cowling, police emblem disc on the fin, fleet number
on the ventral fin, blue skids. Colours are painted by cutting the skin (paint_split); lettering/flag/logos/trim come from one
text atlas drawn by the sim (heliH125)."""
import math, numpy as np
import vehlib as V, airlib as A
from carbuild import offset_poly, ring
from parts import strip, ellipse

RED, GREEN, WHITE = (1.0, 0.08, 0.06), (0.1, 1.0, 0.3), (1.0, 1.0, 0.95)
# text atlas (1024 x 512 canvas drawn by the sim, heliH125): rectangles in canvas pixels -> UV sub-rectangles (v up)
AT = lambda x0, y0, x1, y1: (x0 / 1024, 1 - y1 / 512, x1 / 1024, 1 - y0 / 512)
UV_PANEL, UV_REG, UV_FLAG, UV_AIRBUS, UV_EMB, UV_NUM = AT(0, 0, 1024, 100), AT(512, 104, 768, 168), AT(0, 176, 132, 272), AT(150, 176, 450, 272), AT(460, 176, 556, 272), AT(566, 176, 630, 272)
WHITE_UV = (0.0625, 0.125)   # middle of the solid white patch (canvas x 0..128, y 384..512): white trim / searchlight
REG, FLEET = '4X-BMN', '4'

def body_paint(x, y, z):
    """Blue / silver split of the fuselage skin, traced from the photos (y forward, z up, metres)."""
    if y < -1.70: return 'blue' if z > 1.95 else 'silver'                      # boom: blue upper deck above the pinstripe
    if y < -1.39: return 'blue' if z > 2.38 - (-1.39 - y) / 0.31 * 0.43 else 'silver'   # cowling rear edge drops to the boom line
    if z > 2.38: return 'blue'                                                  # engine cowling / deck top
    if y > 1.62: return 'blue'                                                  # nose and windscreen surround
    if y > 1.15: return 'blue' if z < 2.0 else 'silver'                         # front door, chin, forward belly; roof silver
    if y > 0.20: return 'blue' if 1.22 < z < 2.0 else 'silver'                  # rear-door window row blue, police panel below
    return 'silver'
BODY_CUTS = [((0, 1.62, 0), (0, 1, 0), (-1, 1.5, 1.9), (1, 1.75, 2.4)), ((0, 0, 2.0), (0, 0, 1), (-1, 0.15, 1.9), (1, 1.7, 2.1)),
             ((0, 1.15, 0), (0, 1, 0), (-1, 1.05, 0.3), (1, 1.25, 1.3)), ((0, 0, 1.22), (0, 0, 1), (-1, 0.15, 1.1), (1, 1.2, 1.35)),
             ((0, 0.20, 0), (0, 1, 0), (-1, 0.1, 1.15), (1, 0.3, 2.1)), ((0, 0, 2.38), (0, 0, 1), (-1, -1.45, 2.25), (1, 1.2, 2.5)),
             ((0, -1.39, 2.38), (0, 0.43 / 0.531, -0.31 / 0.531), (-1, -1.75, 1.85), (1, -1.35, 2.45)), ((0, 0, 1.95), (0, 0, 1), (-1, -7.8, 1.85), (1, -1.65, 2.05))]
def fin_paint(x, y, z): return 'blue' if z > 2.62 or y > -7.00 - 0.64 * (z - 1.98) else 'silver'   # blue leading edge + tip, ribbed grey panel
FIN_CUTS = [((0, 0, 2.62), (0, 0, 1), (-1, -8.0, 2.5), (1, -7.3, 2.7)), ((0, -7.0, 1.98), (0, 1 / 1.188, 0.64 / 1.188), (-1, -7.6, 1.9), (1, -6.8, 2.7))]
FRONT_HALF = [(0, 0.48), (0.55, 0.51), (0.80, 0.66), (0.89, 0.92), (0.895, 1.50), (0.86, 1.84), (0.72, 2.07), (0.42, 2.20), (0, 2.23)]
# side profile traced from the Israel Police ground photo (4X-BMM, ~68 px/m): roof -> straight raked windscreen line -> pointed
# nose tip low at the front (z ~1.03) -> back under the chin windows
POD_SIDE = [(3.26, 1.03), (3.235, 0.91), (3.14, 0.79), (2.95, 0.67), (2.60, 0.565), (2.05, 0.50), (-0.70, 0.50), (-1.30, 0.70), (-1.30, 2.16),
            (-0.95, 2.17), (1.30, 2.20), (1.80, 2.20), (1.97, 2.18), (2.12, 2.09), (2.93, 1.47), (3.10, 1.33), (3.215, 1.17)]
PLAN_HALF = [(0, 3.27), (0.18, 3.24), (0.38, 3.15), (0.62, 2.93), (0.79, 2.64), (0.875, 2.27), (0.895, 1.90), (0.895, -1.40), (0, -1.40)]   # flatter windscreen facets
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
    o = g.mesh(body.astype(np.float32), 'fus', blur=0.55); V.set_cat(o, 'silver')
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
            hi += [A.surface_normals(o, bvh, 0.05) for o in A.radial_decal(bvh, P, c_, 'glass', 'glass', off=0.005, h=0.09, round_r=rr)]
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
    # ---- livery: the blue/silver split is cut into the skin at the end (body_paint); here the white pinstripes on the colour
    # boundaries, the police panel lettering, registration, flag and Airbus logo (text atlas)
    white = lambda obs: [A.const_uv(o, WHITE_UV) for o in obs]
    trim = [(A.round_open([(1.62, 2.12), (1.62, 2.0), (0.20, 2.0), (0.20, 1.22), (1.15, 1.22), (1.15, 0.68), (-0.70, 0.68), (-1.30, 0.88), (-1.60, 1.07),
                           (-2.20, 1.45), (-2.90, 1.74), (-3.30, 1.80)], 0.12), 0.038),   # police panel outline (thicker)
            (A.round_open([(0.84, 2.38), (-1.39, 2.38), (-1.70, 1.95), (-6.80, 1.95)], 0.06), 0.028)]
    for s in (1, -1):
        for t, w_ in trim: hi += white(V.decal(bvh, strip(t, w_), 'side', 'text', off=0.0045, h=0.03, sign=s, name='trim'))
        hi += A.text_decal(bvh, -0.06, 0.95, 2.40, 2.40 * 100 / 1024, 'side', s, flip_u=(s < 0), off=0.0045, uvr=UV_PANEL)   # POLICE (emblem) משטרה
        hi += A.text_decal(bvh, -3.55, 1.83, 1.04, 0.26, 'side', s, flip_u=(s < 0), off=0.004, uvr=UV_REG)
        hi += A.text_decal(bvh, 0.14, 2.485, 0.28, 0.20, 'side', s, flip_u=(s < 0), off=0.004, uvr=UV_FLAG)            # flag ahead of the logo
        hi += A.text_decal(bvh, -0.40, 2.485, 0.56, 0.18, 'side', s, flip_u=(s < 0), off=0.004, uvr=UV_AIRBUS)
    hi += white(V.decal(bvh, strip([(-0.62, 2.38), (0.62, 2.38)], 0.028), 'front', 'text', off=0.0045, h=0.03, sign=1, name='trim'))
    for s in (1, -1):
        # door frames, B-pillar, cargo door (right side only on the real aircraft, both here for symmetry of the model), handles
        for poly in ([(2.14, 0.58), (1.83, 2.07)], [(1.20, 0.55), (1.20, 2.08)], [(0.20, 0.56), (0.20, 2.08)], [(2.14, 0.58), (0.20, 0.58)], [(1.83, 2.07), (0.20, 2.08)]):
            hi += V.decal(bvh, strip(poly, 0.010), 'side', 'dark', off=0.0035, h=0.04, sign=s)
        for a_, b_ in zip([(-0.83, 0.86), (-0.83, 1.58), (-1.28, 1.58), (-1.28, 0.86)], [(-0.83, 1.58), (-1.28, 1.58), (-1.28, 0.86), (-0.83, 0.86)]):
            hi += V.decal(bvh, strip([a_, b_], 0.010), 'side', 'dark', off=0.0035, h=0.04, sign=s)
        for (yh, zh) in ((1.42, 1.17), (0.42, 1.17), (-0.88, 1.15)):
            hi += V.decal(bvh, [(yh, zh), (yh - 0.16, zh), (yh - 0.16, zh + 0.035), (yh, zh + 0.035)], 'side', 'steel', off=0.006, h=0.02, sign=s)
        # engine air intake grilles on the deck sides + cowling access-panel seams
        for y0_ in (-0.55, -0.95):   # two small vents below the cowling stripe (the photos show no big intake grille on the sides)
            hi += V.decal(bvh, A.round_poly([(y0_, 2.25), (y0_ - 0.16, 2.25), (y0_ - 0.16, 2.31), (y0_, 2.31)], 0.015), 'side', 'dark', off=0.003, h=0.03, sign=s)
        hi += V.decal(bvh, strip([(0.85, 2.21), (0.60, 2.45)], 0.008), 'side', 'dark', off=0.0035, h=0.03, sign=s)
        hi += V.decal(bvh, strip([(-1.45, 2.10), (-1.45, 2.58)], 0.008), 'side', 'dark', off=0.0035, h=0.03, sign=s)
    # ---- tail: swept fin, ventral fin, stabiliser with blue end plates, tail skid (also guards the tail rotor)
    fin = A.surface([(1.98, -6.78, 0, 0.92), (2.50, -7.10, 0, 0.72), (2.98, -7.42, 0, 0.50)], 'fin', 'silver', t=0.10, vertical=True); A.sharp(fin)
    vfin = A.surface([(1.88, -6.95, 0, 0.72), (1.42, -7.18, 0, 0.44)], 'vfin', 'silver', t=0.10, vertical=True)
    A.paint_split(fin, FIN_CUTS, fin_paint); fb, vb = V.bvh_of(fin), V.bvh_of(vfin)
    for s in (1, -1):
        hi += white(V.decal(fb, strip([(-7.00, 1.99), (-7.41, 2.62), (-7.93, 2.62)], 0.026), 'side', 'text', off=0.004, h=0.03, sign=s, name='trim'))
        hi += A.text_decal(fb, -7.60, 2.81, 0.20, 0.20, 'side', s, flip_u=(s < 0), off=0.004, uvr=UV_EMB)     # police emblem disc
        hi += A.text_decal(vb, -7.36, 1.62, 0.10, 0.15, 'side', s, flip_u=(s < 0), off=0.004, uvr=UV_NUM)     # fleet number
        for k in range(9):   # ribs of the grey fin panel
            zk = 2.06 + k * 0.062; hi += V.decal(fb, strip([(-7.05 - 0.64 * (zk - 1.98), zk), (-7.62 - 0.42 * (zk - 1.98), zk)], 0.008), 'side', 'dark', off=0.003, h=0.03, sign=s)
    hi += [fin, vfin, A.tube([(0, -7.05, 1.45), (0, -7.40, 1.30), (0, -7.75, 1.36)], 0.025, 'tskid', 'steel', 8)]
    hs = A.surface([(0.05, -5.75, 1.92, 0.52), (1.18, -5.83, 1.92, 0.44)], 'hs', 'silver', t=0.11); hi += [hs, A.mirror_obj(hs)]
    for sx in (1, -1):
        ep = A.surface([(1.70, -5.78, 0, 0.42), (2.16, -5.90, 0, 0.30)], 'ep', 'text', t=0.08, vertical=True); ep.location.x = sx * 1.20; hi.append(A.const_uv(ep, WHITE_UV))   # end plates white in the photos
    # ---- skids, cross tubes, boarding steps, handholds
    for sx in (1, -1):
        hi.append(A.tube([(sx * 1.14, -1.65, 0.07), (sx * 1.14, 1.55, 0.07), (sx * 1.14, 1.95, 0.16), (sx * 1.12, 2.15, 0.33)], 0.045, 'skid', 'blue', 10))   # skids and cross tubes blue
        for y0 in (1.05, -0.85):
            hi.append(A.tube([(sx * 1.14, y0, 0.07), (sx * 1.02, y0, 0.42), (sx * 0.62, y0, 0.55)], 0.05, 'xtube', 'blue', 10))
        hi.append(A.sdf_obj((sx * 1.0 - 0.2, 0.55, 0.25), (sx * 1.0 + 0.2, 1.0, 0.45), 0.01, lambda g, sx=sx: V.rbox(g.X, g.Y, g.Z, (sx * 1.0, 0.78, 0.35), (0.12, 0.17, 0.012), 0.005), 'step', 'dark', 200))
        hi.append(A.tube([(sx * 0.90, 2.25, 1.00), (sx * 0.95, 2.25, 1.02), (sx * 0.95, 2.22, 1.25), (sx * 0.90, 2.22, 1.27)], 0.013, 'hold', 'steel', 6))
    # Arriel exhaust after the photos: one big round bent pipe (~0.32 m) on the RIGHT of the deck just behind the mast, rising out of
    # the cowling and turning aft and outward, flared at the mouth; bronze heat-stained metal (tinted below), sooty mouth
    exh = A.tube([(0.20, -1.50, 2.36), (0.34, -1.70, 2.50), (0.47, -1.95, 2.58), (0.56, -2.22, 2.62), (0.60, -2.38, 2.64)], [0.13, 0.15, 0.155, 0.16, 0.18], 'exh', 'steel', 16)
    hi += [exh, A.sdf_obj((0.40, -2.45, 2.42), (0.75, -2.15, 2.84), 0.01, lambda g: V.ellipsoid(g.X, g.Y, g.Z, (0.575, -2.29, 2.625), (0.15, 0.03, 0.15)), 'exhin', 'dark', 100)]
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
    # ---- driveshaft cover on top of the boom (blue in the photos), from the deck to the fin
    Vb = [(sx_ * w_, y_, z_) for y_, w_, zt in ((-2.80, 0.11, 2.18), (-6.75, 0.075, 2.13)) for sx_ in (-1, 1) for z_ in (1.99, zt)]
    hi.append(V.obj_from(Vb, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (1, 3, 7, 5), (0, 4, 6, 2)], 'dscover', 'blue', smooth=False)); A._outward_wing(hi[-1])
    # ---- police kit: EO/IR ball under the nose (right), Nightsun-type searchlight under the rear belly, antennas
    hi.append(A.tube([(0.40, 2.62, 0.52), (0.40, 2.62, 0.62)], 0.07, 'flirm', 'dark', 10))
    hi.append(A.sdf_obj((0.15, 2.35, 0.15), (0.65, 2.90, 0.60), 0.008, lambda g: V.ellipsoid(g.X, g.Y, g.Z, (0.40, 2.62, 0.36), (0.17, 0.17, 0.18)), 'flir', 'silver', 600))
    hi.append(A.sdf_obj((0.25, 2.70, 0.25), (0.55, 2.86, 0.48), 0.006, lambda g: V.rbox(g.X, g.Y, g.Z, (0.40, 2.76, 0.36), (0.10, 0.03, 0.07), 0.02), 'flirw', 'glass', 200))
    sl = A.sdf_obj((-0.25, -2.25, 0.40), (0.25, -1.55, 0.92), 0.012, lambda g: V.capsule(g.X, g.Y, g.Z, (0, -1.74, 0.66), (0, -2.06, 0.66), 0.155), 'slight', 'text', 420)
    hi += [A.const_uv(sl, WHITE_UV), A.sdf_obj((-0.2, -1.66, 0.46), (0.2, -1.52, 0.86), 0.008, lambda g: V.ellipsoid(g.X, g.Y, g.Z, (0, -1.60, 0.66), (0.13, 0.025, 0.13)), 'slens', 'dark', 120),
           A.tube([(0, -1.90, 0.80), (0, -1.90, 1.08)], 0.035, 'slmount', 'dark', 8)]
    hi.append(A.tube([(0.20, 1.25, 2.19), (0.20, 0.97, 2.78)], 0.008, 'ant1', 'dark', 6))      # roof whip
    hi.append(A.tube([(-0.20, 1.45, 2.18), (-0.20, 1.40, 2.42)], 0.018, 'ant1b', 'dark', 6))   # short roof antenna
    hi.append(A.tube([(0, 1.88, 2.24), (0, 2.34, 2.50)], 0.016, 'wsps', 'blue', 4))          # wire cutters above the windscreen / under the nose
    hi.append(A.tube([(0, 2.50, 0.58), (0, 2.88, 0.36)], 0.016, 'wsps2', 'blue', 4))
    hi.append(A.tube([(0, -7.74, 2.96), (0, -7.76, 3.38)], 0.006, 'finrod', 'dark', 5))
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
           lamp((0, -7.46, 3.02), 0.045, RED), lamp((0, -1.0, 0.54), 0.05, RED),   # red anti-collision beacons: fin top, belly
           lamp((0.0, 2.98, 0.70), 0.06, WHITE)]
    V.decimate(fus, 16000); A.sharp(fus, 30); A.paint_split(fus, BODY_CUTS, body_paint); A.surface_normals(fus, bvh, 0.05)
    obs = [fus] + hi
    V.bake_ao([o for o in obs if o.data.materials and o.data.materials[0].name not in ('glass', 'light', 'text')], rays=14, dist=1.4)
    # blades: dark grey with yellow tips (vertex colours; the sim's blade material is white so these show through)
    for o in obs:
        if o.data.materials and o.data.materials[0].name == 'blade':
            A.tint(o, lambda p: (0.95, 0.72, 0.05) if math.hypot(p.x, p.y) > 4.95 and p.z > 3.0 else (0.10, 0.105, 0.11))
    A.tint(exh, lambda p: tuple(c_ * (1 - 0.55 * max(0.0, min(1.0, (-2.10 - p.y) / 0.26))) for c_ in (0.80, 0.62, 0.42)))   # bronze, sooty towards the mouth
    E = V.export(obs, scale=8.0, cats_with_color=('silver', 'blue', 'dark', 'steel', 'blade', 'light'), uv_cats=('text',))
    E['meta'] = dict(L=10.93, rotorR=5.345, H=3.34, hub=[0, 3.2, 0], tr=[-0.32, 1.98, 7.40], trR=0.93, reg=REG, fleet=FLEET, atlas=2)
    return E
