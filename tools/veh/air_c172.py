"""Cessna 172S Skyhawk - CARS_J key 'c172'.
Sources: Cessna 172S Pilot's Operating Handbook / Textron spec: length 8.28 m, span 11.00 m, height 2.72 m, wing area 16.2 m2,
root chord 1.63 m (constant to ~2.5 m out, then tapered), dihedral 1.73 deg, horizontal tail span 3.45 m, prop 1.905 m (2-blade McCauley),
main gear track 2.54 m, tyres 6.00-6. Station positions along the fuselage are measured off 3-view drawings (estimate +-5 cm)."""
import math, numpy as np, bpy
from mathutils import Vector
import vehlib as V, airlib as A
from parts import ellipse, rect

RED, GREEN, WHITE = (1.0, 0.08, 0.06), (0.1, 1.0, 0.3), (1.0, 1.0, 0.95)
FUS = [(4.02, 0.20, 1.06, 1.36, 2.2), (3.90, 0.36, 0.92, 1.48, 2.6), (3.60, 0.48, 0.82, 1.56, 3.2), (3.00, 0.52, 0.78, 1.62, 3.6),
       (2.70, 0.54, 0.76, 1.70, 3.8), (2.30, 0.56, 0.74, 1.93, 4.0), (1.80, 0.565, 0.74, 2.02, 4.2), (1.00, 0.56, 0.76, 2.02, 4.2),
       (0.30, 0.53, 0.80, 2.00, 4.0), (-0.40, 0.46, 0.87, 1.86, 3.6), (-1.40, 0.34, 0.98, 1.62, 3.0), (-2.60, 0.20, 1.12, 1.46, 2.6),
       (-3.60, 0.10, 1.22, 1.41, 2.3), (-4.14, 0.025, 1.30, 1.37, 2.0)]

def build():
    V.clear_scene(); hi = []
    fus = A.loft(FUS, 'fus', 'paint', nseg=48, nsec=90); bvh = V.bvh_of(fus)
    # cabin glazing (cut the skin under it, glass is see-through in the sim) + frames
    glass = [('side', [(2.42, 1.46), (2.30, 1.86), (1.95, 1.97), (1.28, 1.97), (1.28, 1.46)], 1),
             ('side', [(1.18, 1.47), (1.18, 1.96), (0.55, 1.93), (0.30, 1.82), (0.35, 1.50)], 1),
             ('front', [(-0.48, 1.66), (0.48, 1.66), (0.50, 1.80), (0.44, 1.95), (-0.44, 1.95), (-0.50, 1.80)], 1),
             ('top', [(-0.36, 0.28), (0.36, 0.28), (0.20, -0.62), (-0.20, -0.62)], 1)]
    from carbuild import offset_poly, ring
    for plane, poly, sg in glass:
        for s in ((1, -1) if plane == 'side' else (sg,)):
            hi += V.decal(bvh, poly, plane, 'glass', off=0.003, h=0.05, sign=s, name='glass')
            outer, holes = ring(poly, 0.02, 0.01)
            hi += V.decal(bvh, outer, plane, 'dark', off=0.002, h=0.04, sign=s, holes=holes, name='frame')
    for plane, poly, sg in glass: V.cut_under(fus, offset_poly(poly, -0.004), plane, sign=sg, both=(plane == 'side'))
    # cheat lines + registration (canvas text on UVs)
    zc = lambda y: 1.15 + (3.6 - y) / 7.5 * 0.17
    band = lambda z0, z1, ya, yb: [(y, zc(y) + z0) for y in np.linspace(ya, yb, 12)] + [(y, zc(y) + z1) for y in np.linspace(yb, ya, 12)]
    for s in (1, -1):
        hi += V.decal(bvh, band(-0.05, 0.03, 3.62, -3.95), 'side', 'stripe', off=0.0025, h=0.05, sign=s)
        hi += V.decal(bvh, band(0.06, 0.085, 3.62, -2.6), 'side', 'stripe', off=0.0025, h=0.05, sign=s)
        hi += A.text_decal(bvh, -1.90, 1.445, 0.80, 0.20, 'side', s, flip_u=(s < 0), off=0.004)   # above the cheat line, aft of the wing (as on the real aircraft)
        hi += V.decal(bvh, [(2.25, 0.84), (2.25, 1.44), (1.32, 1.44), (1.32, 0.84)][::1], 'side', 'dark', off=0.0015, h=0.05, sign=s, holes=[[(2.24, 0.85), (1.33, 0.85), (1.33, 1.43), (2.24, 1.43)]]) if False else []
    for s in (1, -1):   # door seams + cowling inlets
        for poly in ([(2.42, 0.86), (2.43, 1.46)], [(1.25, 0.86), (1.25, 1.46)], [(2.43, 0.86), (1.25, 0.86)], [(3.02, 0.80), (3.02, 1.62)]):
            from parts import strip
            hi += V.decal(bvh, strip(poly, 0.008), 'side', 'dark', off=0.0018, h=0.04, sign=s)
    for f in (lambda p: p, lambda p: (-p[0], p[1])):
        hi += V.decal(bvh, [f(p) for p in ellipse(0.24, 1.08, 0.12, 0.07)], 'front', 'dark', off=0.002, h=0.03, sign=1)
    # wings (high, strut-braced), tail
    wing = [(0.0, 2.08, 2.02, 1.63, 0.03), (2.5, 2.08, 2.02 + 2.5 * 0.0302, 1.63, 0.02), (5.42, 1.96, 2.02 + 5.42 * 0.0302, 1.14, -0.03), (5.5, 1.95, 2.02 + 5.5 * 0.0302, 1.10, -0.03)]
    wr = A.surface(wing, 'wingR', 'paint', t=0.135, camber=0.03); wl = A.mirror_obj(wr, 'wingL'); hi += [wr, wl]
    # 4X- registration also under the left wing, letters toward the leading edge (read from below)
    hi += A.text_decal(V.bvh_of(wl), -3.2, 1.30, 2.3, 0.55, 'top', -1, flip_u=True, off=0.004)
    ht = [(0.0, -3.08, 1.38, 1.18), (1.72, -3.35, 1.38, 0.76)]
    hr = A.surface(ht, 'htR', 'paint', t=0.09, camber=0.0); hi += [hr, A.mirror_obj(hr, 'htL')]
    fin = A.surface([(1.36, -2.70, 0, 1.55), (2.05, -3.30, 0, 1.08), (2.72, -3.70, 0, 0.72)], 'fin', 'paint', t=0.07, camber=0.0, vertical=True); hi.append(fin)
    # dorsal fin fillet: thin fairing rising from the cabin roof line into the fin leading edge
    dors = [(-0.55, 1.78), (-1.2, 1.66), (-2.0, 1.60), (-2.72, 1.62), (-2.78, 1.42), (-2.0, 1.42), (-1.0, 1.55), (-0.55, 1.62)]
    dorsal = A.sdf_obj((-0.08, -2.9, 1.35), (0.08, -0.4, 1.85), 0.008, lambda g: V.smax(g.view(dors, 1, 2), np.abs(g.X) - 0.035, 0.012), 'dorsal', 'paint', 700)
    hi.append(dorsal)
    # fin stripe + fin-tip beacon
    hi += [o for s in (1, -1) for o in V.decal(V.bvh_of(fin), [(-3.00, 2.18), (-2.80, 2.18), (-3.40, 2.55), (-3.62, 2.55)], 'side', 'stripe', off=0.002, h=0.05, sign=s)]
    # struts
    for sx in (1, -1):
        hi.append(A.tube([(sx * 0.50, 0.75, 0.88), (sx * 2.60, 1.50, 2.06)], 0.032, 'strut', 'paint', 8))
    # landing gear: spring-steel mains with wheel pants, nose strut with fairing
    for sx in (1, -1):
        hi.append(A.tube([(sx * 0.48, 0.55, 0.82), (sx * 0.95, 0.55, 0.45), (sx * 1.22, 0.55, 0.24)], 0.03, 'leg', 'paint', 8))
        hi.append(V.lathe([(0.0, -0.07), (0.12, -0.07), (0.20, -0.05), (0.205, 0.0), (0.20, 0.05), (0.12, 0.07), (0.0, 0.07)], 20, 'tyre', 'dark')); hi[-1].location = (sx * 1.27, 0.55, 0.2)
        hi.append(A.sdf_obj((sx * 1.27 - 0.14, 0.05, 0.02), (sx * 1.27 + 0.14, 1.05, 0.48), 0.01,
                            lambda g, sx=sx: V.smax(V.ellipsoid(g.X, g.Y, g.Z, (sx * 1.27, 0.62, 0.24), (0.11, 0.44, 0.19)), -(g.Z - 0.13), 0.01), 'pant', 'paint', 700))
    hi.append(A.tube([(0, 3.20, 0.86), (0, 3.12, 0.40), (0, 3.06, 0.20)], 0.035, 'nleg', 'steel', 8))
    hi.append(V.lathe([(0.0, -0.06), (0.10, -0.06), (0.17, -0.04), (0.175, 0.0), (0.17, 0.04), (0.10, 0.06), (0.0, 0.06)], 18, 'ntyre', 'dark')); hi[-1].location = (0, 3.06, 0.175)
    hi.append(A.sdf_obj((-0.13, 2.65, 0.05), (0.13, 3.55, 0.42), 0.01, lambda g: V.smax(V.ellipsoid(g.X, g.Y, g.Z, (0, 3.08, 0.22), (0.09, 0.36, 0.16)), -(g.Z - 0.12), 0.01), 'npant', 'paint', 500))
    # spinner + 2-blade prop (blade root -> tip pitch 40 -> 14 deg); separate 'blade' category so it can spin about the thrust line (y axis, z=1.21)
    hi.append(V.lathe([(0.0, 0.42), (0.06, 0.40), (0.12, 0.30), (0.16, 0.15), (0.17, 0.0), (0.0, 0.0)], 24, 'spinner', 'paint')); hi[-1].rotation_euler = (0, 0, math.pi / 2); hi[-1].location = (0, 4.0, 1.21)
    for sgn in (1, -1):
        secs = [(sgn * r, 4.12, 1.21, c, math.radians(90 - p) * sgn) for r, c, p in ((0.12, 0.10, 40), (0.30, 0.16, 30), (0.60, 0.15, 20), (0.85, 0.11, 15), (0.952, 0.06, 13))]
        b = A.surface(secs, 'blade', 'blade', t=0.12, camber=0.04); hi.append(b)
    # cabin interior seen through the glazing: panel, 4 seats
    def cabin(g):
        d = V.rbox(g.X, g.Y, g.Z, (0, 2.48, 1.48), (0.48, 0.10, 0.14), 0.04)
        for sx in (-0.26, 0.26):
            for y0 in (1.75, 0.95):
                d = np.minimum(d, V.rbox(g.X, g.Y, g.Z, (sx, y0, 1.02), (0.20, 0.22, 0.06), 0.04))
                d = np.minimum(d, V.rbox(g.X, g.Y, g.Z, (sx, y0 - 0.25, 1.35), (0.20, 0.05, 0.32), 0.05))
        return np.minimum(d, V.rbox(g.X, g.Y, g.Z, (0, 1.4, 0.86), (0.5, 1.2, 0.03), 0.01))
    hi.append(A.sdf_obj((-0.55, 0.2, 0.8), (0.55, 2.7, 1.9), 0.02, cabin, 'cabin', 'dark', 1600))
    # lights: wing-tip nav (red left / green right) + strobes, tail light, beacon, landing light in the left wing LE
    def lamp(c, r, col, name='lamp'):
        o = A.sdf_obj(tuple(np.array(c) - r - 0.02), tuple(np.array(c) + r + 0.02), r / 4, lambda g: V.ellipsoid(g.X, g.Y, g.Z, c, (r, r * 1.3, r)), name, 'light', 80, blur=0)
        V.set_vcol(o, col); return o
    tipz = 2.02 + 5.5 * 0.0302
    hi += [lamp((-5.52, 1.80, tipz), 0.035, RED), lamp((5.52, 1.80, tipz), 0.035, GREEN), lamp((-5.52, 1.45, tipz), 0.025, WHITE), lamp((5.52, 1.45, tipz), 0.025, WHITE),
           lamp((0, -4.16, 1.34), 0.025, WHITE), lamp((0, -3.65, 2.74), 0.04, RED), lamp((-1.4, 2.10, 2.08), 0.05, WHITE)]
    hi.append(A.tube([(0, 0.2, 2.0), (0, 0.15, 2.28)], 0.008, 'ant', 'dark', 6))
    V.decimate(fus, 9000)
    V.bake_ao([o for o in hi + [fus] if o.data.materials and o.data.materials[0].name not in ('glass', 'light', 'text')], rays=14, dist=1.2)
    E = V.export([fus] + hi, scale=8.0, cats_with_color=('paint', 'dark', 'stripe', 'steel', 'blade', 'light'), uv_cats=('text',))
    E['meta'] = dict(L=8.28, span=11.0, H=2.72, prop=[0, 1.21, -4.12])
    return E
