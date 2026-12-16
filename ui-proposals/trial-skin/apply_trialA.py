#!/usr/bin/env python3
"""Apply menu skin A + rhythmic hub music to a simulator HTML (source base or Chrome build).
usage: apply_trialA.py in.html out.html   (files skin.css, skin.js, imgs.json, music_new.js sit next to this script)"""
import sys, os
d = os.path.dirname(os.path.abspath(__file__)); r = lambda n: open(os.path.join(d, n), encoding='utf8').read()
s = open(sys.argv[1], encoding='utf8').read()
import re
s = re.sub(r'<style id="ui-trial-a">.*?</style>\n?', '', s, flags=re.S)           # idempotent: drop an earlier skin
s = re.sub(r'<script id="ui-trial-a-js">.*?</script>\n?', '', s, flags=re.S)
assert s.count('</body>') == 1
MUSIC = 'musKick' not in s   # 1.9.94+ already has the new music
if MUSIC:
    a = s.index('const MUS_F = n =>'); b = s.index('    function hubMusic(on)'); assert 0 < b - a < 9000
    s = s[:a] + r('music_new.js').rstrip('\n') + '\n' + s[b:]
for o, n in [] if not MUSIC else [("MUS.lp.frequency.value = 2600;", "MUS.lp.frequency.value = 9500;"), ("MUS.vol * 0.55 : 0", "MUS.vol * 0.9 : 0"),
 ("MUS.bus = ctx.createGain(); MUS.bus.gain.value = 1; MUS.bus.connect(MUS.lp); MUS.bus.connect(MUS.rev);",
  "MUS.bus = ctx.createGain(); MUS.bus.gain.value = 1; MUS.bus.connect(MUS.lp); MUS.bus.connect(MUS.rev);\n      MUS.dry = ctx.createGain(); MUS.dry.gain.value = 1; MUS.dry.connect(MUS.lp); MUS.rev.gain.value = 0.35;\n      MUS.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); { const d = MUS.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }")]:
    assert s.count(o) == 1, o; s = s.replace(o, n)
HOOK = "    const HUBLIVE = {};\n"   # hook for the live turn on the drone-select screen (skin.js reads window.__HL)
if 'window.__HL' not in s:
    assert s.count(HOOK) == 1
    s = s.replace(HOOK, HOOK + "    window.__HL = { HUBLIVE, get env() { return scene.environment; }, get tm() { return renderer.toneMapping; }, get exp() { return renderer.toneMappingExposure; }, fcS: () => (typeof fcS === 'function' ? fcS() : null) };\n")
js = r('skin.js').replace('__IMGS__', r('imgs2.json')).replace('</script', '<\\/script')
s = s.replace('</body>', '<style id="ui-trial-a">\n' + r('skin.css') + '</style>\n<script id="ui-trial-a-js">\n' + js + '\n</script>\n</body>')
open(sys.argv[2], 'w', encoding='utf8').write(s); print('ok')
