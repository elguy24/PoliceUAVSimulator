(function(){
const IM=__IMGS__, $=id=>document.getElementById(id), ov=$('hub-overlay');
if(!ov||$('ax'))return;
const inner=ov.querySelector(':scope>.max-w-6xl'); if(!inner)return;
let cur=null; try{cur=localStorage.getItem('ui_last_drone')}catch(e){} if(!cur||!IM[cur])cur='m30';
const ax=document.createElement('section'); ax.id='ax';
const IMG=id=>'data:image/webp;base64,'+IM[id];
ax.innerHTML='<div class="ax-bg"></div><div class="ax-top"><div class="ax-logo">סימולטור <b>מדור כטב״ם</b> · משטרת ישראל</div></div>'+
// HUB
'<div class="axs on" id="ax-h"><div class="big a"></div><div class="big b"></div><img class="ax-hero" alt=""><div class="ax-name"><p></p><h1></h1></div>'+
'<div class="ax-menu"><button class="mb act" data-a="go"><span>יציאה לטיסה</span><small>ENTER</small></button><button class="mb" data-a="mission"><span>בחירת משימה</span><small>M</small></button><button class="mb" data-a="drone"><span>בחירת רחפן</span><small>D</small></button><button class="mb" data-a="settings"><span>הגדרות</span><small>S</small></button><button class="mb ex" data-a="exit"><span>יציאה</span><small>ESC</small></button></div>'+
'<div class="ax-vs"><div data-a="mission"><label>אזור טיסה</label><b id="ax-v1"></b></div><div data-a="mission"><label>משימה</label><b id="ax-v2"></b></div><div data-a="drone"><label>רחפן</label><b id="ax-v3"></b></div></div>'+
'<button class="ax-go" data-a="go"><span>▶ טוס!</span></button></div>'+
// MISSION
'<div class="axs" id="ax-m"><div class="h2">MISSION<span>בחר משימה</span></div><button class="back" data-a="hub"><span>◀ חזרה</span></button><button class="okm" data-a="hub"><span>✓ אישור</span></button></div>'+
// DRONE
'<div class="axs" id="ax-d"><div class="h2">SELECT<span>בחר רחפן</span></div><button class="back" data-a="hub"><span>◀ חזרה</span></button><img class="ax-hero" alt="">'+
'<div class="stats"><h2></h2><div class="tag"></div><div class="desc"></div><div class="chips"></div><div class="cams"></div><button class="okb" data-a="go"><span>▶ אישור וטיסה</span></button></div><div class="tiles"></div></div>'+
// SETTINGS
'<div class="axs" id="ax-s"><div class="h2">OPTIONS<span>הגדרות</span></div><button class="back" data-a="hub"><span>◀ חזרה</span></button><div class="set"></div><div class="pv"><img alt=""><i>תצוגה מקדימה של הרחפן שנבחר</i></div></div>';
ov.insertBefore(ax,inner);
const tools=ov.querySelector('.hub-tools'); if(tools)ax.querySelector('.ax-top').appendChild(tools);
// the original mission panel moves into the mission screen (all its logic and ids stay)
const panel=ov.querySelector('.hub-panel'); if(panel)$('ax-m').appendChild(panel);
const heroes=[...ax.querySelectorAll('.ax-hero')], H=heroes[0], bigs=ax.querySelectorAll('.big'), nm=ax.querySelector('.ax-name');
function card(id){const b=ov.querySelector('[data-launch="'+id+'"]');return b&&b.closest('.hub-card')}
const T=(c,s)=>{const e=c&&c.querySelector(s);return e?e.textContent.trim():''};
function drawDrone(){
  const id=cur, c=card(id), name=T(c,'.hub-name')||id.toUpperCase(), role=T(c,'.hub-role'), tag=T(c,'.tag');
  H.src=IMG(id); H.classList.toggle('t',id!=='m30');
  nm.querySelector('h1').textContent=name; nm.querySelector('p').textContent=(role?role+' · ':'')+tag;
  const w=name.split(' '); bigs[0].textContent=w[0]||''; bigs[1].textContent=w.slice(1).join(' ');
  $('ax-v3').textContent=name;
  const d=$('ax-d'); d.querySelector('.ax-hero').src=IMG(id);
  d.querySelector('h2').textContent=name; d.querySelector('.tag').textContent=(tag||'')+(role?' · '+role:'');
  d.querySelector('.desc').textContent=T(c,'.hub-desc');
  d.querySelector('.chips').innerHTML=c?[...c.querySelectorAll('.hub-chips span')].map(s=>'<span>'+s.textContent+'</span>').join(''):'';
  d.querySelector('.cams').textContent=T(c,'.hub-cams');
  d.querySelectorAll('.tile').forEach(t=>t.classList.toggle('sel',t.dataset.id===id));
  $('ax-s').querySelector('.pv img').src=IMG(id);
}
function buildTiles(){
  const ids=[...ov.querySelectorAll('[data-launch]')].map(b=>b.dataset.launch).filter(i=>IM[i]); if(!ids.length)return false;
  $('ax-d').querySelector('.tiles').innerHTML=ids.map(i=>{const b=ov.querySelector('[data-launch="'+i+'"]');return '<div class="tile'+(b.dataset.lock==='1'?' lock':'')+'" data-id="'+i+'"><img src="'+IMG(i)+'"><span>'+(T(card(i),'.hub-name')||i)+'</span></div>'}).join('');
  return true;
}
function vals(){
  const m=ov.querySelector('.map-btn[data-map].bg-sky-500'); if(m)$('ax-v1').textContent=m.textContent.trim();
  const s=$('hub-mission'); if(s&&s.selectedOptions[0])$('ax-v2').textContent=s.selectedOptions[0].textContent.replace(/^[^\wא-ת]+/,'').trim();
}
// settings rows proxy the original buttons / slider
function buildSettings(){
  const set=ax.querySelector('#ax-s .set'), val=id=>{const e=$(id);return e?(e.textContent.split(':')[1]||'').trim():''};
  const rows=[['graphics','גרפיקה','hub-gfx','‹ פתיחה'],['env','סביבה (מזג אוויר, שעה, רוח)','hub-env','‹ פתיחה'],['sound','קול','hub-sound',val('hub-sound')],['pad','שלט / בקר','hub-pad',val('hub-pad')],['music','עוצמת מוזיקה',null,''],['user','התחברות / הרשמה','hub-user','‹'],['admin','כניסת מנהל','hub-admin','🔒']];
  set.innerHTML=rows.filter(r=>!r[2]||$(r[2])).map(r=>'<div class="srow" data-s="'+r[0]+'" data-b="'+(r[2]||'')+'"><span>'+r[1]+'</span>'+(r[0]==='music'?'<input type="range" min="0" max="1" step="0.05">':'<b>'+r[3]+'</b>')+'</div>').join('');
  const mv=$('hub-mvol'), sl=set.querySelector('input'); if(sl){ if(mv){sl.value=mv.value; sl.addEventListener('input',()=>{mv.value=sl.value; mv.dispatchEvent(new Event('input'))}); sl.addEventListener('click',e=>e.stopPropagation())} else sl.closest('.srow').remove(); }
}
function refreshSettings(){const set=ax.querySelector('#ax-s .set'); [['sound','hub-sound'],['pad','hub-pad']].forEach(([k,id])=>{const r=set.querySelector('[data-s="'+k+'"] b'),e=$(id); if(r&&e)r.textContent=(e.textContent.split(':')[1]||'').trim()})}
// navigation between screens
let view='hub';
function show(v){view=v; ax.querySelectorAll('.axs').forEach(s=>s.classList.toggle('on',s.id==={hub:'ax-h',mission:'ax-m',drone:'ax-d',settings:'ax-s'}[v]));
  if(v==='drone'||v==='settings')drawDrone(); if(v==='mission')vals();}
function go(){const b=ov.querySelector('[data-launch="'+cur+'"]')||ov.querySelector('[data-launch]'); if(b)b.click()}
const act={go,hub:()=>show('hub'),mission:()=>show('mission'),drone:()=>show('drone'),settings:()=>show('settings'),exit:()=>$('hub-exit')&&$('hub-exit').click()};
ax.addEventListener('click',e=>{
  const t=e.target.closest('[data-a]'); if(t&&act[t.dataset.a]){act[t.dataset.a]();return}
  const tile=e.target.closest('.tile'); if(tile){cur=tile.dataset.id; drawDrone();return}
  const r=e.target.closest('.srow'); if(r&&r.dataset.b){const b=$(r.dataset.b); if(b)b.click(); setTimeout(refreshSettings,90)}
});
ax.querySelectorAll('.mb').forEach(b=>b.addEventListener('mouseenter',()=>{ax.querySelectorAll('.mb').forEach(x=>x.classList.toggle('act',x===b))}));
document.addEventListener('keydown',e=>{ if(ov.classList.contains('hidden')||view==='hub')return; if(e.key!=='Escape')return;
  if([...document.querySelectorAll('[id^=modal-]')].some(m=>m.getClientRects().length>0))return; e.stopImmediatePropagation(); e.preventDefault(); show('hub')},true);
// every time the hub opens (start, back from a flight) it lands on the main screen
let wasHidden=ov.classList.contains('hidden');
new MutationObserver(()=>{const h=ov.classList.contains('hidden'); if(wasHidden&&!h){show('hub');drawDrone();vals()} wasHidden=h}).observe(ov,{attributes:true,attributeFilter:['class']});
ov.addEventListener('click',()=>setTimeout(vals,60)); ov.addEventListener('change',()=>setTimeout(vals,60));
buildSettings(); if(!buildTiles()){}
const again=()=>{buildTiles();buildSettings();drawDrone();vals()}; drawDrone(); vals(); setTimeout(again,1500); setTimeout(again,5000);
})();
