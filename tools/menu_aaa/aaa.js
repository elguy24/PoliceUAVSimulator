// AAA1: scene layers, tabs, key bar and home extras for the premium-game menus (look: style#ui-aaa). Adds elements only; every action goes through the existing [data-a] / .tile handlers.
(function(){
const ax=document.getElementById('ax'), ov=document.getElementById('hub-overlay'); if(!ax||!ov||ax.querySelector('.aa-sc'))return;
const q=s=>ax.querySelector(s), mk=(c,h)=>{const e=document.createElement('div'); e.className=c; if(h)e.innerHTML=h; return e};
let sd=7; const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647, R=(a,b)=>Math.round(a+rnd()*(b-a)), P='calc(var(--p)*';
let rain='',bok='',cl='';
for(let i=0;i<44;i++)rain+='<i class="rn" style="left:'+R(0,112)+'%;animation-delay:-'+(rnd()*1.2).toFixed(2)+'s;animation-duration:'+(0.5+rnd()*0.5).toFixed(2)+'s;opacity:'+(0.15+rnd()*0.35).toFixed(2)+'"></i>';
const BC=['#ff3b3b','#3b7bff','#ffd27a','#ffffff','#3b7bff'];
for(let i=0;i<26;i++){const s=R(10,34); bok+='<b class="bk" style="left:'+R(0,98)+'%;top:'+P+R(350,480)+');width:'+P+s+');height:'+P+s+');background:radial-gradient('+BC[i%5]+','+BC[i%5]+'00 70%);animation-delay:-'+(rnd()*4).toFixed(1)+'s"></b>'}
for(let i=0;i<14;i++)cl+='<i class="cl" style="left:'+R(-10,100)+'%;top:'+P+R(560,700)+');width:'+P+R(400,900)+');height:'+P+R(70,150)+');opacity:'+(0.5+rnd()*0.45).toFixed(2)+';animation-duration:'+R(50,110)+'s;animation-delay:-'+R(0,60)+'s"></i>';
const sc=mk('aa-sc','<div class="aa-n">'+bok+'<u class="hz"></u><u class="gr"></u><u class="sr"></u><u class="sb"></u><u class="sp"></u><u class="pl"></u>'+rain+'<u class="vg"></u><u class="lb"></u></div>'+
 '<div class="aa-g"><u class="sun"></u><u class="gr"></u><u class="fl"></u><u class="vg"></u></div>'+
 '<div class="aa-h"><u class="rb"></u><u class="st" style="left:14%"></u><u class="st" style="left:43%"></u><u class="st" style="left:72%"></u><u class="gr"></u><u class="tw"><u class="t2"></u><u class="tt"></u><u class="t3"></u></u><u class="sn"></u><u class="vg"></u></div>'+
 '<div class="aa-c"><u class="sun"></u>'+cl+'<u class="vg"></u></div>');
const bg=q('.ax-bg'); ax.insertBefore(sc,bg?bg.nextSibling:ax.firstChild);
const K=t=>'<i class="aa-k">'+t+'</i>';
const tabs=mk('aa-tabs',K('Q')+'<button type="button" data-a="hub">בית</button><button type="button" data-a="mission">משימות</button><button type="button" data-a="drone">האנגר</button><button type="button" data-a="settings">הגדרות</button>'+K('E'));
const logo=q('.ax-logo'); if(logo)logo.after(tabs);
const H=q('#ax-h'), nm=mk('aa-nm','<small></small><h1></h1><div></div>'), fl=mk('aa-fl'), keys=mk('aa-keys'); H.appendChild(nm); H.appendChild(fl); ax.appendChild(keys);
const SUB=[['משימה','mission'],['רחפן','drone'],['מערכת','settings'],['','exit']];
ax.querySelectorAll('.ax-menu .mb').forEach((b,i)=>{const s=b.querySelector('span'); if(!s||b.querySelector('.aa-l'))return; const l=document.createElement('em'); l.className='aa-l'; l.textContent=(SUB[i]||[''])[0]; const u=document.createElement('em'); u.className='aa-s'; b.insertBefore(l,s); s.after(u)});
const VIEW={'ax-h':'hub','ax-m':'mission','ax-d':'drone','ax-s':'settings'}, ORDER=['hub','mission','drone','settings'];
const KEYS={hub:[['ENTER','טוס'],['Q / E','מעבר בין מסכים']],mission:[['ESC','חזרה'],['Q / E','מעבר בין מסכים']],drone:[['ESC','חזרה'],['Q / E','מעבר בין מסכים']],settings:[['ESC','חזרה'],['Q / E','מעבר בין מסכים']]};
let home='lobby'; try{home=localStorage.getItem('ui_home')==='tiles'?'tiles':'lobby'}catch(e){}
const set=(e,k,v)=>{if(e&&e[k]!==v)e[k]=v}, txt=s=>{const e=q(s); return e?e.textContent.trim():''};
function view(){const s=q('.axs.on'); return (s&&VIEW[s.id])||'hub'}
function sync(){
  const v=view(); if(ax.dataset.v!==v)ax.dataset.v=v; if(ax.dataset.home!==home)ax.dataset.home=home;
  const s=v==='drone'?'hangar':v==='mission'?'clouds':v==='hub'&&home==='tiles'?'gold':'night'; if(sc.dataset.s!==s)sc.dataset.s=s;
  tabs.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.a===v));
  const name=txt('.ax-name h1'), w=name.split(' '), esc=t=>t.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  set(nm.children[1],'innerHTML',w.length>1?esc(w.slice(0,-1).join(' '))+' <em>'+esc(w[w.length-1])+'</em>':esc(name));
  set(nm.children[0],'textContent',txt('.ax-name p'));
  set(nm.children[2],'innerHTML',[...ax.querySelectorAll('#ax-d .chips span')].slice(0,4).map(c=>'<span>'+esc(c.textContent)+'</span>').join(''));
  const subs=[[txt('#ax-v2'),txt('#ax-v1')].filter(Boolean).join(' · '),txt('#ax-v3'),'גרפיקה · סביבה · קול · שלט','']; ax.querySelectorAll('.ax-menu .mb .aa-s').forEach((e,i)=>set(e,'textContent',subs[i]||''));
  const T=[...ax.querySelectorAll('#ax-d .tiles .tile')], si=Math.max(0,T.findIndex(t=>t.classList.contains('sel'))), a=Math.max(0,Math.min(si-1,T.length-4));
  set(fl,'innerHTML',T.slice(a,a+4).map(t=>{const im=t.querySelector('img'), sp=t.querySelector('span'); return '<div class="tile'+(t.classList.contains('sel')?' sel':'')+(t.classList.contains('lock')?' lock':'')+'" data-id="'+t.dataset.id+'"><img src="'+(im?im.src:'')+'" alt=""><span>'+esc(sp?sp.textContent:'')+'</span></div>'}).join(''));
  const st=T[si]&&T[si].querySelector('img'); const tq=st?'url("'+st.src+'")':'none'; if(ax.style.getPropertyValue('--aa-tq')!==tq)ax.style.setProperty('--aa-tq',tq);
  set(keys,'innerHTML',(KEYS[v]||[]).map(k=>'<span>'+K(k[0])+k[1]+'</span>').join('')+(v==='hub'?'<button type="button" data-aa="home">תצוגת בית: '+(home==='tiles'?'אריחים':'לובי')+' ⇄</button>':''));
}
let pend=0; const kick=()=>{if(pend)return; pend=1; requestAnimationFrame(()=>{pend=0; try{sync()}catch(e){console.warn(e)}})};
new MutationObserver(kick).observe(ax,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','src']});
keys.addEventListener('click',e=>{const b=e.target.closest('[data-aa="home"]'); if(!b)return; home=home==='tiles'?'lobby':'tiles'; try{localStorage.setItem('ui_home',home)}catch(err){} sync()});
const busy=e=>{const t=e.target; return ov.classList.contains('hidden')||(t&&(/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable))||e.ctrlKey||e.altKey||e.metaKey||[...document.querySelectorAll('[id^=modal-],#admin,#net-gate,#boot,#fly-load')].some(m=>m.getClientRects().length>0&&getComputedStyle(m).visibility!=='hidden')};
document.addEventListener('keydown',e=>{ if(busy(e)||!matchMedia('(min-width:901px) and (min-height:501px)').matches||document.documentElement.hasAttribute('data-th'))return;
  if(e.code==='KeyQ'||e.code==='KeyE'){const i=ORDER.indexOf(view()), n=ORDER[(i+(e.code==='KeyE'?1:ORDER.length-1))%ORDER.length], b=tabs.querySelector('[data-a="'+n+'"]'); if(b)b.click(); e.preventDefault()}
  else if(e.key==='Enter'&&view()==='hub'&&!(e.target&&e.target.closest&&e.target.closest('button,a'))){const g=q('#ax-h .ax-go'); if(g){g.click(); e.preventDefault()}} });
sync();
})();
