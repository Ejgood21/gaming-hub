(() => {
  let expanded=false,catalogSignature='',exploring=false,lastComp=state.activeComp?.id||'',unitCost=0,specialType='all',suggestionsHTML='',alternativeHTML='';
  const panel=document.createElement('section');panel.id='comp-finder';panel.className='panel comp-finder';panel.setAttribute('aria-label','Explore builds');
  panel.innerHTML=`<div class="explore-inputs">
    <div class="explore-board">
      <div class="unit-search-row">
        <label class="visuallyhidden" for="explore-unit-search">Add a champion</label>
        <input id="explore-unit-search" class="search" placeholder="Enter current champions" autocomplete="off" type="search" aria-controls="explore-unit-results">
        <button id="explore-browse" class="quiet">Browse</button>
        <div id="explore-unit-results" class="unit-search-results" hidden></div>
      </div>
      <div id="explore-current-units" class="current-units"></div>
    </div>
    <div class="explore-inventory">
      <div class="finder-controls"><select id="first-augment"></select></div>
      <div class="owned-search-row">
        <div class="owned-search-wrap">
          <label class="visuallyhidden" for="owned-item-search">Add an owned completed item</label>
          <input id="owned-item-search" class="search" type="search" placeholder="Enter owned items" autocomplete="off" aria-controls="owned-item-results">
          <div id="owned-item-results" hidden></div>
        </div>
        <button id="explore-items-open" class="quiet">Browse all</button>
      </div>
      <div id="explore-owned-items"></div>
    </div>
  </div>
  <details id="opener-guide" class="finder-method" hidden><summary>${esc(OpenerGuidance.label)}</summary><div></div></details>
  <label class="visuallyhidden" for="finder-goal-search">Search comps or champions</label>
  <input class="search" id="finder-goal-search" type="search" placeholder="Search comps or champions…" aria-controls="finder-goal-results">
  <div id="finder-goal-results" hidden></div>
  <div id="finder-ranked"><p id="finder-tier-notice" class="finder-note"></p><div class="finder-list-heading"><strong></strong></div><div id="comp-suggestions"></div><button id="finder-more" class="quiet"></button></div>
  <details class="finder-method"><summary>How this is ranked</summary><p>Builds are ranked by Academy tier and how well they fit what you have, with Academy builds for your emblems first.</p></details>`;
  document.querySelector('.workspace').prepend(panel);
  const openerGuide=panel.querySelector('#opener-guide');
  const openerContent=openerGuide.querySelector('div');
  const exploreInputs=panel.querySelector('.explore-inputs');
  const boardEditor=exploreInputs.querySelector('.explore-board');
  const planEditor=document.createElement('details');
  planEditor.className='panel plan-champions';
  planEditor.innerHTML='<summary>Edit current champions</summary>';
  panel.before(planEditor);
  const alternatives=document.createElement('section');
  alternatives.className='panel pivot-section';
  alternatives.setAttribute('aria-labelledby','comp-alternative-title');
  alternatives.innerHTML='<div><h2 id="comp-alternative-title">No better fit yet</h2><p id="comp-alternative-status"></p></div><button type="button" data-choose-comp="" hidden></button>';
  panel.after(alternatives);
  const alternativeTitle=alternatives.querySelector('h2');
  const alternativeButton=alternatives.querySelector('button');
  const compFit=document.getElementById('comp-fit');
  const alternativeStatus=alternatives.querySelector('p');
  const mode=document.createElement('button');mode.id='explore-mode';mode.className='quiet';mode.textContent='Explore builds';document.querySelector('.actions').prepend(mode);
  mode.addEventListener('click',()=>{
    exploring=!exploring;draw();
    if(exploring)panel.scrollIntoView({block:'start'});
  });
  const select=panel.querySelector('select');select.innerHTML='<option value="">Not chosen yet</option>';
  const picker=IconUI.picker(select,'augment','First augment',query=>AugmentAdvisor.searchNotice(query));
  select.addEventListener('change',()=>{
    const id=select.value,augment=CompFinder.augment(id);
    if(id.startsWith('reference:')){
      select.value=state.firstAugment||'';
      AugmentUI.open(undefined,id);
      return;
    }
    if(augment&&id!==state.firstAugment&&!AugmentAdvisor.eligible(augment,0)){
      select.value=state.firstAugment||'';
      AugmentUI.open(0,id);
      return;
    }
    mutate(()=>{state.firstAugment=id;state.chosenAugments||=['','',''];state.chosenAugments[0]=id;},'First augment updated.');
  });
  panel.querySelector('#finder-more').addEventListener('click',()=>{expanded=!expanded;draw();});
  const goalSearch=panel.querySelector('#finder-goal-search'),goalResults=panel.querySelector('#finder-goal-results');
  let goalResultsHTML='';
  function drawGoalSearch(){
    const query=goalSearch.value.trim();
    panel.querySelector('#finder-ranked').hidden=!!query;
    goalResults.hidden=!query;
    if(!query)return;
    const rows=CompFinder.searchGoals(state,query);
    const next=rows.map(({guide,selectable,gateReason})=>
      `<article class="comp-suggestion"><div class="finder-comp"><div class="finder-titleline">${IconUI.comp(guide)}<h3>${esc(guide.title)}</h3>${academyTierBadges(guide)}</div>
        ${gateReason?`<p class="finder-note">${esc(gateReason)}</p>`:''}</div>
        <button data-choose-comp="${esc(guide.id)}" data-manual-goal aria-label="Choose ${esc(guide.title)}"
          ${selectable?'':'disabled title="This guide’s items are not available yet."'}>Aim here</button></article>`
    ).join('')||`<p class="finder-note" role="status">${Academy.isCurrent()?'No matching comps.':'Refresh live data to search current comps.'}</p>`;
    if(next!==goalResultsHTML){goalResultsHTML=next;goalResults.innerHTML=next;}
  }
  goalSearch.addEventListener('input',drawGoalSearch);
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-choose-comp]');if(!b||b.disabled)return;
    const dialog=b.closest('dialog');
    const scrollToPlan=panel.contains(b)||dialog||b.closest('#holder-advice');
    try{
      mutate(()=>{
        CompFinder.choose(state,b.dataset.chooseComp,{allowUnmetRequirements:b.hasAttribute('data-manual-goal')});
        exploring=false;
        goalSearch.value='';
      },'Academy plan loaded. Board and inventory kept.');
      dialog?.close();
      if(scrollToPlan)window.scrollTo(0,0);
      showSeraphineReminder();
    }catch(err){toast(err.message);}
  });
  const unitsDialog=document.createElement('dialog');unitsDialog.id='explore-unit-dialog';unitsDialog.setAttribute('aria-labelledby','unit-dialog-title');
  unitsDialog.innerHTML='<div class="modal-heading"><h2 id="unit-dialog-title">Your champions</h2><button data-close="explore-unit-dialog" aria-label="Close champion picker">×</button></div><input class="search" id="unit-dialog-search" type="search" placeholder="Find a champion…" aria-label="Find a champion"><div id="unit-costs" class="explore-tabs" role="group" aria-label="Champion cost"></div><div id="unit-dialog-list" class="unit-catalog"></div><p class="finder-note">Click to add or remove. Set stars on your board.</p>';
  document.body.append(unitsDialog);
  const itemsDialog=document.createElement('dialog');itemsDialog.id='explore-item-dialog';itemsDialog.setAttribute('aria-labelledby','explore-item-title');
  itemsDialog.innerHTML='<div class="modal-heading"><h2 id="explore-item-title">Items you own</h2><button data-close="explore-item-dialog" aria-label="Close owned item picker">×</button></div><input class="search" id="explore-item-search" type="search" placeholder="Find an item…" aria-label="Find an owned item"><div id="explore-item-tabs" class="explore-tabs" role="group" aria-label="Item type"></div><div id="explore-item-list" class="special-catalog"></div><p class="finder-note">Record items you already own. One click per copy; components stay unchanged.</p>';
  document.body.append(itemsDialog);
  const search=panel.querySelector('#explore-unit-search'),results=panel.querySelector('#explore-unit-results');
  function unitButton(c,attr='data-add-unit'){
    const selected=(state.currentUnits||[]).some(u=>u.apiName===c.apiName);
    const goal=CompFinder.goalGuide(state);
    const target=goal?.finalComp.find(u=>u.apiName===c.apiName);
    const stars=state.currentUnits?.find(u=>u.apiName===c.apiName)?.stars||0;
    const flag=target&&stars<(target.stars||1)?`<small class="goal-shop-flag" title="${esc(goal.title)}">${stars?'Upgrade':'Goal unit'}</small>`:'';
    return `<button ${attr}="${esc(c.apiName)}" class="unit-pick cost-${c.cost}" ${attr==='data-toggle-unit'?`aria-pressed="${selected}"`:''} aria-label="${attr==='data-toggle-unit'&&selected?'Remove':'Add'} ${esc(c.name)}"><span>${IconUI.champion(c.apiName)}${selected?'<b>✓</b>':''}</span><span>${esc(c.name)}${flag}</span><small>${c.cost}g</small></button>`;
  }
  function drawSearch(){const q=Academy.normalizeName(search.value);results.hidden=!q;results.innerHTML=q?CompFinder.champions().filter(c=>Academy.normalizeName(c.name).includes(q)).slice(0,12).map(c=>unitButton(c)).join('')||'<p class="finder-note">No champions found.</p>':'';}
  function drawUnitDialog(){
    const q=Academy.normalizeName(document.getElementById('unit-dialog-search').value);
    document.getElementById('unit-costs').innerHTML=[0,1,2,3,4,5].map(n=>`<button data-unit-cost="${n}" aria-pressed="${n===unitCost}">${n?n+'g':'All'}</button>`).join('');
    document.getElementById('unit-dialog-list').innerHTML=CompFinder.champions().filter(c=>(!unitCost||c.cost===unitCost)&&Academy.normalizeName(c.name).includes(q)).map(c=>unitButton(c,'data-toggle-unit')).join('')||'<p class="finder-note">No champions found.</p>';
  }
  function drawItemsDialog(){
    const q=Academy.normalizeName(document.getElementById('explore-item-search').value);
    document.getElementById('explore-item-tabs').innerHTML=[['all','All'],['craftables','Standard'],['emblems','Emblems'],['radiants','Radiant'],['ornns','Artifacts'],['others','Other']].map(([id,name])=>`<button data-special-type="${id}" aria-pressed="${specialType===id}">${name}</button>`).join('');
    const found=CompFinder.ownedCatalog().filter(i=>(specialType==='all'||i.type===specialType)&&Academy.normalizeName(i.name).includes(q));
    document.getElementById('explore-item-list').innerHTML=found.flatMap(i=>{const id=i.id;if(!byId[id])return [];const count=state.queue.filter(q=>q.done&&q.item===id).length;
      return [`<button class="special-pick" data-owned-add="${esc(id)}" aria-label="Add owned ${esc(i.name)}${count?', '+count+' already recorded':''}" title="${esc(i.name)}">${icon(id)}<span>${esc(i.name.replace(/^Radiant /,''))}</span>${count?`<b>×${count}</b>`:''}</button>`];}).join('')||'<p class="finder-note">No matching items in this category.</p>';
  }
  const ownedSearch=document.getElementById('owned-item-search'),ownedResults=document.getElementById('owned-item-results');
  function drawOwnedSearch(){
    const q=Academy.normalizeName(ownedSearch.value);ownedResults.hidden=!q;
    const labels={craftables:'Standard',radiants:'Radiant',ornns:'Artifact',emblems:'Emblem',others:'Other'};
    const found=CompFinder.ownedCatalog().filter(i=>Academy.normalizeName(i.name).includes(q)).sort((a,b)=>Number(!Academy.normalizeName(a.name).startsWith(q))-Number(!Academy.normalizeName(b.name).startsWith(q))||a.name.localeCompare(b.name)).slice(0,10);
    ownedResults.innerHTML=q?found.map(i=>`<button data-owned-quick="${esc(i.id)}" aria-label="Record owned ${esc(i.name)}">${icon(i.id)}<span>${esc(i.name)}</span><small>${labels[i.type]||'Other'}</small></button>`).join('')||'<p class="finder-note">No matching items. Try the item name or Browse all.</p>':'';
  }
  function receiveOwned(id){if(!byId[id])return;mutate(()=>{const q=state.queue.find(q=>!q.done&&q.item===id&&Academy.canEquip(state,q.champion,id));if(q)OfflineTracker.receive(state,q);else state.queue.push({uid:crypto.randomUUID(),item:id,done:true,received:true,used:{},usedSources:{},champion:''});},byId[id].name+' recorded.');}
  ownedSearch.addEventListener('input',drawOwnedSearch);
  ownedSearch.addEventListener('keydown',e=>{if(e.key==='Enter'){const b=ownedResults.querySelector('button');if(b){e.preventDefault();b.click();}}else if(e.key==='Escape'){ownedSearch.value='';drawOwnedSearch();}else if(e.key==='ArrowDown'){e.preventDefault();ownedResults.querySelector('button')?.focus();}});
  search.addEventListener('input',drawSearch);
  search.addEventListener('keydown',e=>{if(e.key==='Enter'){const b=results.querySelector('button');if(b){e.preventDefault();b.click();}}else if(e.key==='Escape'){search.value='';drawSearch();}else if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus();}});
  panel.querySelector('#explore-browse').addEventListener('click',()=>{unitCost=0;document.getElementById('unit-dialog-search').value='';drawUnitDialog();unitsDialog.showModal();document.getElementById('unit-dialog-search').focus();});
  panel.querySelector('#explore-items-open').addEventListener('click',()=>{specialType='all';document.getElementById('explore-item-search').value='';drawItemsDialog();itemsDialog.showModal();document.getElementById('explore-item-search').focus();});
  document.getElementById('unit-dialog-search').addEventListener('input',drawUnitDialog);document.getElementById('explore-item-search').addEventListener('input',()=>{specialType='all';drawItemsDialog();});
  document.addEventListener('click',e=>{
    let b=e.target.closest('[data-add-unit]');if(b){mutate(()=>CompFinder.addUnit(state,b.dataset.addUnit),'Champion added.');search.value='';drawSearch();search.focus();}
    b=e.target.closest('[data-toggle-unit]');if(b){const id=b.dataset.toggleUnit;mutate(()=>{if((state.currentUnits||[]).some(u=>u.apiName===id))state.currentUnits=state.currentUnits.filter(u=>u.apiName!==id);else CompFinder.addUnit(state,id);},'Board updated.');}
    b=e.target.closest('[data-unit-stars]');if(b)mutate(()=>{const u=state.currentUnits?.find(u=>u.apiName===b.dataset.unit);if(u)u.stars=Number(b.dataset.unitStars);},'Star level updated.');
    b=e.target.closest('[data-unit-remove]');if(b)mutate(()=>{state.currentUnits=(state.currentUnits||[]).filter(u=>u.apiName!==b.dataset.unitRemove);},'Champion removed.');
    b=e.target.closest('[data-unit-cost]');if(b){unitCost=Number(b.dataset.unitCost);drawUnitDialog();}
    b=e.target.closest('[data-special-type]');if(b){specialType=b.dataset.specialType;drawItemsDialog();}
    b=e.target.closest('[data-owned-add]');if(b)receiveOwned(b.dataset.ownedAdd);
    b=e.target.closest('[data-owned-quick]');if(b){receiveOwned(b.dataset.ownedQuick);ownedSearch.value='';drawOwnedSearch();ownedSearch.focus();}
    if(!e.target.closest('.owned-search-wrap'))ownedResults.hidden=true;
    b=e.target.closest('[data-owned-remove]');if(b)mutate(()=>{state.queue=state.queue.filter(q=>q.uid!==b.dataset.ownedRemove);},'Owned item removed. Undo to restore.');
    if(!e.target.closest('.explore-board'))results.hidden=true;
  });
  document.addEventListener('error',e=>{if(!e.target.classList?.contains('augment-icon'))return;const fallback=document.createElement('span');fallback.className='augment-icon augment-fallback';fallback.textContent='✦';fallback.setAttribute('aria-hidden','true');e.target.replaceWith(fallback);},true);
  const chips=ids=>ids.map(id=>`<span class="finder-item" title="${esc(byId[id]?.name||id)}" aria-label="${esc(byId[id]?.name||id)}">${icon(id)}</span>`).join('');
  const unitChips=units=>units.map(u=>`<span class="fit-unit" title="${esc(u.name)} ${u.stars}★${u.targetStars&&u.targetStars>u.stars?' → target '+u.targetStars+'★':''}" aria-label="${esc(u.name)}, ${u.stars} stars">${IconUI.champion(u.apiName)}<b>${u.stars}★</b></span>`).join('');
  function drawBoard(){
    const units=CompFinder.units(state);
    document.getElementById('explore-current-units').innerHTML=units.map(u=>`<div class="current-unit"><div>${IconUI.champion(u.apiName)}<strong>${esc(u.name)}</strong><button class="unit-remove" data-unit-remove="${esc(u.apiName)}" aria-label="Remove ${esc(u.name)}">×</button></div><div class="unit-stars" role="group" aria-label="${esc(u.name)} star level">${[1,2,3].map(n=>`<button data-unit-stars="${n}" data-unit="${esc(u.apiName)}" data-focus="unit-${esc(u.apiName)}-${n}" aria-pressed="${u.stars===n}" aria-label="${esc(u.name)} ${n} star${n>1?'s':''}">${n}★</button>`).join('')}</div></div>`).join('');
    if(unitsDialog.open)drawUnitDialog();drawSearch();
  }
  function draw(metaOnly=false){
    const comp=state.activeComp?.id||'';if(comp!==lastComp){exploring=false;lastComp=comp;}
    panel.hidden=!!state.activeComp&&!exploring;mode.hidden=!state.activeComp;mode.textContent=exploring?'Back to plan':'Explore builds';mode.setAttribute('aria-pressed',String(exploring));
    unitsDialog.querySelector('h2').textContent=CompFinder.goalGuide(state)
      ?`Shop flags · ${Academy.compHeading(CompFinder.goalGuide(state))}`:'Your champions · live goal unavailable';
    planEditor.hidden=!panel.hidden;
    const editorParent=panel.hidden?planEditor:exploreInputs;
    if(boardEditor.parentElement!==editorParent){
      if(panel.hidden)planEditor.append(boardEditor);
      else exploreInputs.prepend(boardEditor);
    }
    if(!metaOnly)drawBoard();
    document.querySelector('.climb-layout').classList.toggle('exploring-plan',!!state.activeComp&&exploring);
    alternatives.hidden=!state.activeComp;
    const current=Academy.currentGuide(state),guide=current||Academy.guide(state);
    const tierOnly=!CompFinder.fitInputs(state).length;
    const fit=current&&CompFinder.evaluate(state,current);
    compFit.hidden=!state.activeComp;
    const tier=fit?.unlocked?'X · Unlocked':guide?.tier==='X'&&fit?'X · Situational':guide?.tier;
    compFit.innerHTML=tier?academyTierBadges(guide,tier):'';
    if(fit?.selectable)compFit.dataset.fitScore=fit.fitScore;
    else delete compFit.dataset.fitScore;
    const lock=CompFinder.anchorLock(state);
    const alternative=lock?null:CompFinder.alternative(state)?.guide;
    alternativeTitle.textContent=lock?'Locked in by '+lock:alternative?'A better fit for your game':'No better fit yet';
    alternativeStatus.hidden=!!lock||!!alternative;
    alternativeStatus.textContent=lock||alternative?'':!Academy.isCurrent()
      ?'Refresh live data to compare your plan with other comps.'
      :tierOnly?'Record items or augments to compare builds.':'Record more items or augments to check again.';
    alternativeButton.hidden=!alternative;
    alternativeButton.dataset.chooseComp=alternative?.id||'';
    const nextAlternative=alternative?`<span class="inline-entity">${IconUI.comp(alternative)}<span>Pivot to ${esc(alternative.title)}</span></span>`:'';
    if(nextAlternative!==alternativeHTML){alternativeHTML=nextAlternative;alternativeButton.innerHTML=nextAlternative;}
    if(!metaOnly){
      const openers=OpenerGuidance.forPlan(state);
      openerGuide.hidden=!openers.length;
      openerContent.innerHTML=openers.length
        ? `<ul>${openers.map(text=>`<li>${esc(text)}</li>`).join('')}</ul><p><a href="${esc(OpenerGuidance.source)}" target="_blank" rel="noopener">BunnyMuffins ↗</a></p>`
        : '';
    }
    if(panel.hidden){picker.close();return;}
    if(!metaOnly)document.getElementById('explore-owned-items').innerHTML=state.queue.filter(q=>q.done).map(q=>{
      const name=esc(byId[q.item].name), item=Academy.itemInfo(q.item);
      const art=item?.type==='emblems'
        ? `<button class="owned-emblem" data-explore-emblem="${esc(item.apiName)}" aria-haspopup="dialog" aria-label="Explore ${name}">${icon(q.item)}</button>`
        : icon(q.item);
      return `<span class="explore-owned" title="${name}">${art}<button data-owned-remove="${esc(q.uid)}" aria-label="Remove owned ${name}">×</button></span>`;
    }).join('');
    if(itemsDialog.open&&!metaOnly)drawItemsDialog();
    const selected=state.firstAugment||'';
    const catalog=CompFinder.augments().map(a=>({...a,value:a.ids.includes(selected)?selected:a.apiName}));
    catalog.push(...AugmentAdvisor.references().map(a=>({...a,value:a.apiName})));
    const signature=JSON.stringify(catalog.map(a=>[a.value,a.name]))+'|'+selected;
    if(signature!==catalogSignature){
      catalogSignature=signature;
      select.innerHTML='<option value="">Not chosen yet</option>'+catalog.map(a=>`<option value="${esc(a.value)}">${esc(a.name)}</option>`).join('');
      if(selected&&!catalog.some(a=>a.value===selected))select.insertAdjacentHTML('beforeend',`<option value="${esc(selected)}">Saved augment (unavailable)</option>`);
      select.value=selected;picker.refresh();
    }
    drawGoalSearch();
    const {rows,tierNotice,notice,guidance}=CompFinder.recommendations(state);
    panel.querySelector('#finder-tier-notice').textContent=tierNotice;
    const listHeading=panel.querySelector('.finder-list-heading');
    listHeading.hidden=!rows.length;
    listHeading.querySelector('strong').textContent=tierOnly?'TFT Academy tier list':'Closest routes from what you have';
    const groupLabels=['Academy routes for owned emblems','Other available builds','Builds with unmet requirements'];
    const visibleRows=expanded?rows:rows.slice(0,5);
    const nextSuggestions=visibleRows.map((r,n)=>{
      const newGroup=r.rankGroup!==visibleRows[n-1]?.rankGroup&&(n>0||r.rankGroup!==1);
      const heading=newGroup?`<h3 class="finder-group">${groupLabels[r.rankGroup]}</h3>`:'';
      const g=r.guide,tier=r.unlocked?'X · Unlocked':g.tier==='X'?'X · Situational':academyTier(g.tier).label;
      const fit=[r.keepers.length?`<span>Keep ${unitChips(r.keepers)}</span>`:'',r.early.length?`<span>Early ${unitChips(r.early)}</span>`:'',r.bridges.length?`<span>Trait bridge ${unitChips(r.bridges)}</span>`:'',r.matched.length?`<span>Owned ${chips(r.matched)}</span>`:'',r.used.length?`<span>Fits ${chips(r.used)}</span>`:'',r.ready.length?`<span>Can build ${chips(r.ready)}</span>`:'',r.earlyMatches.length?`<span>Early items ${chips(r.earlyMatches.map(m=>m.item))}</span>`:'',r.featuredOwned?`<span>Academy key item ${chips([r.featuredOwned])}</span>`:'',r.unmatched.length?`<span class="finder-unmatched">Off-plan ${chips(r.unmatched)}</span>`:'',r.unknownSpecial.some(id=>id!==r.featuredOwned)?`<span class="finder-unmatched">No clear holder ${chips(r.unknownSpecial.filter(id=>id!==r.featuredOwned))}</span>`:''].filter(Boolean).join('');
      const special=r.specialMatches.map(s=>`<span class="special-destination" title="${esc(s.source)}">${chips([s.item])}<span>→</span>${IconUI.championLabel(s.champion)}<small>${esc(s.source)}</small></span>`).join('');
      const needs=[r.missingEmblems.length?`<span>Plan needs ${chips(r.missingEmblems)}</span>`:'',r.craftableEmblems.length?`<span>Emblem ready ${chips(r.craftableEmblems)}</span>`:'',r.missingAugment?`<span>Needs ${augmentIcon(r.missingAugment)} ${esc(CompFinder.augment(r.missingAugment)?.name||'required augment')}</span>`:'',r.missingCore.length?`<span>Aim for ${unitChips(r.missingCore.map(u=>({...u,stars:u.targetStars})))}</span>`:''].filter(Boolean).join('');
      const stars=r.augmentMatches.filter(a=>a.academy||a.recommended).map(a=>{
        const label=a.name+' · '+(a.academy?'Academy recommendation':'Good augment match');
        return `<span class="finder-augment-match" title="${esc(label)}" aria-label="${esc(label)}">${augmentIcon(a.id)}<b aria-hidden="true">★</b></span>`;
      }).join('');
      const fitDetails=tierOnly?'<div class="finder-fit"><span class="muted">No fit yet</span></div>':`<div class="finder-fit">${fit||'<span class="muted">'+(stars?'Augment fit':'No strong match yet')+'</span>'}</div>${special?'<div class="special-destinations">'+special+'</div>':''}${needs?'<div class="finder-needs">'+needs+'</div>':''}`;
      return `${heading}<article class="comp-suggestion"${tierOnly?'':` data-fit-score="${r.fitScore}" data-effective-score="${r.effectiveScore}"`}><span class="finder-rank">${r.blocked?'':n+1}</span><div class="finder-comp"><div class="finder-titleline">${IconUI.comp(g)}<h3>${esc(g.title)}</h3>${academyTierBadges(g,tier)}${stars}</div>${fitDetails}${r.gateReason||r.unlockReason?`<p class="finder-note">${esc(r.gateReason||r.unlockReason)}</p>`:''}</div><button ${r.blocked?'disabled ':''}data-choose-comp="${esc(g.id)}" aria-label="Choose ${esc(g.title)}">Aim here</button></article>`;
    }).join('')||`<div class="finder-empty"><p role="status">${esc(notice)}</p><ul>${guidance.map(text=>`<li>${esc(text)}</li>`).join('')}</ul></div>`;
    if(nextSuggestions!==suggestionsHTML){
      suggestionsHTML=nextSuggestions;
      panel.querySelector('#comp-suggestions').innerHTML=nextSuggestions;
    }
    const more=panel.querySelector('#finder-more');more.hidden=rows.length<=5;more.textContent=expanded?'Show fewer':`All ${rows.length} comps`;
    const empty=document.querySelector('#queue .empty');if(empty)empty.hidden=true;
  }
  document.addEventListener('carousel-new-game',()=>{expanded=false;exploring=false;planEditor.open=false;search.value='';goalSearch.value='';ownedSearch.value='';drawOwnedSearch();picker.close();unitsDialog.close();itemsDialog.close();draw();});
  document.addEventListener('carousel-comp-imported',()=>{exploring=false;goalSearch.value='';draw();window.scrollTo(0,0);});
  document.addEventListener('carousel-meta-updated',()=>draw(true));
  document.addEventListener('click',e=>{const b=e.target.closest('[data-pivot-item]:not([data-pivot-kind])');if(b)PivotDialog.open(b.dataset.pivotItem);});
  const previous=render;render=function(){const focus=document.activeElement?.dataset.focus;previous();draw();if(focus?.startsWith('unit-'))document.querySelector('[data-focus="'+CSS.escape(focus)+'"]')?.focus();for(const card of document.querySelectorAll('#queue .qcard')){const uid=card.querySelector('[data-action="remove"]')?.dataset.id,img=card.querySelector('.qtop > .icon');if(!uid||!img)continue;const b=document.createElement('button');b.className='queue-item-pivot';b.dataset.pivotItem=uid;b.setAttribute('aria-label','Pivot '+byId[state.queue.find(q=>q.uid===uid).item].name);b.setAttribute('aria-haspopup','dialog');img.before(b);b.append(img);}};
  render();
})();
