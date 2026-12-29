#!/usr/bin/env python3
"""Pick and run the pre-release checks that fit the size of the change.
  python3 tools/precheck.py            show the plan (what changed vs origin/main, which suites)
  python3 tools/precheck.py --run      run the plan, live output, one suite at a time, hard cap per suite
  python3 tools/precheck.py --run flight hub   add suites by hand
Always: `load` (about 45 s, boots the page and fails on any page error). Everything else only when the changed lines touch
that area. A change that is only CSS / text / menu markup runs `load` and nothing else. The full set runs on GitHub after the push."""
import os, re, subprocess, sys, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# area -> (suites, regex on a changed line). First-match isn't used: every area that matches is added.
AREAS = [
 ('flight',  ['flight'],          r'stepPhysics|\bPHYS\b|\bAIR\.|stepBattery|DRONE_SPECS|updateWind|windAt|craft\.(vel|quat)|gimbalYaw|toggleRth|autoLand'),
 ('wings',   ['dfish', 'tbvtol'], r'\b(DF|TB|BB)\.|\bdfStart|\btbReset|bbDo|tbPaySet|\bVY\b'),
 ('world',   ['world'],           r'buildWorld|terrainHeight|surfaceHeight|\bRM\.|\bRG\.|isrSite|ISR_CITIES|\bGAL\b|buildPolice|BLD2|\bSITE\b'),
 ('menus',   ['hub', 'pin'],      r'hub-|ihub|#modal|accAdmin|ACCT|\bacc[A-Z]|hpick|data-launch|scn(Lib|Edit)|hubStart'),
 ('server',  ['server', 'pin'],   r'/api/|police-uav-sim|workers\.dev|daily-code|courses'),
 ('voice',   ['voice'],           r'\bVOICE\b|\bSPK\b|speechSynthesis|voxStop|MX4\.spk'),
 ('hiend',   ['hiend'],           r'renderHQ|\bHQ\.|gfx\.hq|hqComp|\bSSR|\bVC\.|\bMIR\.'),
 ('phone',   ['mobile'],          r'__MOBILE|TOUCHSPLIT|AndroidApk|touchstart'),
 ('hud',     ['hud'],             r'#p2-|#voy|\bHX1|hudEdit|HUDED'),
]
CSS = re.compile(r'^\s*([.#@\[\w:,>~* -]+\{.*\}|[\w-]+\s*:\s*[^;{}]+;|\}|/\*.*\*/)\s*$')
def git(*a): return subprocess.run(['git', *a], cwd=ROOT, capture_output=True, text=True).stdout
def changed():
    base = git('merge-base', 'HEAD', 'origin/main').strip() or 'origin/main'
    out = git('diff', '-U0', base, '--', 'update/UAV_Simulator.html', 'update/src') + git('diff', '-U0', '--', 'update/UAV_Simulator.html', 'update/src')
    return [l[1:] for l in out.splitlines() if l[:1] in '+-' and l[:3] not in ('+++', '---')]
def plan():
    lines = changed(); suites = ['load']; why = []
    code = [l for l in lines if l.strip() and not CSS.match(l)]
    if not lines: why.append('no change to the simulator source')
    elif not code: why.append('only CSS/markup-like lines changed')
    for name, ss, rx in AREAS:
        hit = sum(1 for l in code if re.search(rx, l))
        if hit:
            why.append('%s: %d changed lines' % (name, hit))
            for s in ss:
                if s not in suites: suites.append(s)
    return lines, suites, why
def main():
    args = sys.argv[1:]; run = '--run' in args; extra = [a for a in args if not a.startswith('--')]
    lines, suites, why = plan()
    for s in extra:
        if s not in suites: suites.append(s)
    print('changed lines: %d' % len(lines)); print('reasons: ' + ('; '.join(why) or 'none (boot check only)')); print('suites: ' + ' '.join(suites))
    if not run: return
    sys.stdout.flush(); bad = []
    for s in suites:
        t = time.time()
        # hard cap per suite; output streams live (never pipe to tail: a kill then prints nothing)
        try: r = subprocess.run(['node', 'e2e.js', '../update/UAV_Simulator.html', s], cwd=os.path.join(ROOT, 'tests'), timeout=int(os.environ.get('SUITE_CAP', 900)), env=dict(os.environ, E2E_LOAD_MS=os.environ.get('E2E_LOAD_MS', '40000'))).returncode
        except subprocess.TimeoutExpired: r = 'timeout'
        print('== %s: %s in %ds' % (s, 'ok' if r == 0 else 'FAILED (%s)' % r, time.time() - t), flush=True)
        if r != 0: bad.append(s); break   # stop at the first failure: fix it, then re-run only that suite
    sys.exit(1 if bad else 0)
if __name__ == '__main__': main()
