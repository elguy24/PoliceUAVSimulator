(function(){const s=()=>{const h=(location.hash||'#hub').slice(1);document.querySelectorAll('.scr').forEach(e=>e.classList.toggle('on',e.id===h));document.querySelectorAll('[data-go]').forEach(e=>e.classList.toggle('act',e.dataset.go===h))};
addEventListener('hashchange',s);s();
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)location.hash=g.dataset.go;const t=e.target.closest('.tile');if(t){t.parentNode.querySelectorAll('.tile').forEach(x=>x.classList.remove('sel'));t.classList.add('sel')}});})();
