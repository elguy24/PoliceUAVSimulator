(function(){
const IM=__IMGS__, $=id=>document.getElementById(id), ov=$('hub-overlay');
if(!ov||$('ax'))return;
const inner=ov.querySelector(':scope>.max-w-6xl'); if(!inner)return;
let cur=null; try{cur=localStorage.getItem('ui_last_drone')}catch(e){} if(!cur||!IM.front[cur])cur='m30';
const ax=document.createElement('section'); ax.id='ax';
const KV=id=>{const k=document.querySelector('[data-kit="'+id+'"]'); return k&&!k.checked&&IM.front[id+'_nk']?id+'_nk':id}, IMG=id=>'data:image/webp;base64,'+IM.front[KV(id)], TQ=id=>'data:image/webp;base64,'+IM.tq[KV(id)];
ax.innerHTML='<div class="ax-bg"></div><div class="ax-top"><div class="ax-logo">סימולטור <b>מדור כטב״ם</b> · משטרת ישראל</div></div>'+
// HUB
'<div class="axs on" id="ax-h"><div class="big a"></div><div class="big b"></div><img class="ax-hero" alt=""><div class="ax-name"><p></p><h1></h1></div>'+
'<div class="ax-menu"><button class="mb act" data-a="go"><span>יציאה לטיסה</span><i class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4l12 8-12 8z" fill="currentColor" stroke="none"/></svg></i></button><button class="mb" data-a="mission"><span>בחירת משימה</span><i class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4"/></svg></i></button><button class="mb" data-a="drone"><span>בחירת רחפן</span><i class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="5" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><path d="M7.5 7.5l3 3M16.5 7.5l-3 3M7.5 16.5l3-3M16.5 16.5l-3-3"/><rect x="10" y="10" width="4" height="4" rx="1"/></svg></i></button><button class="mb" data-a="settings"><span>הגדרות</span><i class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></i></button><button class="mb ex" data-a="exit"><span>יציאה</span><i class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><path d="M12 2v10"/></svg></i></button></div>'+
'<div class="ax-vs"><div data-a="mission"><label>אזור טיסה</label><b id="ax-v1"></b></div><div data-a="mission"><label>משימה</label><b id="ax-v2"></b></div><div data-a="drone"><label>רחפן</label><b id="ax-v3"></b></div></div>'+
'<button class="ax-go" data-a="go"><span>▶ טוס!</span></button></div>'+
// MISSION
'<div class="axs" id="ax-m"><div class="h2">MISSION<span>בחר משימה</span></div><div class="mgrid"></div><div class="h2 h2s">MAP<span>אזור טיסה</span></div><div class="mmap"></div>'+
'<div class="brief"><h4>תדריך</h4><b class="bt"></b><p class="bd"></p><div class="bl"></div><div class="bx"></div></div><button class="back bk2" data-a="hub"><span>◀ חזרה</span></button><button class="okm" data-a="hub"><span>✓ אישור</span></button></div>'+
// DRONE
'<div class="axs" id="ax-d"><div class="h2">SELECT<span>בחר רחפן</span></div><button class="back" data-a="hub"><span>◀ חזרה</span></button><div class="big a"></div><div class="big b"></div><img class="ax-hero" alt="">'+
'<div class="stats"><h2></h2><div class="tag"></div><div class="desc"></div><div class="chips"></div><div class="cams"></div><div class="kit"></div><button class="okb" data-a="go"><span>▶ אישור וטיסה</span></button></div><div class="tiles"></div></div>'+
// SETTINGS
'<div class="axs" id="ax-s"><div class="h2">OPTIONS<span>הגדרות</span></div><button class="back" data-a="hub"><span>◀ חזרה</span></button><div class="set"></div><div class="pv"><img alt=""><i>תצוגה מקדימה של הרחפן שנבחר</i></div></div>';
ov.insertBefore(ax,inner);
const tools=ov.querySelector('.hub-tools'); if(tools)ax.querySelector('.ax-top').appendChild(tools);
// the original mission panel moves into the mission screen (all its logic and ids stay)
// conditional parts of the original panel (Israel location, scenario picker) live in the briefing panel
['isr-panel','hub-scn'].forEach(id=>{const e=$(id); if(e)ax.querySelector('#ax-m .bx').appendChild(e)});
const MAPSUB={airfield:'מסלול, האנגר ובסיס',urban:'בניינים ורחובות',desert:'דיונות ושטח פתוח',israel:'מיקום אמיתי בישראל',range:'משטח בטון לתרגול'};
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function mTabs(){return [...ov.querySelectorAll('#hub-mbtns .mg-tabs .mg-tab')]}
function mGrids(){return [...ov.querySelectorAll('#hub-mbtns .mg-grid')]}
function drawMission(){
  const m=$('ax-m'), tabs=mTabs(), grids=mGrids(); if(!m)return;
  const on=Math.max(0,grids.findIndex(g=>g.classList.contains('on')));
  m.querySelector('.mgrid').innerHTML=tabs.map((t,i)=>{const adm=i>=grids.length, sm=t.querySelector('small'), name=t.textContent.replace(sm?sm.textContent:'','').trim(), n=sm?sm.textContent:'';
    return '<div class="mt'+(i===on&&!adm?' sel':'')+(adm?' lock':'')+'" data-tab="'+i+'"><i>'+String(i+1).padStart(2,'0')+'</i><h3>'+esc(name)+'</h3><p>'+(adm?'קוד מדריך':n+' משימות')+'</p></div>'}).join('');
  m.querySelector('.mmap').innerHTML=[...ov.querySelectorAll('.map-btn[data-map]')].map(b=>{const lk=b.dataset.lock==='1';
    return '<div class="mt mp'+(/bg-sky-500/.test(b.className)?' sel':'')+(lk?' lock':'')+'" data-map="'+b.dataset.map+'"><h3>'+(lk?'🔒 ':'')+esc(b.textContent.trim())+'</h3><p>'+(MAPSUB[b.dataset.map]||'')+'</p></div>'}).join('');
  const g=grids[on], ms=g?[...g.querySelectorAll('[data-mission]')].filter(b=>b.style.display!=='none'):[], cb=ms.find(b=>/bg-sky-500/.test(b.className));
  m.querySelector('.bt').textContent=cb?cb.textContent.trim():''; const md=$('hub-mdesc'); m.querySelector('.bd').textContent=md?md.textContent.trim():'';
  m.querySelector('.bl').innerHTML=ms.map(b=>'<div class="ml'+(b===cb?' sel':'')+(b.dataset.lock==='1'?' lock':'')+'" data-mis="'+b.dataset.mission+'">'+(b.dataset.lock==='1'?'🔒 ':'')+esc(b.textContent.trim())+'</div>').join('');
}
const heroes=[...ax.querySelectorAll('.ax-hero')], H=heroes[0], bigs=ax.querySelectorAll('#ax-h .big'), bigsD=ax.querySelectorAll('#ax-d .big'), nm=ax.querySelector('.ax-name');
function card(id){const b=ov.querySelector('[data-launch="'+id+'"]');return b&&b.closest('.hub-card')}
const T=(c,s)=>{const e=c&&c.querySelector(s);return e?e.textContent.trim():''};
function drawDrone(){
  const id=cur, c=card(id), name=T(c,'.hub-name')||id.toUpperCase(), role=T(c,'.hub-role'), tag=T(c,'.tag');
  H.src=IMG(id);
  nm.querySelector('h1').textContent=name; nm.querySelector('p').textContent=(role?role+' · ':'')+tag;
  const w=name.split(' '); [bigs,bigsD].forEach(B=>{B[0].textContent=w[0]||''; B[1].textContent=w.slice(1).join(' ')});
  $('ax-v3').textContent=name;
  const d=$('ax-d'); d.querySelector('.ax-hero').src=IMG(id); try{LV.pick()}catch(e){}
  d.querySelector('h2').textContent=name; d.querySelector('.tag').textContent=(tag||'')+(role?' · '+role:'');
  d.querySelector('.desc').textContent=T(c,'.hub-desc');
  d.querySelector('.chips').innerHTML=c?[...c.querySelectorAll('.hub-chips span')].map(s=>'<span>'+s.textContent+'</span>').join(''):'';
  d.querySelector('.cams').textContent=T(c,'.hub-cams');
  // the card's own options (drop-kit switch) move into the select screen while that drone is shown, listeners intact
  const kd=d.querySelector('.kit'), old=kd.firstElementChild; if(old&&old._home)old._home.insertBefore(old,old._home.querySelector('[data-launch]'));
  const kl=c&&c.querySelector('.hub-kit'); if(kl){kl._home=kl.parentNode; kd.appendChild(kl)}
  d.querySelectorAll('.tile').forEach(t=>t.classList.toggle('sel',t.dataset.id===id));
  $('ax-s').querySelector('.pv img').src=IMG(id);
}
function buildTiles(){
  const ids=[...ov.querySelectorAll('[data-launch]')].map(b=>b.dataset.launch).filter(i=>IM.front[i]&&!/_nk$/.test(i)); if(!ids.length)return false;
  $('ax-d').querySelector('.tiles').innerHTML=ids.map(i=>{const b=ov.querySelector('[data-launch="'+i+'"]');return '<div class="tile'+(b.dataset.lock==='1'?' lock':'')+'" data-id="'+i+'"><img src="'+TQ(i)+'"><span>'+(T(card(i),'.hub-name')||i)+'</span></div>'}).join('');
  return true;
}
function vals(){
  const m=ov.querySelector('.map-btn[data-map].bg-sky-500'); if(m)$('ax-v1').textContent=m.textContent.trim();
  const s=$('hub-mission'); if(s&&s.selectedOptions[0])$('ax-v2').textContent=s.selectedOptions[0].textContent.replace(/^[^\wא-ת]+/,'').trim();
}
// settings rows proxy the original buttons / slider
function buildSettings(){
  const set=ax.querySelector('#ax-s .set'), val=id=>{const e=$(id);return e?(e.textContent.split(':')[1]||'').trim():''};
  const rows=[['graphics','גרפיקה','hub-gfx','‹ פתיחה'],['env','סביבה (מזג אוויר, שעה, רוח)','hub-env','‹ פתיחה'],['sound','קול','hub-sound',val('hub-sound')],['pad','שלט / בקר','hub-pad',val('hub-pad')],['music','עוצמת מוזיקה',null,''],['admin','כניסת מנהל','hub-admin','🔒']];
  set.innerHTML=rows.filter(r=>!r[2]||$(r[2])).map(r=>'<div class="srow" data-s="'+r[0]+'" data-b="'+(r[2]||'')+'"><span>'+r[1]+'</span>'+(r[0]==='music'?'<input type="range" min="0" max="1" step="0.05">':'<b>'+r[3]+'</b>')+'</div>').join('');
  const mv=$('hub-mvol'), sl=set.querySelector('input'); if(sl){ if(mv){sl.value=mv.value; sl.addEventListener('input',()=>{mv.value=sl.value; mv.dispatchEvent(new Event('input'))}); sl.addEventListener('click',e=>e.stopPropagation())} else sl.closest('.srow').remove(); }
}
// top bar keeps only what the settings screen does not have (profile / login, central admin panel)
function dedupeTop(){['hub-sound','hub-pad','hub-env','hub-gfx','hub-admin','hub-exit'].forEach(id=>{const e=$(id); if(e)e.style.display='none'}); const mv=$('hub-mvol'); if(mv){let w=mv; while(w.parentNode&&!w.parentNode.classList.contains('hub-tools'))w=w.parentNode; if(w.parentNode)w.style.display='none'}}
function refreshSettings(){const set=ax.querySelector('#ax-s .set'); [['sound','hub-sound'],['pad','hub-pad']].forEach(([k,id])=>{const r=set.querySelector('[data-s="'+k+'"] b'),e=$(id); if(r&&e)r.textContent=(e.textContent.split(':')[1]||'').trim()})}

// live 360 turn of the selected drone on the select screen: own small WebGL view, only the drone, ~30 fps, runs only while that screen is open
const LV=(()=>{const D=$('ax-d'), hero=D.querySelector('.ax-hero'); let R=null,sc,cam,piv,cv,src=null,sid='',raf=0,last=0,a=0,shown=false;
  const HL=()=>window.__HL;
  function setup(){ if(R!==null)return !!R; try{ if(!window.THREE||!HL()){return false}
    cv=document.createElement('canvas'); cv.className='ax-live'; hero.after(cv);
    R=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,powerPreference:'low-power'}); R.setClearColor(0,0); R.outputEncoding=THREE.sRGBEncoding;
    sc=new THREE.Scene(); piv=new THREE.Group(); sc.add(piv);
    const k=new THREE.DirectionalLight(0xffffff,2.2);k.position.set(-1.5,3,-4);const r1=new THREE.DirectionalLight(0xff8a3a,1.2);r1.position.set(-4,1,2);const r2=new THREE.DirectionalLight(0x3aa8ff,1.4);r2.position.set(4,1,2);const f=new THREE.DirectionalLight(0xbcd0ff,0.6);f.position.set(0,-2,-4);
    sc.add(new THREE.HemisphereLight(0xdfe8ff,0x101820,0.6),k,r1,r2,f); cam=new THREE.PerspectiveCamera(28,900/555,0.05,200);
  }catch(e){R=false} return !!R }
  function size(){ const r=hero.getBoundingClientRect(), pr=Math.min(window.devicePixelRatio||1,1.5); let w=Math.round(r.width*pr), h=Math.round(w*555/900); if(w<50)return; const m=Math.min(1,1400/w); w=Math.round(w*m); h=Math.round(h*m); if(cv.width!==w||cv.height!==h){R.setSize(w,h,false); cam.aspect=w/h; cam.updateProjectionMatrix()} }
  function load(){ const H=HL(), L=H&&H.HUBLIVE[cur]; if(!L)return false; if(L.obj===src&&sid===cur)return true;
    piv.clear(); const d=L.obj.clone(true); d.position.sub(L.c); piv.add(d);
    const mats=new Set(); try{const F=cur==='fc100'&&H.fcS&&H.fcS(); if(F)[F.crate,F.cable].forEach(o=>o&&o.traverse(m=>{if(m.isMesh)[].concat(m.material).forEach(x=>mats.add(x))}))}catch(e){}
    d.traverse(o=>{ if(o.isSprite||o.isLight){o.visible=false;return} if(o.isMesh&&([].concat(o.material).some(x=>mats.has(x)||x.transparent||x.isMeshBasicMaterial)||(o.geometry&&o.geometry.parameters&&o.geometry.parameters.radiusTop===0.009)))o.visible=false; else if(!o.isMesh)o.visible=true });
    sc.environment=H.env||null; R.toneMapping=H.tm; R.toneMappingExposure=H.exp;
    const dir=new THREE.Vector3(0,-0.15,-1).normalize(), dist=L.rad/(Math.tan(14*Math.PI/180)*cam.aspect)*1.02; cam.position.copy(dir).multiplyScalar(dist); cam.lookAt(0,0,0);
    src=L.obj; sid=cur; a=0; shown=false; cv.style.opacity=0; hero.style.opacity=1; return true }
  function on(){ return D.classList.contains('on')&&!ov.classList.contains('hidden')&&!document.hidden }
  function tick(t){ raf=0; if(!on())return; raf=requestAnimationFrame(tick); if(t-last<32)return; const dt=Math.min(t-last,100); last=t;
    if(!setup()||!load())return; size(); a+=dt/14000*Math.PI*2; piv.rotation.y=a; R.render(sc,cam);
    if(!shown){shown=true; cv.style.opacity=1; hero.style.opacity=0} }
  function start(){ if(!raf&&on()){last=performance.now(); raf=requestAnimationFrame(tick)} }
  new MutationObserver(start).observe(D,{attributes:true,attributeFilter:['class']}); new MutationObserver(start).observe(ov,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',start);
  return {pick(){ src=null; if(cv){cv.style.opacity=0; hero.style.opacity=1} shown=false; start() }};
})();
// navigation between screens
let view='hub';
function show(v){view=v; ax.querySelectorAll('.axs').forEach(s=>s.classList.toggle('on',s.id==={hub:'ax-h',mission:'ax-m',drone:'ax-d',settings:'ax-s'}[v]));
  if(v==='drone'||v==='settings')drawDrone(); if(v==='mission'){vals();drawMission()}}
function go(){const b=ov.querySelector('[data-launch="'+cur+'"]')||ov.querySelector('[data-launch]'); if(b)b.click()}
const act={go,hub:()=>show('hub'),mission:()=>show('mission'),drone:()=>show('drone'),settings:()=>show('settings'),exit:()=>$('hub-exit')&&$('hub-exit').click()};
ax.addEventListener('click',e=>{
  const t=e.target.closest('[data-a]'); if(t&&act[t.dataset.a]){act[t.dataset.a]();return}
  const tile=e.target.closest('.tile'); if(tile){cur=tile.dataset.id; drawDrone();return}
  const mt=e.target.closest('.mt'); if(mt){ if(mt.dataset.map){const b=ov.querySelector('.map-btn[data-map="'+mt.dataset.map+'"]'); if(b)b.click()} else {const t=mTabs()[+mt.dataset.tab]; if(t){t.click(); const g=mGrids()[+mt.dataset.tab]; if(g){const ms=[...g.querySelectorAll('[data-mission]')].filter(b=>b.style.display!=='none'&&b.dataset.lock!=='1'); if(ms.length&&![...g.querySelectorAll('[data-mission]')].some(b=>/bg-sky-500/.test(b.className)))ms[0].click()}}} setTimeout(()=>{drawMission();vals()},60); return}
  const ml=e.target.closest('.ml'); if(ml){const b=ov.querySelector('[data-mission="'+ml.dataset.mis+'"]'); if(b)b.click(); setTimeout(()=>{drawMission();vals()},60); return}
  const r=e.target.closest('.srow'); if(r&&r.dataset.b){const b=$(r.dataset.b); if(b)b.click(); setTimeout(refreshSettings,90)}
});
ax.querySelectorAll('.mb').forEach(b=>b.addEventListener('mouseenter',()=>{ax.querySelectorAll('.mb').forEach(x=>x.classList.toggle('act',x===b))}));
document.addEventListener('keydown',e=>{ if(ov.classList.contains('hidden')||view==='hub')return; if(e.key!=='Escape')return;
  if([...document.querySelectorAll('[id^=modal-]')].some(m=>m.getClientRects().length>0))return; e.stopImmediatePropagation(); e.preventDefault(); show('hub')},true);
// every time the hub opens (start, back from a flight) it lands on the main screen
let wasHidden=ov.classList.contains('hidden');
new MutationObserver(()=>{const h=ov.classList.contains('hidden'); if(wasHidden&&!h){show('hub');drawDrone();vals()} wasHidden=h}).observe(ov,{attributes:true,attributeFilter:['class']});
ov.addEventListener('change',e=>{if(e.target&&e.target.dataset&&e.target.dataset.kit)setTimeout(()=>{buildTiles();drawDrone()},30)});
ov.addEventListener('click',()=>setTimeout(vals,60)); ov.addEventListener('change',()=>setTimeout(vals,60));
dedupeTop(); buildSettings(); if(!buildTiles()){}
const again=()=>{dedupeTop();buildTiles();buildSettings();drawDrone();vals();drawMission()}; drawDrone(); vals(); setTimeout(again,1500); setTimeout(again,5000);
})();
