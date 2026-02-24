
(function(){
  const V2 = window.CiviQuizV2;
  if(!V2) return;

  const LETTERS=["A","B","C","D"];
  const MODULE_LABELS = {
    principes: "Principes & valeurs",
    institutions: "Institutions & politique",
    droits: "Droits & devoirs",
    histoire: "Histoire / géo / culture",
    vivre: "Vivre en France",
  };

  function shuffle(array){
    const arr=array.slice();
    for(let i=arr.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    return arr;
  }

  const el={
    mistakeCount: document.getElementById('mistakeCount'),
    mistakeList: document.getElementById('mistakeList'),
    startReviewBtn: document.getElementById('startReviewBtn'),
    clearBtn: document.getElementById('clearBtn'),
    reviewQuizCard: document.getElementById('reviewQuizCard'),
    doneCard: document.getElementById('doneCard'),
    counter: document.getElementById('counter'),
    scoreLive: document.getElementById('scoreLive'),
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
    againBtn: document.getElementById('againBtn')
  };

  const state={
    bank:[],
    pick:[],
    i:0,
    selected:[],
    checked:[],
    shuffledAnswers:[]
  };

  function score(){
    let s=0;
    for(let k=0;k<state.pick.length;k++){
      if(state.checked[k] && isCorrect(k)) s++;
    }
    return s;
  }
  function isCorrect(idx){
    const sh=state.shuffledAnswers[idx];
    const chosen=state.selected[idx];
    if(chosen==null) return false;
    return sh[chosen] && sh[chosen].correct===true;
  }
  function correctIndex(idx){
    return state.shuffledAnswers[idx].findIndex(a=>a.correct);
  }
  function showFeedback(){
    const idx=state.i;
    const q=state.pick[idx];
    const chosen=state.selected[idx];
    const ok=isCorrect(idx);
    const cIdx=correctIndex(idx);
    const correctLetter=LETTERS[cIdx] ?? '—';
    const chosenLetter=(chosen!=null) ? (LETTERS[chosen] ?? '—') : '—';

    el.feedback.className='feedback '+(ok?'good':'bad');
    el.feedback.style.display='block';
    el.feedbackTitle.textContent = ok ? '✅ Bonne réponse' : '❌ Mauvaise réponse';
    el.feedbackExplain.textContent = q.explain || '—';
    el.feedbackMore.textContent = `Ta réponse : ${chosenLetter} • Bonne réponse : ${correctLetter} • (${q.level} • ${MODULE_LABELS[q.module]||q.module})`;
  }
  function hideFeedback(){
    el.feedback.style.display='none';
    el.feedback.className='feedback';
  }

  function render(){
    const idx=state.i;
    const q=state.pick[idx];
    const sh=state.shuffledAnswers[idx];

    el.counter.textContent = `Question ${idx+1} / ${state.pick.length}`;
    el.scoreLive.textContent = `Score : ${score()}`;
    el.bar.style.width = `${((idx)/Math.max(1,state.pick.length-1))*100}%`;
    el.questionText.textContent=q.q;
    el.answersForm.innerHTML='';
    el.answersForm.classList.add('two-col');

    sh.forEach((ans,optIndex)=>{
      const id=`q${idx}_a${optIndex}`;
      const label=document.createElement('label');
      label.className='answer';
      label.setAttribute('for',id);

      const letter=document.createElement('div');
      letter.className='answer-letter';
      letter.textContent = LETTERS[optIndex] || '';

      const input=document.createElement('input');
      input.type='radio'; input.name='answer'; input.id=id;
      input.value=optIndex;
      input.checked = (state.selected[idx]===optIndex);
      input.disabled = state.checked[idx];
      input.addEventListener('change', ()=>{
        state.selected[idx]=optIndex;
        el.checkBtn.disabled=false;
        el.nextBtn.disabled=true;
        hideFeedback();
      });

      const span=document.createElement('span');
      span.textContent=ans.text;

      label.appendChild(letter);
      label.appendChild(input);
      label.appendChild(span);

      if(state.checked[idx]){
        if(ans.correct) label.classList.add('correct');
        if(state.selected[idx]===optIndex && !ans.correct) label.classList.add('wrong');
      }
      el.answersForm.appendChild(label);
    });

    el.prevBtn.disabled = (idx===0);
    el.checkBtn.disabled = (state.selected[idx]==null || state.checked[idx]);
    el.nextBtn.disabled = !state.checked[idx];

    if(state.checked[idx]) showFeedback(); else hideFeedback();
  }

  function collectMistakesToRemove(){
    // if user answers correctly this time, we can remove from mistakes list
    const fixedIds = [];
    for(let k=0;k<state.pick.length;k++){
      if(state.checked[k] && isCorrect(k)) fixedIds.push(state.pick[k].id);
    }
    return fixedIds;
  }

  function finish(){
    const s=score(), total=state.pick.length;
    el.reviewQuizCard.style.display='none';
    el.doneCard.style.display='block';
    el.finalScore.textContent = `Score : ${s} / ${total}`;

    // award review badges (central logic + trophy popup)
    try{
      if(total>=10 && s>0 && window.CiviQuizV2 && window.CiviQuizV2.markReviewed){
        window.CiviQuizV2.markReviewed(total);
      }
    }catch(e){}

    // remove fixed mistakes
    const fixed = new Set(collectMistakesToRemove());
    if(fixed.size){
      const ms = V2.getMistakes().filter(m=>!fixed.has(m.id));
      const store=JSON.parse(localStorage.getItem('civiquiz_store')||'{}');
      store.mistakes = ms;
      localStorage.setItem('civiquiz_store', JSON.stringify(store));
    }

    refresh();
  }

  function check(){
    const idx=state.i;
    if(state.selected[idx]==null) return;
    state.checked[idx]=true;
    [...el.answersForm.querySelectorAll('input')].forEach(i=>i.disabled=true);
    showFeedback();
    el.scoreLive.textContent=`Score : ${score()}`;
    el.checkBtn.disabled=true;
    el.nextBtn.disabled=false;
    if(state.checked.every(Boolean)) finish();
  }
  function next(){ if(state.i<state.pick.length-1){ state.i++; render(); } else finish(); }
  function prev(){ if(state.i>0){ state.i--; render(); } }

  function startReview(){
    const mistakes = V2.getMistakes();
    if(!mistakes.length){ alert("Aucune erreur à réviser 🎉"); return; }

    // build pool from bank by id
    const ids = new Set(mistakes.map(m=>m.id));
    const pool = state.bank.filter(q=>ids.has(q.id));
    const count = Math.min(20, pool.length);
    state.pick = shuffle(pool).slice(0,count);

    state.i=0;
    state.selected = Array(state.pick.length).fill(null);
    state.checked = Array(state.pick.length).fill(false);
    state.shuffledAnswers = state.pick.map(q=>shuffle(q.answers));

    el.doneCard.style.display='none';
    el.reviewQuizCard.style.display='block';
    el.reviewQuizCard.scrollIntoView({behavior:'smooth', block:'start'});
    render();
  }

  function quit(){
    if(confirm("Quitter la révision ?")){
      el.reviewQuizCard.style.display='none';
      el.doneCard.style.display='none';
    }
  }

  function refresh(){
    const mistakes=V2.getMistakes();
    el.mistakeCount.textContent = mistakes.length;
    document.querySelectorAll('[data-kpi="badges"]').forEach(x=>x.textContent = V2.badgeCount());
    el.mistakeList.innerHTML='';
    mistakes.slice(0,50).forEach(m=>{
      const li=document.createElement('li');
      li.className='item';
      li.innerHTML = `<div class="meta"><span class="badge ko">À revoir</span><strong>${m.q}</strong>
        <span class="badge">${m.level}</span><span class="badge">${MODULE_LABELS[m.module]||m.module}</span></div>
        <p style="margin:8px 0 0"><strong>Ta réponse :</strong> ${m.chosen||'—'} • <strong>Bonne :</strong> ${m.correct||'—'}<br/>
        <span class="small">${m.explain||''}</span></p>`;
      el.mistakeList.appendChild(li);
    });
  }

  async function init(){
    state.bank = await V2.loadBank();
    refresh();

    el.startReviewBtn.addEventListener('click', startReview);
    el.clearBtn.addEventListener('click', ()=>{
      if(confirm("Vider la liste des erreurs ?")){ V2.clearMistakes(); refresh(); }
    });
    el.checkBtn.addEventListener('click', check);
    el.nextBtn.addEventListener('click', next);
    el.prevBtn.addEventListener('click', prev);
    el.quitBtn.addEventListener('click', quit);
    el.againBtn.addEventListener('click', startReview);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
