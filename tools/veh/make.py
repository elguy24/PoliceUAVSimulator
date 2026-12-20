"""Build vehicle models and write their CARS_J entries.
usage: bvenv/bin/python make.py <kind> [<kind> ...]   -> out/<kind>.json
Kinds: car hatch suv pickup police (cars), h125, c172, b738 (aircraft)."""
import sys, os, json, time, importlib
sys.path.insert(0, os.path.dirname(__file__))
import vehlib as V, carbuild as C

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'out')
CAR_SPECS = {'car': 'spec_corolla', 'hatch': 'spec_i20', 'suv': 'spec_tucson', 'pickup': 'spec_hilux', 'police': 'spec_police'}
AO_CATS = ('paint', 'dark', 'rim', 'grey', 'livery')

def build_car(kind):
    S = importlib.import_module(CAR_SPECS[kind]).spec()
    t = time.time(); hi, bvh = C.build(S)
    print(kind, 'built', round(time.time() - t, 1), 's'); t = time.time()
    V.bake_ao([o for o in hi if o.data.materials and o.data.materials[0].name != 'glass'], rays=S.get('ao_rays', 18), dist=0.8)
    # the decimated body has large flat triangles: one occluded vertex (next to an arch flare) would shade a whole door grey,
    # so above the sill the body's AO is clamped (wheel wells and underside keep the full effect)
    body = hi[0]; ca = body.data.color_attributes.get('ao')
    for i, v in enumerate(body.data.vertices):
        if v.co.z > 0.30 and v.normal.z > -0.3:
            a = max(ca.data[i].color[0], 0.80); ca.data[i].color = (a, a, a, 1)
    print(kind, 'ao', round(time.time() - t, 1), 's')
    E = V.export(hi, cats_with_color=AO_CATS + ('light',), uv_cats=('text',))
    lo = C.build_lo(S, bvh)
    V.bake_ao([o for o in lo if o.data.materials and o.data.materials[0].name in ('paint', 'dark')], rays=10, dist=0.8)
    E['lo'] = V.export(lo, cats_with_color=AO_CATS + ('light',))
    pf, pr = C.plate_pos(bvh, *S['plates'])
    E['meta'] = dict(L=S['L'], W=S['W'], R=S['R'], roof=S['H'], ride=S.get('ride', 0.19), belt=S.get('belt', 0.96), pf=pf, pr=pr)
    for k, v in S.get('meta_extra', {}).items(): E['meta'][k] = v
    return E

def main():
    os.makedirs(OUT, exist_ok=True)
    for kind in sys.argv[1:]:
        if kind in CAR_SPECS: E = build_car(kind)
        else: E = importlib.import_module('air_' + kind).build()
        json.dump(E, open(os.path.join(OUT, kind + '.json'), 'w'), separators=(',', ':'))
        print(kind, 'tris hi', V.tri_count(E), 'lo', V.tri_count(E['lo']) if 'lo' in E else '-', 'bytes', os.path.getsize(os.path.join(OUT, kind + '.json')))
if __name__ == '__main__': main()
