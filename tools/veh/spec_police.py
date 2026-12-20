"""Israel Police patrol car - kind 'police': Toyota Corolla Cross (2021+; joined the Israel Police patrol fleet - auto.co.il
'Toyota Corolla Cross police fleet'). Sources: Toyota Israel spec sheet: L 4460, W 1825, H 1620, wheelbase 2640 mm, tyres 225/50 R18.
Own outlines (not the Tucson's): lower bonnet, raked screen, roof falling to a raked tailgate, pointed rear quarter window,
black arch cladding, big trapezoid lower grille with a slim upper grille joining the headlamps.
Livery after the Israel Police vehicle-marking tender (mr.gov.il): white body, blue reflective lower band with a yellow line,
blue 'משטרה' on the front doors, bonnet and tailgate, 'POLICE' at the front, police emblem on the rear doors, '100' at the rear,
rear chevrons; red police plates (the sim's plate atlas); blue/red LED light bar that flashes. Exact artwork is an estimate - photos needed."""
from parts import strip, ellipse, rect, mirrorX, interior, mirrors, wipers, shark_fin
from carbuild import rounded
from spec_common import *

BLUE, YEL = (0.01, 0.05, 0.32), (0.98, 0.80, 0.05)
ROW = lambda r, u0=0.0, u1=1.0: (u0, 1 - (r + 1) / 4, u1, 1 - r / 4)   # text atlas rows: 0 'משטרה' blue, 1 'POLICE' blue, 2 'משטרה' white, 3 emblem | '100'

def body(S):
    S['side'] = [(2.17, 0.30), (2.225, 0.45), (2.23, 0.62), (2.215, 0.78), (2.17, 0.88), (2.02, 0.95), (1.60, 1.00), (1.15, 1.035), (0.92, 1.05),
                 (0.0, 1.07), (-1.0, 1.09), (-1.70, 1.10), (-2.12, 1.10), (-2.215, 1.03), (-2.23, 0.85), (-2.225, 0.60), (-2.19, 0.42), (-2.10, 0.33),
                 (-1.85, 0.30), (-1.30, 0.22), (1.0, 0.22), (1.85, 0.27)]
    S['plan'] = [(0, 2.23), (0.45, 2.21), (0.70, 2.14), (0.84, 2.00), (0.90, 1.80), (0.9125, 1.50), (0.9125, -1.55), (0.90, -1.90), (0.84, -2.13), (0.60, -2.22), (0, -2.23)]
    S['front'] = [(0, 0.17), (0.78, 0.19), (0.88, 0.30), (0.905, 0.50), (0.9125, 0.74), (0.90, 0.93), (0.86, 1.03), (0.78, 1.08), (0.55, 1.11), (0, 1.12)]
    S['g_side'] = [(1.00, 0.98), (0.97, 1.05), (0.55, 1.27), (0.15, 1.52), (-0.10, 1.585), (-0.45, 1.60), (-1.20, 1.59), (-1.60, 1.565), (-1.90, 1.50),
                   (-2.05, 1.40), (-2.14, 1.24), (-2.17, 1.10), (-2.17, 0.98)]
    S['g_plan'] = [(0, 1.02), (0.72, 1.00), (0.83, 0.68), (0.835, -1.45), (0.80, -1.92), (0.70, -2.08), (0, -2.12)]
    S['g_front'] = [(0, 0.95), (0.88, 0.95), (0.88, 1.06), (0.83, 1.18), (0.75, 1.42), (0.66, 1.545), (0.48, 1.595), (0, 1.61)]
    S['glass'] = [
        ('side', rounded([(0.82, 1.10), (0.13, 1.47), (-0.05, 1.49), (-0.22, 1.495), (-0.22, 1.11)], 0.03), 1),
        ('side', rounded([(-0.32, 1.115), (-0.32, 1.495), (-1.00, 1.485), (-1.25, 1.42), (-1.25, 1.13)], 0.03), 1),
        ('side', rounded([(-1.33, 1.14), (-1.33, 1.41), (-1.62, 1.39), (-1.92, 1.20), (-1.75, 1.15)], 0.02), 1),
        ('top', rounded([(-0.72, 0.95), (0.72, 0.95), (0.62, 0.10), (-0.62, 0.10)], 0.07), 1),
        ('front', rounded([(-0.60, 1.18), (0.60, 1.18), (0.53, 1.45), (-0.53, 1.45)], 0.05), -1)]

def spec():
    L, W, R = 4.46, 1.825, 0.3435
    S = dict(L=L, W=W, H=1.62, R=R, axles=[(1.30, R), (-1.34, R)], wheel_x=0.785, tyre_w=0.225, rim_in=18, spokes=5, rim_style='five', caliper='grey',
             step=0.013, body_tris=14000, ride=0.20, belt=1.08, crown=0.04, arch_gap=0.05)
    body(S)
    D = clad(S['axles'], R, 0.05, 0.06, 1.82, -1.88, 0.18, 0.44)[2:]
    def per_side(f):
        out = headlamp(f, [(0.50, 0.80), (0.62, 0.83), (0.86, 0.86), (0.89, 0.80), (0.80, 0.76), (0.55, 0.755)],
                       [(0.53, 0.795), (0.63, 0.822), (0.85, 0.85), (0.87, 0.805), (0.80, 0.77), (0.56, 0.766)],
                       [(0.55, 0.815), (0.63, 0.835), (0.86, 0.862), (0.865, 0.852), (0.63, 0.823), (0.56, 0.803)], [(0.70, 0.80, 0.03), (0.78, 0.81, 0.028)])
        out += [('front', f(rect(0.80, 0.44, 0.10, 0.02)), 'light', 0.0036, 1, AMBER)]
        out += [('front', f([(0.55, 1.03), (0.86, 1.04), (0.89, 0.96), (0.84, 0.92), (0.60, 0.97)]), 'light', 0.0028, -1, RED),
                ('front', f([(0.60, 1.02), (0.85, 1.028), (0.86, 1.01), (0.61, 1.005)]), 'light', 0.0038, -1, RED2),
                ('front', f(rect(0.80, 0.50, 0.10, 0.03)), 'light', 0.0034, -1, WHITE)]
        return out
    D += both(per_side)
    D += [('front', [(-0.48, 0.66), (0.48, 0.66), (0.52, 0.74), (-0.52, 0.74)], 'dark', 0.0022, 1),
          ('front', ellipse(0, 0.73, 0.07, 0.045, 24), 'rim', 0.0045, 1),
          ('front', [(-0.50, 0.27), (0.50, 0.27), (0.60, 0.555), (-0.60, 0.555)], 'dark', 0.0022, 1),   # trapezoid lower grille
          ('front', [(-0.47, 0.295), (0.47, 0.295), (0.565, 0.535), (-0.565, 0.535)], 'grey', 0.003, 1),
          *[('front', strip([(k * 0.09 - 0.04, 0.30), (k * 0.09 + 0.04, 0.53)], 0.012), 'dark', 0.0038, 1) for k in range(-6, 7)],
          *[('front', strip([(k * 0.09 + 0.04, 0.30), (k * 0.09 - 0.04, 0.53)], 0.012), 'dark', 0.0038, 1) for k in range(-6, 7)],
          *both(lambda f: [('front', f(rect(0.72, 0.36, 0.11, 0.07)), 'dark', 0.0026, 1), ('front', f(rect(0.72, 0.36, 0.07, 0.035)), 'light', 0.0036, 1, WHITE)]),
          ('front', ellipse(0, 1.08, 0.07, 0.04, 24), 'rim', 0.004, -1),
          ('front', [(-0.78, 0.24), (0.78, 0.24), (0.86, 0.46), (-0.86, 0.46)], 'dark', 0.0022, -1)]
    # livery (estimate): blue band along both sides with a yellow reflective line above, POLICE-blue bonnet edge
    D += [('side', [(2.10, 0.60), (2.10, 0.80), (-2.10, 0.80), (-2.10, 0.60)], 'livery', 0.0020, 1, BLUE),
          ('side', [(2.10, 0.815), (2.10, 0.845), (-2.10, 0.845), (-2.10, 0.815)], 'livery', 0.0020, 1, YEL),
          ('front', [(-0.90, 0.60), (0.90, 0.60), (0.90, 0.64), (-0.90, 0.64)], 'livery', 0.0019, -1, BLUE)]
    D += seams([[(0.95, 1.05), (0.94, 0.70), (0.89, 0.50)], [(-0.26, 1.10), (-0.26, 0.46)], [(-1.30, 1.12), (-1.30, 0.80), (-1.18, 0.64), (-1.09, 0.46)],
                [(0.89, 0.465), (-1.09, 0.465)]])
    D += handle(0.29, 1.02) + handle(-0.83, 1.035)
    D += [('side', [(-0.215, 1.10), (-0.215, 1.47), (-0.31, 1.47), (-0.31, 1.11)], 'dark', 0.003, 1),
          ('side', [(-1.26, 1.12), (-1.26, 1.40), (-1.34, 1.39), (-1.34, 1.13)], 'dark', 0.003, 1),
          ('side', [(2.06, 0.83), (2.16, 0.87), (2.08, 0.90), (1.95, 0.89)], 'light', 0.0036, 1, AMBER)]
    D += seams([[(-0.78, 1.02), (0.78, 1.02)], [(0.78, 1.02), (0.76, 2.06)], [(-0.78, 1.02), (-0.76, 2.06)]], 'top')
    # rear reflective chevrons (yellow / blue) on the bumper either side of the plate
    for k in range(6):
        for sx in (1, -1):
            x0 = sx * (0.32 + k * 0.095); c = YEL if k % 2 == 0 else BLUE
            D.append(('front', [(x0, 0.40), (x0 + sx * 0.08, 0.40), (x0 + sx * 0.13, 0.52), (x0 + sx * 0.05, 0.52)], 'livery', 0.0026, -1, c))
    S['decals'] = D
    S['texts'] = [(0.28, 0.955, 0.86, 0.15, 'side', 1, False, False, ROW(0)), (0.28, 0.955, 0.86, 0.15, 'side', -1, True, False, ROW(0)),
                  (-0.78, 0.955, 0.17, 0.17, 'side', 1, False, False, ROW(3, 0, 0.125)), (-0.78, 0.955, 0.17, 0.17, 'side', -1, True, False, ROW(3, 0, 0.125)),
                  (0, 1.92, 0.95, 0.19, 'top', 1, True, True, ROW(0)), (0, 1.55, 0.62, 0.11, 'top', 1, True, True, ROW(1)),
                  (0, 0.975, 0.74, 0.125, 'front', -1, False, False, ROW(0)), (0, 0.84, 0.36, 0.085, 'front', -1, False, False, ROW(3, 0.25, 1.0))]
    S['parts'] = [flares(S['axles'], R, 0.05, 0.065, 0.895, thick=0.035, out=0.03), mirrors(0.72, 1.15, 1.02, size=(0.21, 0.11, 0.14)), wipers(0.97, [-0.64, -0.02], 0.64, 0.10), lightbar(-0.30), shark_fin(-1.55)]
    S['cabin'] = dict(dash=0.64, front_seat=0.0, rear_seat=-0.90, belt=1.08, floor=0.42, y_min=-1.80, y_max=0.96, top=1.50, door_x=0.77, seat_x=0.38, shelf=None)
    S['interior'] = interior
    S['plates'] = (0.42, 0.60)
    return S
