#!/usr/bin/env python3
"""Release the simulator: python3 tools/release.py "what changed" [--installer] [--no-push]

Safe when several people (or Claude sessions) release in parallel:
 1. takes the newest GitHub main first and puts your edit of update/UAV_Simulator.html on top (git rebase);
 2. the version is always the newest published version + 1, never typed by hand;
 3. builds the split files (update/app), writes latest.json and checks it (tools/check_release.py);
 4. pushes; if someone released in between, it starts again from step 1 (up to 4 times). Never force-pushes.
--installer also rebuilds download/PoliceUAVSimulator-Setup.exe (only needed when desktop/ changed)."""
import json, os, subprocess, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TRAILER = os.environ.get('RELEASE_TRAILER', '')
def git(*a, check=True): return subprocess.run(['git', *a], cwd=ROOT, check=check, capture_output=True, text=True)
def sh(*a): subprocess.run(list(a), cwd=ROOT, check=True)
def bump(v): x = [int(n) for n in v.split('.')]; x[-1] += 1; return '.'.join(map(str, x))

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; flags = {a for a in sys.argv[1:] if a.startswith('--')}
    if not args: sys.exit(__doc__)
    notes = args[0]
    if git('rev-parse', '--abbrev-ref', 'HEAD').stdout.strip() != 'main': sys.exit('release from the main branch')
    for attempt in range(4):
        # 1. newest main + my change on top
        git('checkout', '--', 'update/latest.json', check=False); git('checkout', '--', 'update/app', check=False); git('clean', '-fdq', 'update/app', check=False)
        dirty = bool(git('status', '--porcelain').stdout.strip())
        if dirty: git('stash', 'push', '--include-untracked', '-m', 'release')
        git('fetch', '--depth=20', 'origin', 'main')
        r = git('rebase', 'origin/main', check=False)
        if r.returncode: git('rebase', '--abort', check=False); sys.exit('your commits conflict with the newest main; merge by hand:\n' + r.stdout + r.stderr)
        if dirty:
            r = git('stash', 'pop', check=False)
            if r.returncode: sys.exit('your edit conflicts with a newer release (both changed the same lines). Resolve update/UAV_Simulator.html, then run again.\n' + r.stdout)
        # 2. version
        cur = json.load(open(os.path.join(ROOT, 'update', 'latest.json'), encoding='utf-8'))
        ver = bump(cur['version'])
        # 3. build + check
        files = json.loads(subprocess.run([sys.executable, 'tools/build_split.py'], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
        import hashlib
        # the whole simulator in one file (update/UAV_Simulator.html + update/src/*.js) for older desktop apps: too big for the
        # repo (GitHub's 100 MiB file limit), so .github/workflows/sim-html.yml uploads it to the "sim-html" release after the push
        sys.path.insert(0, os.path.join(ROOT, 'tools')); import srcpack
        html = srcpack.assemble_text(srcpack.read(srcpack.HTML)).encode('utf-8', 'surrogateescape')
        m = {'version': ver, 'html': srcpack.full_url(ver), 'sha256': hashlib.sha256(html).hexdigest(), 'size': len(html), 'notes': notes, 'app': {'base': 'app/', 'files': files}}
        open(os.path.join(ROOT, 'update', 'latest.json'), 'w', encoding='utf-8').write(json.dumps(m, ensure_ascii=False, indent=1) + '\n')
        if '--installer' in flags: sh('bash', 'tools/build_installer.sh')
        sh(sys.executable, 'tools/check_release.py')
        git('add', '-A', *[p for p in ('update', 'tools', 'tests', 'desktop', 'download', '.github', 'CLAUDE.md', 'README.md') if os.path.exists(os.path.join(ROOT, p))], check=False)   # a missing path (download/ moved to GitHub Releases) would make git add stage nothing
        msg = 'Simulator %s: %s' % (ver, notes) + ('\n\n' + TRAILER if TRAILER else '')
        git('commit', '-q', '-m', msg)
        if '--no-push' in flags: print('committed', ver, '(not pushed)'); return
        # 4. push; on a race start again
        r = git('push', 'origin', 'HEAD:main', check=False)
        if r.returncode == 0: print('released', ver); return
        if 'rejected' not in r.stderr and 'fetch first' not in r.stderr:
            time.sleep(4 * (attempt + 1)); r = git('push', 'origin', 'HEAD:main', check=False)
            if r.returncode == 0: print('released', ver); return
        print('someone released first; trying again on top of theirs'); git('reset', '-q', '--mixed', 'HEAD~1')
    sys.exit('could not release after 4 attempts')

if __name__ == '__main__': main()
