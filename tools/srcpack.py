#!/usr/bin/env python3
"""The simulator source is update/UAV_Simulator.html plus its big data blocks in update/src/*.js (GitHub refuses
files over 100 MiB, and the single file passed 94 MB). In the html each moved block is an empty marker:

    <script>/*@src src/models.js*/</script>

`assemble` puts the blocks back and gives the whole simulator in one file, byte-identical to the old single file
(older desktop apps download it, and the split/web/installer builds start from it). `pack` does the reverse.

  python3 tools/srcpack.py assemble [OUT]          -> OUT (default out/UAV_Simulator.html), prints its path
  python3 tools/srcpack.py pack FULL.html          -> rewrites update/UAV_Simulator.html + update/src/*.js from a whole file
  python3 tools/srcpack.py swap KEY FILE.glb ...   -> replace CAD GLB KEY (wherever it lives: html or src/*.js)

Patching: code edits go straight into update/UAV_Simulator.html as before. A script written for the old single
file (GLB swaps, data edits) can run on the assembled file, then `pack` it back:
  python3 tools/srcpack.py assemble /tmp/full.html && python3 your_patch.py /tmp/full.html /tmp/full.html && python3 tools/srcpack.py pack /tmp/full.html"""
import base64, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
U = os.path.join(ROOT, 'update'); HTML = os.path.join(U, 'UAV_Simulator.html')
# blocks kept outside the html: (first words of the block, file under update/)
MOVE = [('/* Real airframes', 'src/models.js'), ('/* FlyCart 100 lifting', 'src/fc100.js')]
MARK = re.compile(r'/\*@src (src/[A-Za-z0-9_.-]+\.js)\*/')

REL_URL = 'https://github.com/elguy24/PoliceUAVSimulator/releases/download/sim-html/'
def full_url(ver): return REL_URL + 'UAV_Simulator-%s.html' % ver   # where sim-html.yml puts the whole file of a version

def read(p): return open(p, encoding='utf-8', errors='surrogateescape').read()
def write(p, s):
    p = os.path.abspath(p); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', errors='surrogateescape', newline='') as f: f.write(s)

def is_packed(s): return MARK.search(s[:1]) is not None or '/*@src src/' in s

def assemble_text(s, base=U):
    """html text with markers -> whole simulator text."""
    def put(m):
        p = os.path.join(base, m.group(1))
        if not os.path.exists(p): raise SystemExit('missing ' + p + ' (named by the html)')
        return read(p)
    return re.sub(r'(?<=>)' + MARK.pattern + r'(?=</script>)', put, s)

def dist_text():
    """the whole simulator as it is distributed in one file (scripts minified, tools/minify.py)."""
    sys.path.insert(0, os.path.join(ROOT, 'tools')); import minify
    return minify.html(assemble_text(read(HTML)))

def assemble(out=None, src=HTML):
    s = read(src)
    full = assemble_text(s, os.path.dirname(os.path.abspath(src)))
    out = out or os.path.join(ROOT, 'out', 'UAV_Simulator.html'); write(out, full); return out

def pack(full_path):
    sys.path.insert(0, os.path.join(ROOT, 'tools')); import build_split
    s = read(full_path)
    if '/*@src src/' in s: raise SystemExit(full_path + ' is already packed (has /*@src*/ markers)')
    parts, last, done = [], 0, set()
    for tag, attrs, a, bs, be, z in build_split.blocks(s):
        if tag != 'script': continue
        body = s[bs:be]; hit = next((f for k, f in MOVE if body.startswith(k)), None)
        if not hit: continue
        if hit in done: raise SystemExit('two blocks for ' + hit)
        done.add(hit); write(os.path.join(U, hit), body)
        parts += [s[last:bs], '/*@src %s*/' % hit]; last = be
    parts.append(s[last:])
    miss = {f for _, f in MOVE} - done
    if miss: raise SystemExit('blocks not found: ' + ', '.join(sorted(miss)))
    packed = ''.join(parts)
    assert assemble_text(packed) == s, 'round trip differs'
    write(HTML, packed)
    print('packed: update/UAV_Simulator.html %.1f MB + %s' % (len(packed.encode('utf-8', 'surrogateescape')) / 1e6,
          ', '.join('%s %.1f MB' % (f, os.path.getsize(os.path.join(U, f)) / 1e6) for _, f in MOVE)))

def swap(pairs):
    files = [HTML] + [os.path.join(U, f) for _, f in MOVE]
    texts = {p: read(p) for p in files}
    for k, glb in pairs:
        b = base64.b64encode(open(glb, 'rb').read()).decode()
        hits = [(p, pat) for p in files for pat in ('window.CAD_GLB.%s="' % k, '"%s":"' % k) if pat in texts[p]]
        if len(hits) != 1: raise SystemExit('key %s found %d times (%s)' % (k, len(hits), hits))
        p, pat = hits[0]; t = texts[p]
        if t.count(pat) != 1: raise SystemExit('key %s not unique in %s' % (k, p))
        i = t.index(pat) + len(pat); j = t.index('"', i)
        texts[p] = t[:i] + b + t[j:]; print('swapped %s in %s: %d -> %d' % (k, os.path.relpath(p, ROOT), j - i, len(b)))
    for p in files: write(p, texts[p])

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    if a[0] == 'assemble': print(assemble(a[1] if len(a) > 1 else None))
    elif a[0] == 'dist' and len(a) == 2: write(a[1], dist_text()); print(a[1])
    elif a[0] == 'pack' and len(a) == 2: pack(a[1])
    elif a[0] == 'swap' and len(a) >= 3 and len(a) % 2 == 1: swap(list(zip(a[1::2], a[2::2])))
    else: sys.exit(__doc__)
