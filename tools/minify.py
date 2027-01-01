#!/usr/bin/env python3
"""Minify + rename the simulator's scripts for distribution. The readable source stays in update/UAV_Simulator.html + update/src/.

Used by build_split.py (desktop, Android, web copy, BlueBird edition) and srcpack.dist_text (single file for old desktop apps).
terser is pinned in tools/package-lock.json, because latest.json hashes depend on its exact output. A failure stops the build:
readable code must never ship unnoticed. This makes the code hard to read; it is not encryption."""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile
T = os.path.dirname(os.path.abspath(__file__))
BIN = os.path.join(T, 'node_modules', 'terser', 'bin', 'terser')
# lazyURL stays by name: build_split.py / build_web.py look for it in the built app block. Quotes stay as written for the same reason.
ARGS = ['--compress', '--mangle', 'reserved=[lazyURL]', '--format', 'quote_style=3']
DATA = ('/* Real airframes', '/* FlyCart 100 lifting')   # 110 MB of base64 models, no logic; build_web.py cuts them by their text
SKIP_TYPE = re.compile(r'type\s*=\s*["\']?(module|importmap|application/|text/template|x-shader)', re.I)

def _terser():
    want = json.load(open(os.path.join(T, 'package.json')))['dependencies']['terser']
    p = os.path.join(T, 'node_modules', 'terser', 'package.json')
    if not os.path.exists(p) or json.load(open(p))['version'] != want:
        r = subprocess.run(['npm', 'ci', '--no-audit', '--no-fund', '--ignore-scripts'], cwd=T, capture_output=True, text=True)
        if r.returncode: sys.exit('could not install terser %s (needed to build a release):\n%s' % (want, r.stderr[-1500:]))
    return want

def js(src):
    """minified text of one classic script; unchanged for the model data blocks."""
    if not src.strip() or src.lstrip().startswith(DATA): return src
    key = hashlib.sha256((_terser() + ' '.join(ARGS) + '\0' + src).encode('utf-8', 'surrogateescape')).hexdigest()
    cache = os.path.join(tempfile.gettempdir(), 'uavsim-minify-%d' % os.getuid() if hasattr(os, 'getuid') else 'uavsim-minify'); os.makedirs(cache, mode=0o700, exist_ok=True)
    hit = os.path.join(cache, key)
    if os.path.exists(hit): return open(hit, encoding='utf-8', newline='').read()
    d = tempfile.mkdtemp(prefix='uavmin_')
    try:
        a, b = os.path.join(d, 'a.js'), os.path.join(d, 'b.js')
        open(a, 'w', encoding='utf-8', newline='').write(src)
        r = subprocess.run(['node', '--max-old-space-size=6144', BIN, a, *ARGS, '-o', b], capture_output=True, text=True)
        if r.returncode or not os.path.exists(b) or not os.path.getsize(b): sys.exit('minify failed on the script starting %r:\n%s' % (src[:80], r.stderr[-1500:]))
        out = open(b, encoding='utf-8', newline='').read()
        if re.search(r'</script|<!--', out, re.I) and not re.search(r'</script|<!--', src, re.I): sys.exit('minify produced markup inside a script')
        tmp = hit + '.%d' % os.getpid(); open(tmp, 'w', encoding='utf-8', newline='').write(out); os.replace(tmp, hit)
        return out
    finally: shutil.rmtree(d, ignore_errors=True)

def wants(tag, attrs): return tag == 'script' and not re.search(r'\bsrc\s*=', attrs, re.I) and not SKIP_TYPE.search(attrs)

def html(s):
    """whole page with every inline script minified."""
    import build_split
    parts, last = [], 0
    for tag, attrs, a, bs, be, z in build_split.blocks(s):
        if wants(tag, attrs): parts += [s[last:bs], js(s[bs:be])]; last = be
    return ''.join(parts) + s[last:]
