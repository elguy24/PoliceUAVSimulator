#!/usr/bin/env python3
"""Build the web copy of the simulator (the public claude.ai artifact) from update/UAV_Simulator.html.

Usage: python3 tools/build_web.py [--src update/UAV_Simulator.html] [--out out/web]

Same split as the desktop's update/app/ (tools/build_split.py: index.html + f/<name>.<hash>.js|css), then:
 - the heavy asset blocks (airframes, people, animals, gunshots, CC0 asset packs) are not loaded by index.html but on demand
   by the simulator's own loaders, which look the hashed file name up in window.LAZY (injected here);
 - models.js is cut in three (CUT: from the FC100 transport airframe on goes to models3.js, from the Autel Alpha on to models4.js) so no part nears the 32 MiB file limit;
 - index.html gets <meta name="sim-version">, <meta name="claude:search">, and the folder gets version.json {version, commit}
   and manifest.json [{path, sha256, size}] (the shape list_files returns, so a session can diff the two directly);
 - checks: every path relative, no script/style from another host (nothing on the network is needed to boot),
   every file <= 32 MiB (index.html <= 16 MiB), and prints the room left and the publish batches (<= 60 MiB each).
Electron (window.desktopApp), the Android app and the section server are optional in the page itself: under the artifact's
CSP their calls fail and the simulator stays in local mode. The output is derived from the commit: it is not committed (out/ is ignored)."""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_split, srcpack

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MiB = 1 << 20
FILE_MAX, PAGE_MAX, BATCH_MAX = 32 * MiB, 16 * MiB, 60 * MiB
# split-file name -> the name the simulator's lazy loader asks for (lazyURL in the app block)
LAZY = {'models': 'models.js', 'fc100': 'models2.js', 'people': 'people.js', 'animals': 'animals.js', 'gunsfx': 'gunsfx.js',
        'assets_city': 'assets_city.js', 'assets_nature': 'assets_nature.js'}
# lazy files cut in two here (32 MiB artifact limit): (lazy name, marker where the second file starts, its lazy name, its file prefix).
# The simulator's cadLoad() asks for the second file only when what it holds is not there yet (window.CAD_GLB.fc100).
CUT = [('models.js', '\n\nwindow.CAD_GLB.fc100="', 'models3.js', 'models3'),
       ('models3.js', '\n\nwindow.CAD_GLB.alpha="', 'models4.js', 'models4')]
SEARCH = ('A 3D police drone flight simulator in Hebrew: pick a DJI drone and a map (city, desert, valley airfield, mountains, '
          'a map of Israel) and fly search, surveillance and rescue missions with a live camera view, thermal imaging and an on-screen HUD. '
          'It looks like a dark game hub with drone cards, then a full-screen 3D world. Also called a UAV or quadcopter training simulator.')

def sha(b): return hashlib.sha256(b).hexdigest()

def version_info(src):
    v, commit = '0.0.0', ''
    try:
        m = json.load(open(os.path.join(ROOT, 'update', 'latest.json'), encoding='utf-8'))
        v = m['version']
        if os.path.abspath(src) == os.path.join(ROOT, 'update', 'UAV_Simulator.html') and sha(srcpack.assemble_text(srcpack.read(src)).encode('utf-8', 'surrogateescape')) != m.get('sha256'):
            v += '+dev'; print('warning: the html differs from the released one (latest.json); version marked', v)
    except Exception as e: print('warning: no update/latest.json:', e)
    try: commit = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    except Exception: pass
    return v, commit

def build(src, out):
    ver, commit = version_info(src)
    tmp = tempfile.mkdtemp(prefix='uav_web_')
    try:
        build_split.build(src, tmp)
        idx = open(os.path.join(tmp, 'index.html'), encoding='utf-8').read()
        lazy, gone = {}, []
        for m in re.finditer(r'<script src="(f/([a-z0-9_]+)\.[0-9a-f]{10}\.js)" charset="utf-8"></script>\n?', idx):
            if m.group(2) in LAZY: lazy[LAZY[m.group(2)]] = m.group(1); gone.append(m.group(0))
        miss = sorted(set(LAZY.values()) - set(lazy))
        if miss: sys.exit('lazy blocks not found in the split build: ' + ', '.join(miss))
        for g in gone: idx = idx.replace(g, '', 1)
        app = open(os.path.join(tmp, 'f', next(f for f in os.listdir(os.path.join(tmp, 'f')) if f.startswith('app.'))), encoding='utf-8').read()
        if 'function lazyURL(' not in app:
            sys.exit('the app block has no lazyURL(): the lazy files would be asked for under their plain names')
        for name, mark, name2, pre in CUT:
            if "lazyURL('%s')" % name2 not in app: print('warning: the app block does not load %s: %s is not cut' % (name2, name)); continue
            p = os.path.join(tmp, lazy[name]); t = open(p, encoding='utf-8').read(); i = t.find(mark)
            if i < 0: print('warning: %s has no %r: not cut' % (name, mark.strip())); continue
            os.remove(p)
            for nm, pf, body in ((name, os.path.basename(lazy[name]).split('.')[0], t[:i] + '\n'), (name2, pre, '/* cut out of %s by tools/build_web.py (artifact files are limited to 32 MiB) */\n%s' % (name, t[i:].lstrip('\n')))):
                b = body.encode('utf-8'); fn = 'f/%s.%s.js' % (pf, sha(b)[:10]); open(os.path.join(tmp, fn), 'wb').write(b); lazy[nm] = fn
        head = '<meta charset="utf-8">\n<meta name="sim-version" content="%s">\n<script>window.LAZY=%s;window.WEB_BUILD=true;</script>' % (ver, json.dumps(lazy, separators=(',', ':')))
        idx, n = re.subn(r'<meta charset="utf-8">', lambda _: head, idx, count=1); assert n == 1
        idx, n = re.subn(r'(<title>[^<]*</title>)', lambda m: m.group(1) + '\n<meta name="claude:search" content="%s">' % SEARCH, idx, count=1); assert n == 1, 'no <title>'
        if not idx.lstrip().lower().startswith('<!doctype html>'): sys.exit('index.html does not start with <!DOCTYPE html>')
        # every script / stylesheet / image the page loads must be one of its own files, by relative path
        bad = [u for u in re.findall(r'<(?:script|img|link|source|audio|video)\b[^>]*?\b(?:src|href)="([^"]*)"', idx)
               if re.match(r'(?:[a-z]+:)?//|/', u, re.I) and not u.startswith(('data:', 'blob:'))]
        if bad: sys.exit('index.html loads from outside the folder: ' + ', '.join(bad[:5]))
        for u in re.findall(r'(?:src|href)="(f/[^"]+)"', idx) + list(lazy.values()):
            if not os.path.exists(os.path.join(tmp, u)): sys.exit('missing ' + u)
        open(os.path.join(tmp, 'index.html'), 'w', encoding='utf-8').write(idx)
        # write out/web fresh (old hashed names would otherwise linger)
        if os.path.isdir(out): shutil.rmtree(out)
        os.makedirs(os.path.join(out, 'f'))
        for f in os.listdir(os.path.join(tmp, 'f')): shutil.copyfile(os.path.join(tmp, 'f', f), os.path.join(out, 'f', f))
        shutil.copyfile(os.path.join(tmp, 'index.html'), os.path.join(out, 'index.html'))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    open(os.path.join(out, 'version.json'), 'w', encoding='utf-8').write(json.dumps({'version': ver, 'commit': commit}, indent=1) + '\n')
    files = ['index.html'] + ['f/' + f for f in sorted(os.listdir(os.path.join(out, 'f')))] + ['version.json']
    man = []
    for p in files:
        b = open(os.path.join(out, p), 'rb').read(); man.append({'path': p, 'sha256': sha(b), 'size': len(b)})
    open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8').write(json.dumps(man, indent=1) + '\n')
    # limits
    err, total = [], 0
    for e in man:
        lim = PAGE_MAX if e['path'] == 'index.html' else FILE_MAX; total += e['size']
        if e['size'] > lim: err.append('%s is %.2f MiB, over the %d MiB limit' % (e['path'], e['size'] / MiB, lim // MiB))
        elif lim - e['size'] < 4 * MiB: print('warning: %s is %.2f MiB: only %.2f MiB left under the %d MiB limit (split it before it grows past)' % (e['path'], e['size'] / MiB, (lim - e['size']) / MiB, lim // MiB))
        if e['path'].endswith(('.js', '.css', '.html')):
            nd = len(set(re.findall(rb'data:[a-z]+/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]{0,64}', open(os.path.join(out, e['path']), 'rb').read())))
            if nd > 200: print('warning: %s embeds %d data: URIs (the artifact review refuses files with several hundred)' % (e['path'], nd))
    if err: sys.exit('\n'.join(err))
    # publish batches: version.json last, so a half-finished publish never claims the new version
    body = sorted([e for e in man if e['path'] != 'version.json'], key=lambda e: -e['size']); batches = []
    for e in body:
        for bt in batches:
            if sum(x['size'] for x in bt) + e['size'] <= BATCH_MAX: bt.append(e); break
        else: batches.append([e])
    batches[-1].append(next(e for e in man if e['path'] == 'version.json'))
    big = max(man, key=lambda e: e['size'])
    print('web build %s (%s) -> %s: %d files, %.1f MiB; largest %s %.2f MiB (%.2f MiB left under 32 MiB); eager on first load %.1f MiB'
          % (ver, commit[:7], out, len(man), total / MiB, big['path'], big['size'] / MiB, (FILE_MAX - big['size']) / MiB,
             (total - sum(e['size'] for e in man if e['path'] in lazy.values())) / MiB))
    for i, bt in enumerate(batches, 1): print('  publish batch %d (%.1f MiB): %s' % (i, sum(e['size'] for e in bt) / MiB, ' '.join(e['path'] for e in bt)))
    return man

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--src', default=os.path.join(ROOT, 'update', 'UAV_Simulator.html'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'out', 'web'))
    a = ap.parse_args(); build(a.src, os.path.abspath(a.out))
