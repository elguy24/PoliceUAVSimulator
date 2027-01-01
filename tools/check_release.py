#!/usr/bin/env python3
"""Check update/latest.json against the files it names (run by tools/release.py and by CI).
- html: sha256 and size of the single-file simulator (older desktop apps download this)
- app.files: every split file exists with that sha256/size, and index.html only loads files from the list
- version: higher than the previous commit's, when the commit changes latest.json (and git history is available)"""
import hashlib, json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); U = os.path.join(ROOT, 'update')
err = []
m = json.load(open(os.path.join(U, 'latest.json'), encoding='utf-8'))
vt = lambda v: tuple(int(x) for x in str(v).split('.'))
if not re.fullmatch(r'\d+\.\d+\.\d+', str(m.get('version', ''))): err.append('bad version %r' % m.get('version'))
sys.path.insert(0, os.path.join(ROOT, 'tools')); import srcpack
h = str(m.get('html', ''))
if h.startswith('https://'):   # whole file published as a release asset (sim-html.yml); check it against the assembled source
    if h != srcpack.full_url(m.get('version')): err.append('html url %s is not %s' % (h, srcpack.full_url(m.get('version'))))
    # commits released before the minified build (tools/minify.py) carry the hash of the plain assembled file
    b = srcpack.dist_text().encode('utf-8', 'surrogateescape')
    if hashlib.sha256(b).hexdigest() != m.get('sha256'): b = srcpack.assemble_text(srcpack.read(srcpack.HTML)).encode('utf-8', 'surrogateescape')
else:
    b = open(os.path.join(U, h or 'UAV_Simulator.html'), 'rb').read()
    if b'/*@src src/' in b: err.append('latest.json html points at the source html (its models live in update/src/); run the current tools/release.py, which writes the sim-html release URL')
if hashlib.sha256(b).hexdigest() != m.get('sha256'): err.append('html sha256 does not match')
if len(b) != m.get('size'): err.append('html size does not match')
app = (m.get('app') or {}).get('files') or []
if not app: err.append('no app.files (split version)')
listed = set()
for f in app:
    p = os.path.join(U, (m['app'].get('base') or 'app/'), f['p'])
    if not os.path.exists(p): err.append('missing ' + f['p']); continue
    d = open(p, 'rb').read(); listed.add(f['p'])
    if hashlib.sha256(d).hexdigest() != f['sha256'] or len(d) != f['size']: err.append('hash/size mismatch ' + f['p'])
if 'index.html' in listed:
    idx = open(os.path.join(U, 'app', 'index.html'), encoding='utf-8').read()
    for ref in re.findall(r'(?:src|href)="(f/[^"]+)"', idx):
        if ref not in listed: err.append('index.html loads unlisted ' + ref)
    for ref in re.findall(r'"(f/[^"]+)"', (re.search(r'window\.LAZY=(\{[^}]*\})', idx) or [''])[0]):
        if ref not in listed: err.append('index.html loads later the unlisted ' + ref)
    extra = set(os.listdir(os.path.join(U, 'app', 'f'))) - {p[2:] for p in listed if p.startswith('f/')}
    if extra: err.append('stale files in update/app/f: ' + ', '.join(sorted(extra)))
try:
    prev = json.loads(subprocess.run(['git', 'show', 'HEAD~1:update/latest.json'], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    head = json.loads(subprocess.run(['git', 'show', 'HEAD:update/latest.json'], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    # only a commit that changes latest.json must raise the version
    if head != prev and head.get('version') == m.get('version') and vt(m['version']) <= vt(prev['version']): err.append('version %s is not above the previous %s' % (m['version'], prev['version']))
except Exception:
    pass   # shallow clone without the previous commit
print('\n'.join(err) or 'latest.json OK: %s, %d split files' % (m.get('version'), len(app)))
sys.exit(1 if err else 0)
