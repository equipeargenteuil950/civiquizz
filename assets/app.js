
function todayKey(){
  const d=new Date();
  const yyyy=d.getFullYear(), mm=String(d.getMonth()+1).padStart(2,'0'), dd=String(d.getDate()).padStart(2,'0');
  return `${yyyy}-${mm}-${dd}`;
}
function getStore(){ try{ return JSON.parse(localStorage.getItem('civiquiz_store')||'{}'); } catch(e){ return {}; } }
function setStore(obj){ localStorage.setItem('civiquiz_store', JSON.stringify(obj)); try{ window.dispatchEvent(new Event('cq_store_updated')); }catch(e){} }
function formatPct(a,b){ if(!b) return '0%'; return `${Math.round((a/b)*100)}%`; }

// Compat: certaines pages QCM plus anciennes ont enregistré les données sous "cr"/"csp".
// On lit donc en priorité la clé demandée, puis sa variante en minuscules.
function getLevelMods(store, level){
  if(!store) return {};
  return store[level] || store[String(level||'').toLowerCase()] || {};
}
function renderDashboard(level){
  renderDashboard._level = level;
  const store=getStore();
  const mods=getLevelMods(store, level);
  const elStreak=document.querySelector('[data-kpi="streak"]');
  const elXp=document.querySelector('[data-kpi="xp"]');
  const elBest=document.querySelector('[data-kpi="best"]');
  if(elStreak) elStreak.textContent = (store.streak||0);
  if(elXp) elXp.textContent = (store.xp||0);

  let bestOverall=null, bestText='—';
  const moduleCards=document.querySelectorAll('[data-module]');
  moduleCards.forEach(card=>{
    const id=card.getAttribute('data-module');
    const m=mods[id]||{};
    const best=m.bestScore;
    const total=m.totalQuestions;
    const attempts=m.attempts||0;
    const aEl=card.querySelector('[data-field="attempts"]');
    const bEl=card.querySelector('[data-field="best"]');
    if(aEl) aEl.textContent = attempts;
    if(bEl) bEl.textContent = (best!=null && total) ? `${best}/${total} (${formatPct(best,total)})` : '—';
    const bar=card.querySelector('[data-field="bar"]');
    if(bar && best!=null && total) bar.style.width = `${Math.round((best/total)*100)}%`;
    if(best!=null && total){
      const pct=best/total;
      if(bestOverall==null || pct>bestOverall){ bestOverall=pct; bestText=`${best}/${total} (${formatPct(best,total)})`; }
    }
  });
  if(elBest) elBest.textContent = bestText;
}

// Remplit les KPI globaux (🔥 série, ⭐ XP, 🏁 meilleur global) même sur les pages
// qui n'ont pas de tableau de modules (ex: accueil).
function renderGlobalKPIs(){
  const store=getStore();
  const elStreak=document.querySelector("[data-kpi=\"streak\"]");
  const elXp=document.querySelector("[data-kpi=\"xp\"]");
  const elBest=document.querySelector("[data-kpi=\"best\"]");
  if(elStreak) elStreak.textContent = (store.streak||0);
  if(elXp) elXp.textContent = (store.xp||0);

  // meilleur score global (CR + CSP, tous modules)
  let bestOverall=null, bestText="—";
  ["CR","CSP","cr","csp"].forEach(level=>{
    const mods = getLevelMods(store, level);
    Object.keys(mods||{}).forEach(id=>{
      const m = mods[id] || {};
      const best = m.bestScore;
      const total = m.totalQuestions;
      if(best==null || !total) return;
      const pct = best/total;
      if(bestOverall==null || pct>bestOverall){
        bestOverall=pct;
        bestText = best + "/" + total + " (" + formatPct(best,total) + ")";
      }
    });
  });
  if(elBest) elBest.textContent = bestText;
}



// --- V2 helpers (Mode Examen / Banque / Révision / Badges) ---
async function cqLoadBank(){
  // 1) Offline-friendly: if bank is injected via a <script> (file://), use it
  if(Array.isArray(window.CQ_BANK) && window.CQ_BANK.length){
    return window.CQ_BANK;
  }
  // 2) Classic: load JSON when served over http(s)
  try{
    const res = await fetch("./assets/bank.json", { cache: "no-store" });
    if(!res.ok) throw new Error("bank.json introuvable");
    const data = await res.json();
    return data.questions || [];
  }catch(e){
    throw new Error("Impossible de charger la banque de questions. Si tu ouvres le site en double-cliquant (file://), assure-toi que \"assets/bank-data.js\" est bien chargé (ou héberge le dossier avec un petit serveur).");
  }
}
function cqNow(){ return Date.now(); }
function cqNorm(str){ return (str||'').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,''); }

function cqEnsure(store){
  store.xp = store.xp || 0;
  store.badges = store.badges || {};
  store.mistakes = store.mistakes || []; // {id, level, module, q, correct, chosen, explain, at}
  store.exams = store.exams || { attempts:0, best:null, last:null };
  return store;
}

function cqAward(store, code){
  cqEnsure(store);
  if(store.badges[code]) return false;
  store.badges[code] = { at: cqNow() };
  // Notify UI (toast trophée)
  try{ cqNotifyBadgeUnlocked(code); }catch(e){}
  return true;
}


function cqNotifyBadgeUnlocked(code){
  try{
    // 1) fire event for any page listeners
    document.dispatchEvent(new CustomEvent('cq_badge_unlocked', { detail:{ code } }));
  }catch(e){}

  try{
    // 2) direct toast fallback ONLY if no badge listener is installed
    const b = cqBadgeCatalog().find(x=>x.code===code);
    if(b && typeof cqToast === 'function' && !window.__cqBadgeListenerInstalled){
      cqSfx('badge');
      cqToast({ title: cqT('Trophée débloqué','Badge unlocked') + ' : ' + b.title, sub: b.desc, ico: b.ico, kind:'badge' });
      return;
    }
  }catch(e){}

  try{
    // 3) persist pending toast (shown on next page load if current UI can’t) (shown on next page load if current UI can’t)
    const key='cq_pending_trophies';
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    arr.push({ code, at: cqNow() });
    localStorage.setItem(key, JSON.stringify(arr.slice(-50)));
  }catch(e){}
}

function cqDrainPendingTrophies(){
  try{
    const key='cq_pending_trophies';
    const arr = JSON.parse(localStorage.getItem(key) || '[]');
    if(!arr.length) return;
    localStorage.removeItem(key);
    arr.forEach(item=>{
      try{
        const code=item.code;
        const b = cqBadgeCatalog().find(x=>x.code===code);
        if(!b) return;
        cqSfx('badge');
        cqToast({ title: cqT('Trophée débloqué','Badge unlocked') + ' : ' + b.title, sub: b.desc, ico: b.ico, kind:'badge' });
      }catch(e){}
    });
  }catch(e){}
}


function cqLang(){
  return (localStorage.getItem('cq_lang') || 'fr').toLowerCase();
}

function cqT(fr, en){
  // Tiny i18n helper: returns French by default, English if UI language is "en"
  try{
    const l = cqLang();
    if(String(l).toLowerCase().startsWith('en')) return (en ?? fr);
  }catch(e){}
  return fr;
}
function cqSetLang(lang){
  const v = (lang || 'fr').toLowerCase();
  localStorage.setItem('cq_lang', v);
  document.documentElement.lang = v.startsWith('en') ? 'en' : 'fr';
}
function cqToggleLang(){
  const cur = cqLang();
  cqSetLang(cur.startsWith('en') ? 'fr' : 'en');
  cqApplyLang();
  try{ cqDrainPendingTrophies(); }catch(e){}
}
function cqApplyLang(){
  const btns = document.querySelectorAll('#langToggle');
  const cur = cqLang();
  btns.forEach(b => b.textContent = cur.startsWith('en') ? 'EN' : 'FR');
}

function cqBadgeCatalog(){
  const en = cqLang().startsWith('en');
  const t = (fr, enTxt) => en ? enTxt : fr;
  return [
    {code:'first_play', ico:'🎉', title:t('Premier pas','First steps'), desc:t('Terminer un quiz (module) ou un examen','Finish a module quiz or an exam')},
    {code:'streak_3', ico:'🔥', title:t('Série 3 jours','3-day streak'), desc:t('Jouer 3 jours d’affilée','Play 3 days in a row')},
	  {code:'streak_10', ico:'🔥', title:t('Série 10 jours','10-day streak'), desc:t('Jouer 10 jours d’affilée','Play 10 days in a row')},
    {code:'citoyen_assidu', ico:'📅', title:t('Citoyen assidu','Daily challenger'), desc:t('Réussir le défi du jour 7 jours d’affilée','Complete the daily challenge 7 days in a row')},
    {code:'xp_200', ico:'⭐', title:t('200 XP','200 XP'), desc:t('Atteindre 200 XP','Reach 200 XP')},
    {code:'xp_500', ico:'⭐', title:t('500 XP','500 XP'), desc:t('Atteindre 500 XP','Reach 500 XP')},
	  {code:'xp_1000', ico:'⭐', title:t('1000 XP','1000 XP'), desc:t('Atteindre 1000 XP','Reach 1000 XP')},
    {code:'exam_first', ico:'📝', title:t('Premier examen','First exam'), desc:t('Terminer un examen','Finish an exam')},
    {code:'exam_20_ok', ico:'✅', title:t('Examen solide','Solid exam'), desc:t('Réussir ≥ 16/20 (80%) en mode examen','Score ≥ 16/20 (80%) in exam mode')},
	  {code:'exam_90', ico:'🏅', title:t('Examen excellent','Excellent exam'), desc:t('Réussir ≥ 18/20 (90%) en mode examen','Score ≥ 18/20 (90%) in exam mode')},
    {code:'exam_perfect', ico:'🏆', title:t('Sans faute','Perfect score'), desc:t('Faire un examen parfait','Get a perfect exam')},
    {code:'review_10', ico:'🔁', title:t('Révision','Review'), desc:t('Réviser 10 questions d’erreurs','Review 10 mistakes')},
	  {code:'review_50', ico:'🔁', title:t('Révision ++','Review ++'), desc:t('Réviser 50 questions d’erreurs','Review 50 mistakes')},
    {code:'modules_5_perfect', ico:'💎', title:t('5 modules parfaits','5 perfect modules'), desc:t('Obtenir 100% sur les 5 modules d’un niveau','Get 100% on all 5 modules of a level')},
    {code:'module_perfect', ico:'💯', title:t('Sans faute (module)','Perfect (module)'), desc:t('Faire 100% sur un module','Score 100% on a module quiz')},
    {code:'modules_5_80', ico:'📚', title:t('Niveau solide','Solid level'), desc:t('Atteindre ≥ 80% sur les 5 modules d’un niveau','Get ≥80% on all 5 modules of a level')},
    {code:'modules_attempted_5', ico:'🧭', title:t('Explorateur','Explorer'), desc:t('Tenter les 5 modules d’un niveau','Attempt all 5 modules of a level')},
    {code:'exam_5', ico:'🎯', title:t('5 examens','5 exams'), desc:t('Terminer 5 examens','Finish 5 exams')},
    {code:'mistakes_zero', ico:'🧼', title:t('Zéro erreur','Zero mistakes'), desc:t('Avoir 0 erreur dans la liste “À réviser”','Have 0 items in mistakes list')},

  ];
}

function cqUpdateBadges(store){
  cqEnsure(store);

  // Streak
  const st = store.streak || 0;
  if(st >= 3) cqAward(store, 'streak_3');
  if(st >= 10) cqAward(store, 'streak_10');

  // XP
  const xp = store.xp || 0;
  if(xp >= 200) cqAward(store, 'xp_200');
  if(xp >= 500) cqAward(store, 'xp_500');
  if(xp >= 1000) cqAward(store, 'xp_1000');

  // Review of mistakes
  const rc = store._reviewCount || 0;
  if(rc >= 10) cqAward(store, 'review_10');
  if(rc >= 50) cqAward(store, 'review_50');

  // Modules parfaits (par niveau)
  let anyModulePerfect = false;
  ['CR','CSP','cr','csp'].forEach(level=>{
    const mods = getLevelMods(store, level);
    const needed = ['principes','institutions','droits','histoire','vivre'];

    let perfect = 0;
    let solid80 = 0;
    let attempted = 0;

    needed.forEach(m=>{
      const x = mods[m];
      if(!x) return;
      const best = x.bestScore;
      const total = x.totalQuestions;
      const att = x.attempts || 0;

      if(att > 0) attempted++;
      if(best != null && total){
        if(best === total){ perfect++; anyModulePerfect = true; }
        if((best/total) >= 0.80) solid80++;
      }
    });

    if(perfect === 5) cqAward(store, 'modules_5_perfect');
    if(solid80 === 5) cqAward(store, 'modules_5_80');
    if(attempted === 5) cqAward(store, 'modules_attempted_5');
  });

  if(anyModulePerfect) cqAward(store, 'module_perfect');

  // Examens
  const exAtt = (store.exams && store.exams.attempts) ? store.exams.attempts : 0;
  if(exAtt >= 5) cqAward(store, 'exam_5');

  // Zéro erreur (évite le déblocage “à vide” sur un nouveau profil)
  if((store.xp || 0) > 0 && (store.mistakes || []).length === 0) cqAward(store, 'mistakes_zero');

  return store;
}

function cqAddMistakes(mistakes){
  const store = cqEnsure(getStore());
  const now = cqNow();
  const existing = new Set((store.mistakes||[]).map(m=>m.id));
  mistakes.forEach(m=>{
    if(!m || !m.id) return;
    if(existing.has(m.id)) return;
    store.mistakes.unshift({ ...m, at: now });
  });
  // keep last 250
  store.mistakes = (store.mistakes||[]).slice(0,250);
  cqUpdateBadges(store);
  setStore(store);
}

function cqGetMistakes(){
  const store = cqEnsure(getStore());
  return store.mistakes || [];
}

function cqClearMistakes(){
  const store = cqEnsure(getStore());
  store.mistakes = [];
  setStore(store);
}

function cqRecordExam(result){
  // result: {score,total,levels,modules,durationSec,mode}
  const store = cqEnsure(getStore());
  store.exams = store.exams || { attempts:0, best:null, last:null };
  store.exams.attempts = (store.exams.attempts||0) + 1;
  store.exams.last = { ...result, at: cqNow() };
  const pct = result.total ? (result.score / result.total) : 0;
  if(store.exams.best == null || pct > store.exams.best.pct){
    store.exams.best = { pct, score: result.score, total: result.total, at: cqNow() };
  }

  // XP : +15 base +3/bonne
  store.xp += 15 + (3 * result.score);

  // streak
  try{
    const t=todayKey();
    const last=store.lastPlayDate;
    if(!last){ store.streak=1; store.lastPlayDate=t; }
    else if(last!==t){
      const y=new Date(); y.setDate(y.getDate()-1);
      const yk=`${y.getFullYear()}-${String(y.getMonth()+1).padStart(2,'0')}-${String(y.getDate()).padStart(2,'0')}`;
      store.streak = (last===yk) ? (store.streak||1)+1 : 1;
      store.lastPlayDate=t;
    }
  }catch(e){}

  cqAward(store, 'first_play');
  cqAward(store, 'exam_first');
  if(pct >= 0.80 && result.total >= 10) cqAward(store, 'exam_20_ok');
  if(pct >= 0.90 && result.total >= 10) cqAward(store, 'exam_90');
  if(result.total && result.score === result.total) cqAward(store, 'exam_perfect');

  cqUpdateBadges(store);
  setStore(store);
}

// ---------- per-question stats + mastery (V6) ----------
function cqQKey(q){ return q && (q.id || q.qid || q.key || q.questionId) ? String(q.id||q.qid||q.key||q.questionId) : null; }

function cqRecordAnswer({qid, module, level, correct, ms, confidence}){
  if(!qid) return;
  const store = cqEnsure(getStore());
  store.qstats = store.qstats || {};
  const s = store.qstats[qid] || { seen:0, correct:0, wrong:0, avgMs:null, lastAt:null, lastWrongAt:null, lastCorrectAt:null, lastConf:null, module:null, level:null };
  s.seen += 1;
  if(correct){ s.correct += 1; s.lastCorrectAt = cqNow(); }
  else { s.wrong += 1; s.lastWrongAt = cqNow(); }
  if(typeof ms === 'number' && isFinite(ms) && ms>0){
    s.avgMs = (s.avgMs==null) ? Math.round(ms) : Math.round((0.75*s.avgMs) + (0.25*ms));
  }
  if(confidence!=null) s.lastConf = confidence;
  if(module) s.module = module;
  if(level) s.level = level;
  s.lastAt = cqNow();
  store.qstats[qid] = s;
  setStore(store);
}

function cqGetQStats(){ const s=getStore(); return s.qstats||{}; }

function cqMasteryForModule({module, level}){
  const qs = cqGetQStats();
  let correct=0, wrong=0, seenAny=0, recentWrong=0;
  const now = Date.now();
  for(const st of Object.values(qs)){
    if(module && st.module!==module) continue;
    if(level && st.level!==level) continue;
    const c=st.correct||0, w=st.wrong||0;
    if((c+w)===0) continue;
    seenAny += 1;
    correct += c; wrong += w;
    if(st.lastWrongAt && (now - st.lastWrongAt) < (14*24*3600*1000)) recentWrong += 1;
  }
  if(seenAny===0) return { pct:0, seen:0, correct:0, wrong:0, recentWrong:0 };
  const acc = correct / Math.max(1,(correct+wrong));
  const penalty = Math.min(0.15, recentWrong * 0.01);
  const pct = Math.max(0, Math.round((acc - penalty) * 100));
  return { pct, seen:seenAny, correct, wrong, recentWrong };
}

function cqPickWeakQuestions(all, {count=10, level=null, modules=null}={}){
  const qs = cqGetQStats();
  const mistakes = new Set((getStore().mistakes||[]).map(m=>String(m.id)));
  const pool = all.filter(q=>{
    if(level && q.level!==level) return false;
    if(modules && modules.length && !modules.includes(q.module)) return false;
    return true;
  });
  const scored = pool.map(q=>{
    const id = String(q.id);
    const st = qs[id];
    let score = 0;
    if(!st) score += 1000; // never seen
    if(mistakes.has(id)) score += 500;
    if(st){
      const tot = (st.correct||0)+(st.wrong||0);
      const acc = tot? (st.correct/tot) : 0;
      score += Math.round((1-acc)*250);
      if(st.lastWrongAt && (Date.now()-st.lastWrongAt) < (10*24*3600*1000)) score += 120;
    }
    return {q, score: score + Math.random()};
  }).sort((a,b)=>b.score-a.score);
  return scored.slice(0, Math.min(count, scored.length)).map(x=>x.q);
}

function cqBadgeCount(){
  const store = cqEnsure(getStore());
  return Object.keys(store.badges||{}).length;
}

function cqBadgeProgress(store, code){
  cqEnsure(store);
  const st = store.streak || 0;
  const xp = store.xp || 0;
  const exams = store.exams || {attempts:0,best:null};
  const best = exams.best || null;
  const bestScore = best && typeof best.score === 'number' ? best.score : null;
  const bestTotal = best && typeof best.total === 'number' ? best.total : null;
  const bestPct = (bestScore !== null && bestTotal) ? (bestScore / bestTotal) : null;

  const reviewCount = store._reviewCount || 0;

  // modules perfect count (max 5 per level)
  const modPerf = (level)=>{
    const key = 'modScores_' + String(level).toUpperCase();
    const scores = store[key] || {};
    let ok=0;
    Object.values(scores).forEach(s=>{
      if(s && typeof s.best === 'number' && typeof s.total === 'number' && s.total>0){
        if(s.best >= s.total) ok++;
      }
    });
    return Math.min(5, ok);
  };

  const mk = (cur, target, extra='')=>{
    const pct = target>0 ? Math.max(0, Math.min(1, cur/target)) : 0;
    return {cur, target, pct, extra};
  };

  switch(code){
    case 'first_play': return mk((store.badges && store.badges.first_play) ? 1 : 0, 1);
    case 'streak_3': return mk(Math.min(3, st), 3, `Série : ${st}j`);
    case 'streak_10': return mk(Math.min(10, st), 10, `Série : ${st}j`);
    case 'xp_200': return mk(Math.min(200, xp), 200, `${xp} XP`);
    case 'xp_500': return mk(Math.min(500, xp), 500, `${xp} XP`);
    case 'xp_1000': return mk(Math.min(1000, xp), 1000, `${xp} XP`);
    case 'exam_first': return mk(Math.min(1, exams.attempts||0), 1, `${exams.attempts||0} tentative(s)`);
    case 'exam_20_ok': {
      const cur = bestPct !== null ? Math.round(bestPct*100) : 0;
      return mk(Math.min(80, cur), 80, bestPct !== null ? `Meilleur : ${cur}%` : 'Aucun examen');
    }
    case 'exam_90': {
      const cur = bestPct !== null ? Math.round(bestPct*100) : 0;
      return mk(Math.min(90, cur), 90, bestPct !== null ? `Meilleur : ${cur}%` : 'Aucun examen');
    }
    case 'exam_perfect': {
      const cur = bestPct !== null && bestPct >= 1 ? 1 : 0;
      return mk(cur, 1, bestPct !== null ? `Meilleur : ${Math.round(bestPct*100)}%` : 'Aucun examen');
    }
    case 'review_10': return mk(Math.min(10, reviewCount), 10, `${reviewCount} révisée(s)`);
    case 'review_50': return mk(Math.min(50, reviewCount), 50, `${reviewCount} révisée(s)`);
    case 'modules_5_perfect': {
      // show best of CR/CSP
      const cur = Math.max(modPerf('CR'), modPerf('CSP'));
      return mk(cur, 5, `CR: ${modPerf('CR')}/5 • CSP: ${modPerf('CSP')}/5`);
    }
    default: return mk(0,1);
  }
}

function cqEnsureBadgeModal(){
  let bd = document.getElementById('badgeModalBackdrop');
  if(bd) return bd;
  bd = document.createElement('div');
  bd.id = 'badgeModalBackdrop';
  bd.className = 'modal-backdrop';
  bd.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="badgeModalTitle">
      <div class="hd">
        <div class="ico" id="badgeModalIco">🏅</div>
        <div>
          <div class="t" id="badgeModalTitle">Badge</div>
          <div class="small" id="badgeModalSub"></div>
        </div>
        <button class="x" id="badgeModalClose" aria-label="Fermer">×</button>
      </div>
      <div class="bd">
        <p id="badgeModalDesc"></p>
        <div class="metaRow">
          <span class="metaPill" id="badgeModalOwned"></span>
          <div class="bar" aria-label="Progression badge"><div id="badgeModalBar"></div></div>
          <span class="metaPill" id="badgeModalProg"></span>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(bd);

  const close = ()=>{
    bd.classList.remove('show');
  };
  bd.addEventListener('click', (e)=>{ if(e.target===bd) close(); });
  bd.querySelector('#badgeModalClose').addEventListener('click', close);
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') close(); });

  return bd;
}

function cqOpenBadgeModal(b){
  const store = cqEnsure(getStore());
  const owned = store.badges && store.badges[b.code];
  const bd = cqEnsureBadgeModal();
  const en = cqLang().startsWith('en');
  const ownedTxt = owned ? (en ? 'Unlocked' : 'Débloqué') : (en ? 'Locked' : 'Verrouillé');

  const prog = cqBadgeProgress(store, b.code);
  bd.querySelector('#badgeModalIco').textContent = b.ico || '🏅';
  bd.querySelector('#badgeModalTitle').textContent = b.title;
  bd.querySelector('#badgeModalSub').textContent = owned ? (en ? 'Unlocked' : 'Débloqué') : (en ? 'Keep going!' : 'Continue !');
  bd.querySelector('#badgeModalDesc').textContent = b.desc;
  bd.querySelector('#badgeModalOwned').textContent = ownedTxt;
  bd.querySelector('#badgeModalProg').textContent = `${prog.cur} / ${prog.target}${prog.extra ? ' • ' + prog.extra : ''}`;
  bd.querySelector('#badgeModalBar').style.width = `${Math.round(prog.pct*100)}%`;
  bd.classList.add('show');
}

function cqRenderBadges(listEl){
  if(!listEl) return;
  const store = cqEnsure(getStore());
  const owned = store.badges || {};
  const catalog = cqBadgeCatalog();
  listEl.innerHTML = '';
  catalog.forEach(b=>{
    const li = document.createElement('li');
    li.className = 'badge-tile ' + (owned[b.code] ? 'owned' : 'locked');
    li.setAttribute('tabindex','0');
    li.setAttribute('role','button');
    li.setAttribute('aria-label', b.title);
    li.innerHTML = `
      <div class="i">${b.ico || '🏅'}</div>
      <div class="t">${b.title}</div>
      <div class="d">${b.desc}</div>
    `;
    li.addEventListener('click', ()=> cqOpenBadgeModal(b));
    li.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key===' ') { e.preventDefault(); cqOpenBadgeModal(b); }});
    listEl.appendChild(li);
  });
}

// expose
window.CiviQuizV2 = {
  loadBank: cqLoadBank,
  addMistakes: cqAddMistakes,
  getMistakes: cqGetMistakes,
  clearMistakes: cqClearMistakes,
  recordExam: cqRecordExam,
  recordAnswer: cqRecordAnswer,
  masteryForModule: cqMasteryForModule,
  pickWeakQuestions: cqPickWeakQuestions,
  getQStats: cqGetQStats,
  badgeCount: cqBadgeCount,
  renderBadges: cqRenderBadges,
  badgeCatalog: cqBadgeCatalog,
  testTrophy: cqTestTrophy,
  sfx: cqSfx,
  markReviewed: (n=1)=>{
    const s = getStore();
    s._reviewCount = (s._reviewCount||0) + (n||1);
    cqUpdateBadges(s);
    setStore(s);
    return s._reviewCount;
  },
  unlockBadge: (code)=>{ const s=getStore(); const ok=cqAward(s, code); cqUpdateBadges(s); setStore(s); return ok; },
  setAdminMode: (on)=>{ localStorage.setItem('cq_admin', on?'1':'0'); },
  isAdminMode: ()=> localStorage.getItem('cq_admin')==='1',
  norm: cqNorm
};

document.addEventListener('DOMContentLoaded', ()=>{
  // Admin toggle via URL: ?admin=1 (enable) / ?admin=0 (disable)
  try{
    const sp = new URLSearchParams(location.search);
    if(sp.has('admin')){
      const v = sp.get('admin');
      localStorage.setItem('cq_admin', (v==='1' || v==='true') ? '1' : '0');
      sp.delete('admin');
      const q = sp.toString();
      history.replaceState({}, '', location.pathname + (q?('?'+q):''));
    }
  }catch(e){}

  // set language
  cqSetLang(cqLang());
  cqApplyLang();
  document.querySelectorAll('#langToggle').forEach(btn=>{
    btn.addEventListener('click', cqToggleLang);
  });

  try{ renderGlobalKPIs(); renderLevelBar(); cqHighlightNav(); }catch(e){ console.warn(e); }
  const bEl=document.querySelector('[data-kpi="badges"]'); if(bEl) bEl.textContent = (getStore().badges?Object.keys(getStore().badges).length:0);
  cqRenderBadges(document.getElementById('badgesGrid'));

  // Add Admin entry (only if enabled)
  try{
    const isAdmin = localStorage.getItem('cq_admin')==='1';
    if(isAdmin){
      document.querySelectorAll('nav.top').forEach(nav=>{
        if(!nav.querySelector('a[data-admin]')){
          const a=document.createElement('a');
          a.href='admin.html'; a.textContent='Admin'; a.setAttribute('data-admin','1');
          nav.appendChild(a);
        }
      });
      document.querySelectorAll('nav.bottom-nav').forEach(nav=>{
        if(!nav.querySelector('a[data-nav="admin"]')){
          const a=document.createElement('a');
          a.className='nav-item'; a.href='admin.html'; a.setAttribute('data-nav','admin');
          a.innerHTML='🧪<span>Admin</span>';
          nav.appendChild(a);
        }
      });
    }
  }catch(e){}
});
// (badge catalog is defined in cqBadgeCatalog())


// ---------- toasts + sfx ----------
function cqEnsureToastHost(){
  let host = document.querySelector('.toast-stack');
  if(!host){
    host = document.createElement('div');
    host.className = 'toast-stack';
    document.body.appendChild(host);
  }
  return host;
}

// ---- SFX (V5) : plus "cool" (chime / fail / trophy) ----
function cqAudio(){
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return null;
  const ctx = cqAudio._ctx || (cqAudio._ctx = new AC());
  if(ctx.state === 'suspended') { try{ ctx.resume(); }catch(e){} }
  return ctx;
}

function cqTone(ctx, {freq=440, type='sine', start=0, dur=0.12, vol=0.10, endVol=0.0001}={}){
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + 0.01);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, endVol), start + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(start);
  o.stop(start + dur + 0.03);
}

function cqSfx(type){
  const ctx = cqAudio();
  if(!ctx) return;
  const t = ctx.currentTime;

  if(type==='correct'){
    // accord majeur (petit chime)
    cqTone(ctx,{freq:523.25,type:'sine',start:t,dur:0.12,vol:0.09});
    cqTone(ctx,{freq:659.25,type:'sine',start:t+0.02,dur:0.12,vol:0.075});
    cqTone(ctx,{freq:783.99,type:'sine',start:t+0.04,dur:0.14,vol:0.065});
    try{navigator.vibrate && navigator.vibrate(16);}catch(e){}
  }
  if(type==='wrong'){
    // "thunk" soft + descente
    cqTone(ctx,{freq:196,type:'triangle',start:t,dur:0.14,vol:0.09});
    cqTone(ctx,{freq:146.83,type:'triangle',start:t+0.05,dur:0.18,vol:0.06});
    try{navigator.vibrate && navigator.vibrate([18,16,18]);}catch(e){}
  }
  if(type==='badge'){
    // trophée : 3 notes + sparkle
    cqTone(ctx,{freq:880,type:'sine',start:t,dur:0.10,vol:0.085});
    cqTone(ctx,{freq:988,type:'sine',start:t+0.10,dur:0.10,vol:0.075});
    cqTone(ctx,{freq:1174.66,type:'sine',start:t+0.20,dur:0.14,vol:0.07});
    cqTone(ctx,{freq:1760,type:'sine',start:t+0.24,dur:0.08,vol:0.03});
    try{navigator.vibrate && navigator.vibrate([12,18,12,18,12]);}catch(e){}
  }
}

// Toasts : file d'attente pour éviter de perdre des succès si plusieurs se débloquent d'un coup.
// Affiche jusqu'à 3 toasts simultanément, les suivants passent en file.
function cqToast(payload){
  cqToast._queue = cqToast._queue || [];
  const host = cqEnsureToastHost();
  cqToast._host = host;

  // Si déjà 3 visibles, on met en file d'attente
  if (host.children.length >= 3) {
    cqToast._queue.push(payload);
    return;
  }

  const el = document.createElement('div');
  const { title, sub, ico = '🏆', kind = 'badge' } = payload || {};
  el.className = `toast ${kind}`;
  el.innerHTML = `<div class=\"ico\">${ico}</div><div><p class=\"title\">${title || ''}</p>${sub ? `<p class=\"sub\">${sub}</p>` : ''}</div><span class=\"pill\">+1</span><button class=\"close\" type=\"button\" aria-label=\"Fermer\">✕</button>`;
  host.appendChild(el);

  const cleanupAndDrain = () => {
    try { el.remove(); } catch (e) {}
    try { cqToastDrain(); } catch (e) {}
  };

  const tFade = setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    el.style.transition = 'all .18s ease';
  }, 14800);
  const tKill = setTimeout(() => { cleanupAndDrain(); }, 15000);
  el.querySelector('.close')?.addEventListener('click', () => {
    clearTimeout(tFade);
    clearTimeout(tKill);
    cleanupAndDrain();
  });
}

function cqToastDrain(){
  const host = cqToast._host || cqEnsureToastHost();
  cqToast._queue = cqToast._queue || [];
  while (host.children.length < 3 && cqToast._queue.length) {
    const next = cqToast._queue.shift();
    cqToast(next);
  }
}

// Expose toast helper (utilisé par admin)
try{ window.CiviQuizV2 && (window.CiviQuizV2.toast = cqToast); }catch(e){}

function cqTestTrophy(code){
  try{
    const b = cqBadgeCatalog().find(x=>x.code===code) || cqBadgeCatalog()[0];
    if(!b) return;
    cqSfx('badge');
    cqToast({ title: cqT('Trophée débloqué','Badge unlocked') + ' : ' + b.title, sub: b.desc, ico: b.ico, kind:'badge' });
  }catch(e){}
}

if(!window.__cqBadgeListenerInstalled){
  window.__cqBadgeListenerInstalled = true;
  document.addEventListener('cq_badge_unlocked', (e)=>{
    try{
      const code = e.detail && e.detail.code;
      if(!code) return;
      const b = cqBadgeCatalog().find(x=>x.code===code);
      if(!b) return;
      cqSfx('badge');
      if(typeof cqToast === 'function'){
        cqToast({ title: cqT('Trophée débloqué','Badge unlocked') + ' : ' + b.title, sub: b.desc, ico: b.ico, kind:'badge' });
      }
    }catch(err){}
  });
}




// ---------- stability: live re-render on return / updates ----------
function cqRerender(){
  try{ renderGlobalKPIs(); }catch(e){}
  try{ if(renderDashboard._level) renderDashboard(renderDashboard._level); }catch(e){}
  try{ bindShortcutSeg(); }catch(e){}
}

// Home shortcuts (Mes faiblesses / Défi / Simulation)
function bindShortcutSeg(){
  const btns = [...document.querySelectorAll('[data-shortcut-level]')];
  const links = [...document.querySelectorAll('[data-shortcut-link]')];
  if(!btns.length || !links.length) return;

  // prevent duplicate listeners
  if(window.__cqShortcutSegBound) return;
  window.__cqShortcutSegBound = true;

  const getLevel = ()=>{
    const saved = localStorage.getItem('cq_shortcut_level');
    return (saved==='CSP' || saved==='CR') ? saved : 'CR';
  };
  const setLevel = (lvl)=>{
    localStorage.setItem('cq_shortcut_level', lvl);
    btns.forEach(b=>b.classList.toggle('isOn', b.getAttribute('data-shortcut-level')===lvl));
    links.forEach(a=>{
      const type = a.getAttribute('data-shortcut-link');
      const count = type==='weak' ? 15 : (type==='daily' ? 10 : 40);
      const mode = type==='sim' ? '&mode=end' : '';
      a.href = `exam.html?preset=${encodeURIComponent(type)}&level=${encodeURIComponent(lvl)}&count=${count}${mode}&autostart=0`;
    });
  };

  btns.forEach(b=>b.addEventListener('click', ()=> setLevel(b.getAttribute('data-shortcut-level'))));
  setLevel(getLevel());
}
document.addEventListener('DOMContentLoaded', ()=>{ cqApplyLang(); cqRerender(); });
window.addEventListener('pageshow', ()=>{ cqRerender(); });
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) cqRerender(); });
window.addEventListener('cq_store_updated', ()=>{ cqRerender(); });
window.addEventListener('storage', (ev)=>{ if(ev && ev.key==='civiquiz_store') cqRerender(); });