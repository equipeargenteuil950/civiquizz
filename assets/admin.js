(function(){
  const $ = (id)=>document.getElementById(id);

  function getStore(){
    try{ return JSON.parse(localStorage.getItem('civiquiz_store')||'{}'); }catch(e){ return {}; }
  }

  function setStore(s){
    localStorage.setItem('civiquiz_store', JSON.stringify(s||{}));
    try{ window.dispatchEvent(new Event('cq_store_updated')); }catch(e){}
  }

  function refresh(){
    const s = getStore();
    const exams = s.exams || {attempts:0};
    if($('kXp')) $('kXp').textContent = (s.xp||0);
    if($('kStreak')) $('kStreak').textContent = (s.streak||0) + ' j';
    if($('kBadges')) $('kBadges').textContent = s.badges ? Object.keys(s.badges).length : 0;
    if($('kExams')) $('kExams').textContent = (exams.attempts||0);

    const sel = $('badgeSelect');
    if(!sel) return;
    sel.innerHTML = '';
    const catalog = (window.CiviQuizV2 && window.CiviQuizV2.badgeCatalog) ? window.CiviQuizV2.badgeCatalog() : [];
    catalog.forEach(b=>{
      const opt=document.createElement('option');
      opt.value=b.code;
      opt.textContent = `${b.ico} ${b.title} (${b.code})`;
      sel.appendChild(opt);
    });
  }

  function ensureCore(){
    if(!window.CiviQuizV2){
      alert('CiviQuizV2 indisponible (assets/app.js non chargé).');
      return false;
    }
    return true;
  }

  document.addEventListener('DOMContentLoaded', ()=>{
    refresh();

    $('btnEnable')?.addEventListener('click', ()=>{ if(!ensureCore()) return; window.CiviQuizV2.setAdminMode(true); alert('Admin activé.'); });
    $('btnDisable')?.addEventListener('click', ()=>{ if(!ensureCore()) return; window.CiviQuizV2.setAdminMode(false); alert('Admin désactivé.'); });
    $('btnReload')?.addEventListener('click', refresh);

    $('btnAddXp')?.addEventListener('click', ()=>{
      const s=getStore();
      s.xp = (s.xp||0) + (parseInt($('xpAdd')?.value,10)||0);
      setStore(s);
      if(ensureCore()){
        // Déclenche la pipeline badge/toast si besoin
        window.CiviQuizV2.unlockBadge('first_play');
        window.CiviQuizV2.unlockBadge('xp_200');
        window.CiviQuizV2.unlockBadge('xp_500');
        window.CiviQuizV2.unlockBadge('xp_1000');
      }
      refresh();
    });

    $('btnSetXp500')?.addEventListener('click', ()=>{
      const s=getStore(); s.xp=500; setStore(s);
      if(ensureCore()) window.CiviQuizV2.unlockBadge('xp_500');
      refresh();
    });

    $('btnSetXp1000')?.addEventListener('click', ()=>{
      const s=getStore(); s.xp=1000; setStore(s);
      if(ensureCore()) window.CiviQuizV2.unlockBadge('xp_1000');
      refresh();
    });

    $('btnSetStreak')?.addEventListener('click', ()=>{
      const s=getStore(); s.streak=parseInt($('streakSet')?.value,10)||0; setStore(s);
      if(ensureCore()){
        window.CiviQuizV2.unlockBadge('streak_3');
        window.CiviQuizV2.unlockBadge('streak_10');
      }
      refresh();
    });

    $('btnSetStreak10')?.addEventListener('click', ()=>{
      const s=getStore(); s.streak=10; setStore(s);
      if(ensureCore()) window.CiviQuizV2.unlockBadge('streak_10');
      refresh();
    });

    $('btnAddExam')?.addEventListener('click', ()=>{
      if(!ensureCore()) return;
      const score=parseInt($('examScore')?.value,10)||0;
      const total=parseInt($('examTotal')?.value,10)||20;
      window.CiviQuizV2.recordExam('CR', {score, total, secs: 0});
      refresh();
    });

    $('btnPerfectExam')?.addEventListener('click', ()=>{ if(!ensureCore()) return; window.CiviQuizV2.recordExam('CR', {score:20,total:20,secs:0}); refresh(); });

    $('btnUnlock')?.addEventListener('click', ()=>{ if(!ensureCore()) return; const code=$('badgeSelect')?.value; if(code) window.CiviQuizV2.unlockBadge(code); refresh(); });

    $('btnToast')?.addEventListener('click', ()=>{
      if(!ensureCore()) return;
      const code=$('badgeSelect')?.value || 'first_play';
      // Utilise l'API directe (plus fiable)
      if(typeof window.CiviQuizV2.testTrophy === 'function'){
        window.CiviQuizV2.testTrophy(code);
        // Fallback: si aucun toast n'apparaît (ex: listener non chargé), on force l'affichage
        setTimeout(()=>{
          try{
            const hasToast = document.querySelector('.toast-stack .toast');
            if(hasToast) return;
            const host = document.querySelector('.toast-stack') || (()=>{ const h=document.createElement('div'); h.className='toast-stack'; document.body.appendChild(h); return h; })();
            const el=document.createElement('div');
            el.className='toast badge';
            el.innerHTML = `<div class="ico">🏆</div><div><p class="title">Trophée débloqué</p><p class="sub">Test admin</p></div><span class="pill">TEST</span>`;
            host.appendChild(el);
            setTimeout(()=>{ el.style.opacity='0'; el.style.transform='translateY(-6px)'; el.style.transition='all .18s ease'; }, 14800);
            setTimeout(()=>{ el.remove(); }, 15000);
          }catch(e){}
        }, 60);
      }else{
        try{ document.dispatchEvent(new CustomEvent('cq_badge_unlocked',{detail:{code}})); }catch(e){}
      }
    });

    
    $('btnToast5')?.addEventListener('click', ()=>{
      if(!ensureCore()) return;
      const codes = ['first_play','xp_200','streak_3','exam_first','review_10'];
      let n = 0;
      const fire = ()=>{
        const code = codes[n % codes.length];
        if(typeof window.CiviQuizV2.testTrophy === 'function'){
          window.CiviQuizV2.testTrophy(code);
        }else if(typeof window.CiviQuizV2.toast === 'function'){
          window.CiviQuizV2.toast({ title:'Trophée débloqué', sub: code, ico:'🏆', kind:'badge' });
        }
        n++;
        if(n < 5) setTimeout(fire, 250);
      };
      fire();
    });

$('btnClear')?.addEventListener('click', ()=>{
      if(!confirm('Tout effacer ?')) return;
      localStorage.removeItem('civiquiz_store');
      localStorage.removeItem('cq_admin');
      alert('Données effacées.');
      refresh();
    });
  });
})();