
(function(){
  const V2 = window.CiviQuizV2;
  if(!V2) return;

  const el = {
    levelSel: document.getElementById('levelSel'),
    moduleSel: document.getElementById('moduleSel'),
    qSearch: document.getElementById('qSearch'),
    countTxt: document.getElementById('countTxt'),
    bankList: document.getElementById('bankList'),
    onlyWrongBtn: document.getElementById('onlyWrongBtn')
  };

  const MODULE_LABELS = {
    principes: "Principes & valeurs",
    institutions: "Institutions & politique",
    droits: "Droits & devoirs",
    histoire: "Histoire / géo / culture",
    vivre: "Vivre en France",
  };

  const state = {
    bank: [],
    onlyWrong: false
  };

  function option(text,val){
    const o=document.createElement('option');
    o.value=val; o.textContent=text;
    return o;
  }

  function buildModules(){
    const mods = [...new Set(state.bank.map(q=>q.module))].sort();
    el.moduleSel.innerHTML='';
    el.moduleSel.appendChild(option('Tous','ALL'));
    mods.forEach(m=>{
      el.moduleSel.appendChild(option(MODULE_LABELS[m]||m, m));
    });
  }

  function matches(q, term){
    if(!term) return true;
    const t=V2.norm(term);
    const hay = V2.norm(q.q + ' ' + (q.explain||'') + ' ' + (q.answers||[]).map(a=>a.text).join(' '));
    return hay.includes(t);
  }

  function getWrongSet(){
    const ms = V2.getMistakes();
    return new Set(ms.map(m=>m.id));
  }

  function render(){
    const level = el.levelSel.value;
    const mod = el.moduleSel.value;
    const term = el.qSearch.value.trim();

    let arr = state.bank.slice();

    if(level !== 'BOTH') arr = arr.filter(x=>x.level===level);
    if(mod !== 'ALL') arr = arr.filter(x=>x.module===mod);
    if(term) arr = arr.filter(x=>matches(x, term));

    if(state.onlyWrong){
      const wrong = getWrongSet();
      arr = arr.filter(x=>wrong.has(x.id));
    }

    el.countTxt.textContent = arr.length;
    el.bankList.innerHTML='';

    const wrongSet = getWrongSet();

    arr.slice(0,200).forEach(q=>{
      const li=document.createElement('li');
      li.className='item';
      const tag = wrongSet.has(q.id) ? '<span class="badge ko">Erreur</span>' : '<span class="badge ok">OK</span>';
      li.innerHTML = `
        <div class="meta">
          ${tag}
          <strong>${q.q}</strong>
          <span class="badge">${q.level}</span>
          <span class="badge">${MODULE_LABELS[q.module]||q.module}</span>
        </div>
        <p style="margin:8px 0 0"><strong>Réponse :</strong> ${(q.answers||[]).find(a=>a.correct)?.text || '—'}<br/>
        <span class="small">${q.explain||''}</span></p>
      `;
      el.bankList.appendChild(li);
    });

    if(arr.length > 200){
      const li=document.createElement('li');
      li.className='item';
      li.innerHTML = `<div class="meta"><span class="badge">Info</span><strong>Affichage limité à 200 résultats</strong></div>`;
      el.bankList.appendChild(li);
    }
  }

  async function init(){
    state.bank = await V2.loadBank();
    buildModules();

    el.levelSel.addEventListener('change', render);
    el.moduleSel.addEventListener('change', render);
    el.qSearch.addEventListener('input', ()=>{ window.clearTimeout(state.t); state.t=setTimeout(render, 120); });

    el.onlyWrongBtn.addEventListener('click', ()=>{
      state.onlyWrong = !state.onlyWrong;
      el.onlyWrongBtn.textContent = state.onlyWrong ? 'Afficher toute la banque' : 'Afficher seulement mes erreurs';
      render();
    });

    render();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
