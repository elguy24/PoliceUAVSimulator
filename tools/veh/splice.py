"""Put the rebuilt models (out/<kind>.json) into window.CARS_J inside update/UAV_Simulator.html, replacing the same keys,
and write out/cars.js (the same object for the claude.ai artifact copy).
usage: python3 tools/veh/splice.py [kinds...]   (default: every out/*.json)"""
import json, os, sys, glob
ROOT = os.path.join(os.path.dirname(__file__), '..', '..'); HTML = os.path.join(ROOT, 'update', 'UAV_Simulator.html'); OUT = os.path.join(ROOT, 'out')
kinds = sys.argv[1:] or sorted(os.path.basename(p)[:-5] for p in glob.glob(os.path.join(OUT, '*.json')))
src = open(HTML, encoding='utf-8').read()
a = src.index('window.CARS_J='); b = src.index('\n', a)
line = src[a:b]; body = line[len('window.CARS_J='):].rstrip().rstrip(';')
J = json.loads(body)
for k in kinds:
    print('replaced' if k in J else 'added', k)
    J[k] = json.load(open(os.path.join(OUT, k + '.json')))
new = 'window.CARS_J=' + json.dumps(J, separators=(',', ':')) + (';' if line.rstrip().endswith(';') else '')
open(HTML, 'w', encoding='utf-8').write(src[:a] + new + src[b:])
open(os.path.join(OUT, 'cars.js'), 'w', encoding='utf-8').write(new + '\n')
print('CARS_J bytes', len(line), '->', len(new), 'keys', list(J))
