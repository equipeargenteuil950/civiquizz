
(function(){
  const V2 = window.CiviQuizV2;
  if(!V2) return;

  // Exam page flag: keep badges UI hidden but allow toast trophies globally
  window.isExamMode = true;

  function sfx(type){
    if(window.cqSfx) return window.cqSfx(type);
    try{
      const AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return;
      const ctx = sfx._ctx || (sfx._ctx = new AC());
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type='sine';
      o.frequency.value = (type==='wrong')?220:740;
      g.gain.value = 0.06;
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + (type==='wrong'?0.10:0.07));
      if(navigator.vibrate){
        navigator.vibrate(type==='wrong'?[22,18,22]:18);
      }
    }catch(e){}
  }


  const LETTERS = ["A","B","C","D"];
  const MODULE_LABELS = {
    principes: "Principes & valeurs",
    institutions: "Institutions & politique",
    droits: "Droits & devoirs",
    histoire: "Histoire / géo / culture",
    vivre: "Vivre en France",
  };

  function shuffle(array){
    const arr = array.slice();
    for(let i=arr.length-1;i>0;i--){
      const j = Math.floor(Math.random()*(i+1));
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    return arr;
  }

  function fmtTime(sec){
    sec = Math.max(0, Math.floor(sec));
    const m = String(Math.floor(sec/60)).padStart(2,'0');
    const s = String(sec%60).padStart(2,'0');
    return `${m}

function modLabel(id){
  const map = {principes:'Principes', droits:'Droits', institutions:'Institutions', histoire:'Histoire', vivre:'Vie en France'};
  return map[id] || id;
}
:${s}`;
  }

  const el = {
    levelSel: document.getElementById('levelSel'),
    moduleChips: document.getElementById('moduleChips'),
    countSel: document.getElementById('countSel'),
    timerSel: document.getElementById('timerSel'),
    modeSel: document.getElementById('modeSel'),
    startBtn: document.getElementById('startBtn'),
    seedBtn: document.getElementById('seedBtn'),
    setupCard: document.getElementById('setupCard'),
    examHero: document.getElementById('examHero'),
    heroTime: document.getElementById('heroTime'),
    heroMeta: document.getElementById('heroMeta'),
    examCard: document.getElementById('examCard'),
    resultCard: document.getElementById('resultCard'),
    counter: document.getElementById('counter'),
    scoreLive: document.getElementById('scoreLive'),
    timerPill: document.getElementById('timerPill'),
    timerText: document.getElementById('timerText'),
    bar: document.getElementById('bar'),
    questionText: document.getElementById('questionText'),
    answersForm: document.getElementById('answersForm'),
    prevBtn: document.getElementById('prevBtn'),
    checkBtn: document.getElementById('checkBtn'),
    nextBtn: document.getElementById('nextBtn'),
    quitBtn: document.getElementById('quitBtn'),
    feedback: document.getElementById('feedback'),
    feedbackTitle: document.getElementById('feedbackTitle'),
    feedbackExplain: document.getElementById('feedbackExplain'),
    feedbackMore: document.getElementById('feedbackMore'),
    finalScore: document.getElementById('finalScore'),
    againBtn: document.getElementById('againBtn'),
    reviewList: document.getElementById('reviewList'),
    badgeList: document.getElementById('badgeList')
  };

  const state = {
    seed: Math.random().toString(36).slice(2),
    bank: [],
    pick: [],
    i: 0,
    selected: [],
    checked: [],
    shuffledAnswers: [],
    startAt: 0,
    timerMin: 0,
    timerId: null,
    remainingSec: 0,
    feedbackMode: 'end',
    autoNextId: null
  };

  function clearAutoNext(){
    if(state.autoNextId){
      clearTimeout(state.autoNextId);
      state.autoNextId = null;
    }
  }

  function kpi(){
    try{
      const s = JSON.parse(localStorage.getItem('civiquiz_store')||'{}');
      document.querySelectorAll('[data-kpi="streak"]').forEach(x=>x.textContent = s.streak || 0);
      document.querySelectorAll('[data-kpi="xp"]').forEach(x=>x.textContent = s.xp || 0);
      document.querySelectorAll('[data-kpi="badges"]').forEach(x=>x.textContent = Object.keys((s.badges||{})).length);
    }catch(e){}
  }

  function buildModuleChips(){
    el.moduleChips.innerHTML='';
    const mods = Object.keys(MODULE_LABELS);
    mods.forEach(m=>{
      const d=document.createElement('div');
      d.className='chip active';
      d.dataset.module=m;
      d.textContent=MODULE_LABELS[m];
      d.addEventListener('click', ()=>{
        d.classList.toggle('active');
      });
      el.moduleChips.appendChild(d);
    });
  }

  function applyPresetUI(presetRaw, levelRaw){
    const preset = String(presetRaw||'').toLowerCase();
    const level = String(levelRaw||'').toUpperCase();
    const titleEl = document.querySelector('.brand .title');
    const subEl = document.querySelector('.brand .subtitle');
    if(!titleEl || !subEl) return;

    const suffix = (level==='CR' || level==='CSP') ? ` — ${level}` : '';

    if(preset==='weak'){
      titleEl.textContent = `CiviQuiz — Mes faiblesses${suffix}`;
      subEl.textContent = 'Questions ratées / hésitantes / jamais vues • Révision ciblée';
      // réglages par défaut (si l'utilisateur n'a pas déjà choisi autre chose)
      if(el.typeSel && el.typeSel.value==='mixed') el.typeSel.value='training';
      if(el.modeSel && el.modeSel.value==='immediate'){} else if(el.modeSel) el.modeSel.value='immediate';
      if(el.timerSel && el.timerSel.value==='exam') el.timerSel.value='none';
    } else if(preset==='daily'){
      titleEl.textContent = `CiviQuiz — Défi du jour${suffix}`;
      subEl.textContent = '10 questions rapides • Bonus XP • Objectif : la régularité';
      if(el.countSel) el.countSel.value='10';
      if(el.typeSel && el.typeSel.value==='mixed') el.typeSel.value='training';
      if(el.modeSel) el.modeSel.value='immediate';
      if(el.timerSel && el.timerSel.value==='none') el.timerSel.value='soft';
    } else if(preset==='sim'){
      titleEl.textContent = `CiviQuiz — Simulation officielle${suffix}`;
      subEl.textContent = 'Strict : pas de retour arrière • Chrono • Résultat à la fin';
      if(el.typeSel) el.typeSel.value='sim';
      if(el.modeSel) el.modeSel.value='end';
      if(el.timerSel && el.timerSel.value==='none') el.timerSel.value='exam';
    } else {
      // défaut
      titleEl.textContent = `CiviQuiz — Mode Examen${suffix}`;
      subEl.textContent = 'Questions tirées au hasard • Timer • Score • Explications';
    }
  }

  function selectedModules(){
    return [...el.moduleChips.querySelectorAll('.chip.active')].map(x=>x.dataset.module);
  }

  function score(){
    let s=0;
    for(let k=0;k<state.pick.length;k++){
      if(state.checked[k] && isCorrect(k)) s++;
    }
    return s;
  }

  function ensureShuffled(idx){ return state.shuffledAnswers[idx]; }

  function correctIndex(idx){
    const shuffled=ensureShuffled(idx);
    return shuffled.findIndex(a=>a.correct);
  }

  function isCorrect(idx){
    const shuffled=ensureShuffled(idx);
    const chosen=state.selected[idx];
    if(chosen==null) return false;
    return shuffled[chosen] && shuffled[chosen].correct === true;
  }

  function showFeedback(){
    const idx=state.i;
    const q=state.pick[idx];
    const chosen=state.selected[idx];
    const ok=isCorrect(idx);
    const cIdx=correctIndex(idx);
    const correctLetter=LETTERS[cIdx] ?? '—';
    const chosenLetter=(chosen!=null) ? (LETTERS[chosen] ?? '—') : '—';

    el.feedback.className = 'feedback ' + (ok ? 'good' : 'bad');
    el.feedback.style.display='block';
    el.feedbackTitle.textContent = ok ? '✅ Bonne réponse' : '❌ Mauvaise réponse';
    el.feedbackExplain.textContent = q.explain || '—';
    el.feedbackMore.textContent = `Ta réponse : ${chosenLetter} • Bonne réponse : ${correctLetter} • (${q.level} • ${MODULE_LABELS[q.module]||q.module})`;
  }

  function hideFeedback(){
    el.feedback.style.display='none';
    el.feedback.className='feedback';
    el.feedbackTitle.textContent='';
    el.feedbackExplain.textContent='';
    el.feedbackMore.textContent='';
  }

  function render(){
    clearAutoNext();
    const idx=state.i;
    const q=state.pick[idx];
    const shuffled=ensureShuffled(idx);

    el.counter.textContent = `Question ${idx+1} / ${state.pick.length}`;
    if(el.heroMeta) el.heroMeta.textContent = `${idx+1}/${state.pick.length}`;
    el.scoreLive.textContent = `Score : ${score()}`;
    el.bar.style.width = `${((idx)/Math.max(1,state.pick.length-1))*100}%`;

    el.questionText.textContent = q.q;
    el.answersForm.innerHTML='';
    // layout 2 colonnes sur grand écran
    el.answersForm.classList.add('two-col');

    shuffled.forEach((ans,optIndex)=>{
      const id=`q${idx}_a${optIndex}`;
      const label=document.createElement('label');
      label.className='answer';
      label.setAttribute('for',id);

      // lettre A/B/C/D
      const letter=document.createElement('div');
      letter.className='answer-letter';
      letter.textContent = LETTERS[optIndex] || '';

      const input=document.createElement('input');
      input.type='radio';
      input.name='answer';
      input.id=id;
      input.value=optIndex;
      input.checked = (state.selected[idx]===optIndex);
      if(!state.checked[idx] && state.selected[idx]===optIndex) label.classList.add('selected');
      input.disabled = state.checked[idx];

      input.addEventListener('change', ()=>{
        state.selected[idx]=optIndex;
        [...el.answersForm.querySelectorAll("label.answer")].forEach(l=>l.classList.remove("selected"));
        label.classList.add("selected");
        el.checkBtn.disabled=false;
        el.nextBtn.disabled=true;
        hideFeedback();
      });

      const span=document.createElement('span');
      span.textContent=ans.text;

      label.appendChild(letter);
      label.appendChild(input);
      label.appendChild(span);

      // coloration après validation
      if(state.checked[idx]){
        if(ans.correct) label.classList.add('correct');
        if(state.selected[idx]===optIndex && !ans.correct) label.classList.add('wrong');
      }
      el.answersForm.appendChild(label);
    });

    el.prevBtn.disabled = (idx===0);
    el.checkBtn.disabled = (state.selected[idx]==null || state.checked[idx]);
    el.nextBtn.disabled = !state.checked[idx];

    // Styles des boutons : après validation, "Suivant" devient vert et "Valider" se grise.
    if(state.checked[idx]){
      el.nextBtn.classList.remove('secondary');
      el.nextBtn.classList.add('success');
      el.checkBtn.classList.add('secondary');
    } else {
      el.nextBtn.classList.remove('success');
      if(!el.nextBtn.classList.contains('secondary')) el.nextBtn.classList.add('secondary');
      el.checkBtn.classList.remove('secondary');
    }

    if(state.checked[idx]) showFeedback(); else hideFeedback();
  }

  function collectReview(includeAll){
    includeAll = (includeAll === true);

    const out=[];
    for(let k=0;k<state.pick.length;k++){
      if(!state.checked[k]) continue;
      if(!includeAll && isCorrect(k)) continue;
      const q=state.pick[k];
      const sh=ensureShuffled(k);
      const c=sh.find(a=>a.correct);
      const chosenIdx=state.selected[k];
      const chosen = (chosenIdx!=null) ? sh[chosenIdx] : null;
      out.push({
        id: q.id,
        level: q.level,
        module: q.module,
        q: q.q,
        correct: c ? c.text : '',
        chosen: chosen ? chosen.text : '',
        explain: q.explain || ''
      });
    }
    return out;
  }

  function finishExam(reason){
    clearAutoNext();
    stopTimer();
    const s=score();
    const total=state.pick.length;
    const durationSec = Math.round((Date.now()-state.startAt)/1000);

    // record mistakes + exam + badges
    try{ V2.addMistakes(collectReview(state.feedbackMode === "end")); }catch(e){}
    try{
      
  // Défi du jour : streak + bonus XP
  if(state.preset==="daily"){
    const store = V2.getStore();
    const today = new Date(); today.setHours(0,0,0,0);
    const last = store.daily && store.daily.lastDay ? new Date(store.daily.lastDay) : null;
    store.daily = store.daily || { streak:0, bestStreak:0, lastDay:null };
    if(!last){
      store.daily.streak = 1;
    } else {
      last.setHours(0,0,0,0);
      const diffDays = Math.round((today.getTime() - last.getTime())/86400000);
      if(diffDays===1) store.daily.streak += 1;
      else if(diffDays>1) store.daily.streak = 1;
    }
    store.daily.lastDay = new Date().toISOString();
    store.daily.bestStreak = Math.max(store.daily.bestStreak||0, store.daily.streak||0);
    store.xp = (store.xp||0) + 50;
    V2.setStore(store);
    if(store.daily.streak>=7){ try{ V2.unlockBadge("citoyen_assidu"); }catch(e){} }
  }
V2.recordExam({
        score:s, total,
        levels: el.levelSel.value,
        modules: selectedModules(),
        durationSec,
        mode: state.feedbackMode,
        reason: reason||'done'
      });
    }catch(e){}

    if(el.examHero) el.examHero.style.display='none';
    el.examCard.style.display='none';
    el.resultCard.style.display='block';
    el.finalScore.textContent = `Score : ${s} / ${total} — Temps : ${fmtTime(durationSec)}`;

    // Récap par thème
    const byModule = {};
    state.pick.forEach((q, idx) => {
      const mod = q.module || "autre";
      byModule[mod] = byModule[mod] || { ok:0, total:0 };
      byModule[mod].total += 1;
      if(state.checked[idx] && isCorrectIdx(idx)) byModule[mod].ok += 1;
    });
    const recapParts = Object.entries(byModule).map(([mod, v]) => `${modLabel(mod)} : ${v.ok}/${v.total}`);
    if(recapParts.length){
      el.finalScore.textContent += " — " + recapParts.join(" • ");
    }

    kpi();
    if(!window.isExamMode && el.badgeList) V2.renderBadges(el.badgeList);

    // show quick review list (only mistakes)
    const review = collectReview(state.feedbackMode === "end");
    el.reviewList.style.display = mistakes.length ? 'grid' : 'none';
    el.reviewList.innerHTML='';
    mistakes.slice(0,30).forEach(m=>{
      const li=document.createElement('li');
      li.className='item';
      li.innerHTML = `<div class="meta"><span class="badge ko">À revoir</span><strong>${m.q}</strong></div>
      <p style="margin:8px 0 0"><strong>Ta réponse :</strong> ${m.chosen||'—'} • <strong>Bonne :</strong> ${m.correct||'—'} — ${m.explain||''}</p>`;
      el.reviewList.appendChild(li);
    });
  }

  function check(){
    const idx=state.i;
    if(state.selected[idx]==null) return;
    state.checked[idx]=true;
    [...el.answersForm.querySelectorAll('input')].forEach(i=>i.disabled=true);
    if (state.feedbackMode === "instant") {
      showFeedback();
    } else {
      hideFeedback();
    }
    el.scoreLive.textContent = `Score : ${score()}`;
    el.checkBtn.disabled=true;
    el.nextBtn.disabled=false;

    // UI : "Suivant" devient vert, "Valider" se grise
    el.checkBtn.classList.add('secondary');
    el.nextBtn.classList.remove('secondary');
    el.nextBtn.classList.add('success');

    // Auto-avance après 10 secondes si l'utilisateur ne clique pas
    clearAutoNext();
    state.autoNextId = setTimeout(() => {
      if(state.i === idx && state.checked[idx] && !el.nextBtn.disabled){
        next();
      }
    }, 10000);

    if(state.feedbackMode==='instant'){
      // keep feedback visible and allow next
    }

    if(state.checked.every(Boolean)) finishExam('done');
  }

  function next(){
    clearAutoNext();
    if(state.i < state.pick.length-1){
      state.i++;
      render();
    }else{
      finishExam('done');
    }
  }
  function prev(){
    clearAutoNext();
    if(state.i>0){
      state.i--;
      render();
    }
  }

  function stopTimer(){
    if(state.timerId){
      clearInterval(state.timerId);
      state.timerId=null;
    }
  }

  function startTimer(minutes){
    stopTimer();
    if(!minutes) return;
    state.remainingSec = minutes*60;
    el.timerPill.style.display='inline-flex';
    el.timerText.textContent = fmtTime(state.remainingSec);
    if(el.heroTime) el.heroTime.textContent = fmtTime(state.remainingSec);
    state.timerId = setInterval(()=>{
      state.remainingSec -= 1;
      el.timerText.textContent = fmtTime(state.remainingSec);
      if(el.heroTime) el.heroTime.textContent = fmtTime(state.remainingSec);
      if(state.remainingSec<=0){
        stopTimer();
        finishExam('time');
      }
    }, 1000);
  }

  function sampleExamQuestions(){
    const level = el.levelSel.value;
    const mods = new Set(selectedModules());
    let pool = state.bank.slice();

    if(level !== 'BOTH'){
      pool = pool.filter(x=>x.level===level);
    }
    pool = pool.filter(x=>mods.has(x.module));

    const count = Math.min(parseInt(el.countSel.value,10)||20, pool.length);
    // deterministic-ish shuffle using seed
    const seeded = pool.map((q,idx)=>({q, r: hash(state.seed + '|' + q.id + '|' + idx)}))
                       .sort((a,b)=>a.r-b.r)
                       .map(x=>x.q);
    return seeded.slice(0,count);
  }

  function hash(str){
    // simple string hash -> [0,1)
    let h=2166136261;
    for(let i=0;i<str.length;i++){
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h>>>0) / 4294967296;
  }

  function start(){
    state.feedbackMode = el.modeSel.value;
    state.pick = sampleExamQuestions();
    if(state.pick.length < 5){
      alert("Pas assez de questions avec ces filtres.");
      return;
    }

    // shuffle answers once at start (stable)
    state.i=0;
    state.selected = Array(state.pick.length).fill(null);
    state.checked = Array(state.pick.length).fill(false);
    state.shuffledAnswers = state.pick.map(q=>shuffle(q.answers));
    state.startAt = Date.now();
    state.timerMin = parseInt(el.timerSel.value,10)||0;

    el.resultCard.style.display='none';
    if(el.examHero) el.examHero.style.display='block';
    el.examCard.style.display='block';
    el.examCard.scrollIntoView({behavior:'smooth', block:'start'});

    startTimer(state.timerMin);
    render();
  }

  function quit(){
    if(confirm("Quitter l'examen ? Le score ne sera pas enregistré.")){
      stopTimer();
      if(el.examHero) el.examHero.style.display='none';
      el.examCard.style.display='none';
      el.resultCard.style.display='none';
      el.setupCard.scrollIntoView({behavior:'smooth', block:'start'});
    }
  }

  function newSeed(){
    state.seed = Math.random().toString(36).slice(2);
    el.seedBtn.textContent = "Nouveau tirage ✓";
    setTimeout(()=>el.seedBtn.textContent="Nouveau tirage", 900);
  }

  async function init(){
    // ✅ Charge la banque en premier (évite les erreurs en auto-start)
    try{
      state.bank = await V2.loadBank();
    }catch(e){
      alert("Impossible de charger la banque de questions.");
      console.error(e);
      return;
    }

    buildModuleChips();

    // Pré-remplissage via URL (ex: exam.html?preset=weak&level=CR&count=20&autostart=1)
    try{
      const p = new URLSearchParams(location.search);
      const level = p.get("level");
      const preset = p.get("preset");
      const mode = p.get("mode");
      const count = p.get("count");
      const modules = p.get("modules");
      if(level && el.levelSel) el.levelSel.value = level;
      if(preset && el.presetSel) el.presetSel.value = preset;
      if(mode && el.modeSel) el.modeSel.value = mode;
      if(count && el.countSel) el.countSel.value = String(count);
      if(modules){
        const wanted = new Set(modules.split(",").map(s=>s.trim()).filter(Boolean));
        [...el.modulesWrap.querySelectorAll("input[type=checkbox]")].forEach(cb=>{
          if(wanted.has(cb.value)) cb.checked = true;
        });
      }
      // UI preset (titre/sous-titre + réglages par défaut)
      applyPresetUI(preset, level);
      if(p.get("autostart")==="1") start();
    }catch(e){}
    kpi();
    if(!window.isExamMode && el.badgeList) V2.renderBadges(el.badgeList);

    el.startBtn.addEventListener('click', start);
    el.seedBtn.addEventListener('click', newSeed);
    el.checkBtn.addEventListener('click', check);
    el.nextBtn.addEventListener('click', next);
    el.prevBtn.addEventListener('click', prev);
    el.quitBtn.addEventListener('click', quit);
    el.againBtn.addEventListener('click', ()=>{ newSeed(); start(); });

    // keyboard shortcuts
    document.addEventListener('keydown', (ev)=>{
      if(el.examCard.style.display==='none') return;
      if(ev.key==='Enter'){ if(!el.checkBtn.disabled) check(); else if(!el.nextBtn.disabled) next(); }
      if(ev.key==='ArrowRight'){ if(!el.nextBtn.disabled) next(); }
      if(ev.key==='ArrowLeft'){ if(!el.prevBtn.disabled) prev(); }
    });
  }

  document.addEventListener('DOMContentLoaded', init);

  window.addEventListener('beforeunload', ()=>{ try{ window.isExamMode = false; }catch(e){} });
})();
