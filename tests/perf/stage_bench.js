// Compares the released simulator with an unreleased build (OVERLAY dir, see site_bench.js) over several maps, old and new in turn, and switches single graphics stages off in the new one.
//   node stage_bench.js <chrome> <overlay dir> <out dir>      prints one line per case; full logs in <out dir>/<n>_<name>_<old|new>/result.txt
const { spawnSync } = require('child_process'), path = require('path'), fs = require('fs');
const [, , CHROME] = process.argv, OV = path.resolve(process.argv[3]), OUT = path.resolve(process.argv[4]), BENCH = path.join(__dirname, 'site_bench.js');
const V = {
  city_rain: { MAP: 'urban', HOUR: '15', WX: 'rain', POSE: '[27,-40,25,160]', C: 'base', P: 'ssr_off,gi_off,street_off' },
  village: { MAP: 'galil', HOUR: '12', WX: 'partly', POSE: '[0,60,40,-30]', C: 'base', P: 'clouds_old,gi_off,scat_off' },
  lake: { MAP: 'airfield', HOUR: '16', WX: 'clear', POSE: '[118,150,12,0]', C: 'base', P: 'mirror_off,clouds_old' },
  mountains: { MAP: 'judea', HOUR: '12', WX: 'clear', POSE: '[0,60,60,0]', C: 'base', P: 'scat_off,gi_off' },
  city_night: { MAP: 'urban', HOUR: '21', WX: 'clear', POSE: '[27,-40,25,160]', C: 'base', P: 'gi_off' },
  desert_dust: { MAP: 'desert', HOUR: '14', WX: 'dust', POSE: '[0,60,15,0]', C: 'base', P: '' } };
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null, PLAN = (process.env.PLAN ? process.env.PLAN.split(',') : ['city_rain:old', 'city_rain:new', 'village:old', 'village:new', 'lake:old', 'lake:new', 'mountains:old', 'mountains:new', 'city_night:old', 'city_night:new', 'desert_dust:old', 'desert_dust:new', 'city_rain:new', 'city_rain:old', 'village:new', 'village:old']).filter(q => !ONLY || ONLY.includes(q.split(':')[0]));
fs.mkdirSync(OUT, { recursive: true }); let n = 0; const sum = [];
for (const q of PLAN) {
  const [k, w] = q.split(':'), v = V[k], dir = path.join(OUT, `${++n}_${k}_${w}`), env = Object.assign({}, process.env, { MAP: v.MAP, HOUR: v.HOUR, WX: v.WX, POSE: v.POSE, IDLE: process.env.IDLE || '15', PRESET: process.env.PRESET ?? '1', NOPROF: '1', CASES: w === 'new' ? v.C : 'base,base', PAIRS: w === 'new' ? v.P : '' }); delete env.OVERLAY; if (w === 'new') env.OVERLAY = OV;
  const shared = path.join(OUT, 'cache'); fs.mkdirSync(shared, { recursive: true }); fs.mkdirSync(dir, { recursive: true }); try { fs.symlinkSync(shared, path.join(dir, 'cache'), 'junction'); } catch (e) {}
  const r = spawnSync(process.execPath, [BENCH, CHROME, process.env.SRC || 'github', dir, process.env.SEC || '4'], { env, encoding: 'utf8', timeout: 300000 }), L = (r.stdout || '').split('\n').filter(l => /FPS|PAIR|GAPS|programs|TIMEOUT|ERROR|HOOK/.test(l));
  sum.push(`== ${k} ${w}`, ...L); console.log(`== ${k} ${w}\n` + L.join('\n')); fs.writeFileSync(path.join(OUT, 'summary.txt'), sum.join('\n'));
}
