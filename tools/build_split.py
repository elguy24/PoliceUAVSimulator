#!/usr/bin/env python3
"""Split update/UAV_Simulator.html (the whole simulator in one file) into update/app/:
index.html (small) + f/<name>.<hash>.js|css for every large inline <script>/<style> block.

Desktop app 1.10+ downloads only the files whose hash changed, so a normal update is a few MB
instead of ~70 MB. Older desktop apps keep downloading the single file (latest.json "html").
The split page runs exactly the same code: classic <script src> keeps order and blocks the parser
just like the inline block did. The heavy model blocks (LAZY) are not loaded by index.html: the simulator's own
loaders fetch them right after the menu is up, under the names in window.LAZY. Usage: tools/build_split.py [html] [outdir] -> prints JSON file list."""
import hashlib, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

MIN = 40_000          # blocks smaller than this stay inline
NAMES = [             # first ~200 chars of a block -> readable file name
    ('Three.js Authors', 'three'), ('vehicles:', 'cars'), ('GLTFLoader', 'gltf'), ("font-family: 'Heebo'", 'fonts'),
    ('window.TEXDATA', 'textures'), ('Real airframes', 'models'), ('FlyCart 100 lifting', 'fc100'), ('People for the Police', 'people'),
    ('Animated animals', 'animals'), ('VOICE1: ready', 'voice'), ('gunshot', 'gunsfx'), ('Event site data', 'sites'), ('Asset pack city', 'assets_city'), ('Asset pack nature', 'assets_nature'), ('function hyp(', 'app'), ('const IM=', 'hubart'), ('box-sizing: border-box', 'ui'), ('BOOTFLEET1', 'bootart'),
]

# split-file name -> the name the simulator's lazy loader asks for (lazyURL in the app block); build_web.py uses the same table
LAZY = {'models': 'models.js', 'fc100': 'models2.js', 'people': 'people.js', 'animals': 'animals.js'}

def blocks(s):
    """(tag, attrs, start, body_start, body_end, end) for each <script>/<style>, using the HTML tokenizer's raw-text rule."""
    pat, pos = re.compile(r'<(script|style)\b([^>]*)>', re.I), 0
    while True:
        m = pat.search(s, pos)
        if not m: return
        tag = m.group(1).lower(); e = s.find('</' + tag, m.end())
        while e != -1 and s[e + len(tag) + 2] not in ' \t\n\r\f/>': e = s.find('</' + tag, e + 1)
        if e == -1: raise SystemExit('unclosed <%s> at %d' % (tag, m.start()))
        close = s.find('>', e) + 1
        yield tag, m.group(2), m.start(), m.end(), e, close
        pos = close

def build(src, out, lazy=True):
    s = open(src, encoding='utf-8').read()
    if '/*@src src/' in s:   # source html whose big data blocks live in update/src/ (tools/srcpack.py)
        import srcpack; s = srcpack.assemble_text(s, os.path.dirname(os.path.abspath(src)))
    fdir = os.path.join(out, 'f'); os.makedirs(fdir, exist_ok=True)
    import minify
    parts, last, files, used, later = [], 0, [], set(), {}
    for tag, attrs, a, bs, be, z in blocks(s):
        body = s[bs:be]
        if tag == 'script' and re.search(r'\bsrc\s*=', attrs, re.I): continue
        if len(body) < MIN:
            if minify.wants(tag, attrs): parts += [s[last:bs], minify.js(body)]; last = be   # small script: stays inline, minified
            continue
        if tag == 'script' and re.search(r'type\s*=\s*["\']?(module|importmap|application/json|text/template)', attrs, re.I):
            continue
        head = body[:300]; name = next((n for k, n in NAMES if k in head), tag)
        if minify.wants(tag, attrs): body = minify.js(body)
        data = ('@charset "utf-8";\n' + body if tag == 'style' else body).encode('utf-8')
        h = hashlib.sha256(data).hexdigest(); fn = '%s.%s.%s' % (name, h[:10], 'css' if tag == 'style' else 'js')
        assert fn not in used, fn; used.add(fn)
        open(os.path.join(fdir, fn), 'wb').write(data)
        a2 = re.sub(r'\s+', ' ', attrs).strip()
        repl = ('<link rel="stylesheet" href="f/%s"%s>' % (fn, (' ' + a2) if a2 else '')) if tag == 'style' else \
               ('<script src="f/%s" charset="utf-8"%s></script>' % (fn, (' ' + a2) if a2 else ''))
        if lazy and tag == 'script' and name in LAZY: later[LAZY[name]] = 'f/' + fn; repl = ''
        parts.append(s[last:a]); parts.append(repl); last = z
    parts.append(s[last:])
    idx = ''.join(parts)
    if later: assert 'function lazyURL(' in idx + ''.join(open(os.path.join(fdir, f), encoding='utf-8').read() for f in used if f.startswith('app.')), 'the app block has no lazyURL()'
    head = '<head>\n<meta charset="utf-8">' + ('\n<script>window.LAZY=%s;</script>' % json.dumps(later, separators=(',', ':')) if later else '')
    idx, n = re.subn(r'<head>', lambda _: head, idx, count=1, flags=re.I)
    assert n == 1, 'no <head>'
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(idx)
    keep = set(used)
    for fn in os.listdir(fdir):          # files of older builds are no longer served
        if fn not in keep: os.remove(os.path.join(fdir, fn))
    for p in ['index.html'] + ['f/' + f for f in sorted(used)]:
        b = open(os.path.join(out, p), 'rb').read()
        files.append({'p': p, 'sha256': hashlib.sha256(b).hexdigest(), 'size': len(b)})
    return files

if __name__ == '__main__':
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'update', 'UAV_Simulator.html')
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, 'update', 'app')
    print(json.dumps(build(src, out), indent=1))
