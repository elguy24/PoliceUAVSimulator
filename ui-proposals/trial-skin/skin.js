(function(){
const IM=__IMGS__, $=id=>document.getElementById(id), ov=$('hub-overlay');
if(!ov||$('ax'))return;
const inner=ov.querySelector(':scope>.max-w-6xl'); if(!inner)return;
let cur=null; try{cur=localStorage.getItem('ui_last_drone')}catch(e){} if(!cur||!IM[cur])cur='m30';
const ax=document.createElement('section'); ax.id='ax';
ax.innerHTML='<div class="ax-bg"></div><div class="ax-top"><div class="ax-logo">סימולטור <b>מדור כטב״ם</b> · משטרת ישראל</div></div>'+
'<div class="big a"></div><div class="big b"></div><img class="ax-hero" alt="">'+
'<div class="ax-name"><p></p><h1></h1></div>'+
'<div class="ax-menu"><button class="mb act" data-a="go"><span>יציאה לטיסה</span><small>ENTER</small></button><button class="mb" data-a="mission"><span>בחירת משימה</span><small>M</small></button><button class="mb" data-a="drone"><span>בחירת רחפן</span><small>D</small></button><button class="mb" data-a="gfx"><span>גרפיקה</span><small>G</small></button><button class="mb" data-a="env"><span>סביבה</span><small>E</small></button></div>'+
'<div class="ax-vs"><div data-a="mission"><label>אזור טיסה</label><b id="ax-v1"></b></div><div data-a="mission"><label>משימה</label><b id="ax-v2"></b></div><div data-a="drone"><label>רחפן</label><b id="ax-v3"></b></div></div>'+
'<button class="ax-go" data-a="go"><span>▶ טוס!</span></button>';
ov.insertBefore(ax,inner);
const tools=ov.querySelector('.hub-tools'); if(tools)ax.querySelector('.ax-top').appendChild(tools);
const hero=ax.querySelector('.ax-hero'),bigs=ax.querySelectorAll('.big'),nm=ax.querySelector('.ax-name');
function card(id){const b=ov.querySelector('[data-launch="'+id+'"]');return b&&b.closest('.hub-card')}
function setHero(id){
  if(!IM[id])return; const c=card(id);
  hero.src='data:image/webp;base64,'+IM[id]; hero.classList.toggle('t',id!=='m30');
  const name=c?c.querySelector('.hub-name').textContent.trim():id.toUpperCase(), role=c?c.querySelector('.hub-role').textContent.trim():'', tag=c&&c.querySelector('.tag')?c.querySelector('.tag').textContent.trim():'';
  nm.querySelector('h1').textContent=name; nm.querySelector('p').textContent=(role?role+' · ':'')+tag;
  const w=name.split(' '); bigs[0].textContent=w[0]||''; bigs[1].textContent=w.slice(1).join(' ');
  $('ax-v3').textContent=name;
}
function vals(){
  const m=ov.querySelector('.map-btn[data-map].bg-sky-500'); if(m)$('ax-v1').textContent=m.textContent.trim();
  const s=$('hub-mission'); if(s&&s.selectedOptions[0])$('ax-v2').textContent=s.selectedOptions[0].textContent.replace(/^[^\wא-ת]+/,'').trim();
}
function go(){const b=ov.querySelector('[data-launch="'+(hero.dataset.id||cur)+'"]')||ov.querySelector('[data-launch]'); if(b)b.click()}
function to(el){if(el)ov.scrollTop=el.getBoundingClientRect().top-ov.getBoundingClientRect().top+ov.scrollTop-16}
const act={go:go,mission:()=>to(ov.querySelector('.hub-panel')),drone:()=>to(ov.querySelector('.hub-step.bare')),gfx:()=>$('hub-gfx')&&$('hub-gfx').click(),env:()=>$('hub-env')&&$('hub-env').click()};
ax.addEventListener('click',e=>{const t=e.target.closest('[data-a]'); if(t&&act[t.dataset.a])act[t.dataset.a]()});
ax.querySelectorAll('.mb').forEach(b=>b.addEventListener('mouseenter',()=>{ax.querySelectorAll('.mb').forEach(x=>x.classList.toggle('act',x===b))}));
// "back to menu" buttons
[ov.querySelector('.hub-panel'),ov.querySelector('.hub-step.bare')].forEach(el=>{if(!el)return;const b=document.createElement('button');b.className='ax-back';b.textContent='▲ לתפריט הראשי';b.onclick=()=>{ov.scrollTop=0};el.parentNode.insertBefore(b,el)});
// character-select feel: hovering a drone card swaps the hero
const cards=$('hub-cards');
if(cards){cards.addEventListener('mouseover',e=>{const c=e.target.closest('.hub-card'); if(!c)return; const b=c.querySelector('[data-launch]'); if(b&&b.dataset.launch!==hero.dataset.id){hero.dataset.id=b.dataset.launch;setHero(b.dataset.launch)}});
 cards.addEventListener('click',e=>{const b=e.target.closest('[data-launch]'); if(b)cur=b.dataset.launch},true)}
ov.addEventListener('click',()=>setTimeout(vals,60)); ov.addEventListener('change',()=>setTimeout(vals,60));
hero.dataset.id=cur; setHero(cur); vals(); setTimeout(()=>{setHero(cur);vals()},1500); setTimeout(()=>{setHero(cur);vals()},5000);
})();
