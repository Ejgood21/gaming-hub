/* Compact controls; no round, HP, gold, carousel position or offer transcription. */
const DecisionUI = (()=>{
  let cacheKey='',current=null,pivotChampion='',pivotQuery='';
  const dialog=(id,title)=>{const el=document.createElement('dialog');el.id=id;el.setAttribute('aria-labelledby',id+'-title');el.innerHTML=`<div class="modal-heading"><h2 id="${id}-title">${title}</h2><button data-close="${id}" aria-label="Close">×</button></div>`;document.body.append(el);return el;};
  const pivot=dialog('champion-pivot','Pivot champion');
  pivot.innerHTML+='<p class="decision-note">Choose the new item. Completed items stay; remaining targets adjust together.</p><input id="champion-pivot-search" class="search" type="search" placeholder="Find your pivot item…" aria-label="Find a pivot item"><div id="champion-pivot-results" class="decision-list"></div>';
  const controls=document.createElement('div');controls.className='decision-controls';controls.innerHTML='<button id="anvil-open" type="button" aria-haspopup="dialog" aria-controls="anvil-dialog">Anvil choices</button>';
  document.querySelector('.climb-layout').before(controls);
  const suggestion=document.createElement('div');suggestion.id='bench-plan';suggestion.className='bench-plan';document.getElementById('craft-strip').before(suggestion);
  const intent=document.createElement('div');intent.id='reference-intents';intent.className='reference-owned';document.getElementById('reference-owned').after(intent);
  function signature(){
    const names=[...new Set([...state.queue.map(q=>q.champion),...Academy.snapshot.guides.map(g=>Academy.snapshot.champions.find(c=>c.apiName===g.mainChampion?.apiName)?.name)].filter(Boolean))];
    return JSON.stringify(state)+'|'+Academy.revision+'|'+Academy.live+'|'+Academy.snapshot.sourceUpdated+'|'+names.map(n=>{const d=MetaBuilds.dataFor({champion:n});return (d?.updated||0)+':'+(d?.fetchedAt||0);}).join(',');
  }
  function get(){
    const key=signature();
    if(key!==cacheKey){
      cacheKey=key;
      const plan=CompFinder.goalPlan(state),groups=DecisionPlanner.groups(plan);
      current={craft:DecisionPlanner.solve(plan,groups),carousel:DecisionPlanner.carousel(plan,groups)};
    }
    return current;
  }
  const compactItem=(id)=>`<span class="decision-item" title="${esc(byId[id].name)}" aria-label="${esc(byId[id].name)}">${icon(id)}</span>`;
  function drawPlan(){
    const result=get().craft;
    const crafts=result.actions.flatMap(({crafts,choice})=>crafts.map(id=>({id,champion:choice.champion})));
    const single=crafts.length===1;
    suggestion.hidden=!crafts.length;
    suggestion.innerHTML=crafts.length?`
      <span class="decision-label">${single?'Build this now':'Build these now'}</span>
      <div class="bench-plan-items">${crafts.map(({id,champion})=>`
        <span class="bench-plan-item">${compactItem(id)}<small>${esc(byId[id].name)}${champion?' · '+esc(champion):''}</small></span>
      `).join('')}</div>
      <button id="craft-plan" class="quiet">Record ${single?'this item':'these items'} as made</button>`:'';
    // Inline suggestions are derived from the same compatible batch, rather
    // than independently proposing mutually exclusive replacement items.
    document.querySelectorAll('.inline-pivot').forEach(el=>el.remove());
    for(const action of result.actions.filter(a=>a.choice.source==='meta')){
      const first=DecisionPlanner.pending(state,action.choice.champion)[0];if(!first)continue;
      const card=[...document.querySelectorAll('#queue .qcard')].find(el=>el.querySelector('[data-action="remove"]')?.dataset.id===first.uid);if(!card)continue;
      const box=document.createElement('div');box.className='inline-pivot decision-pivot';
      box.innerHTML=`<span>Another build for ${IconUI.championLabel(action.choice.champion)}</span><span class="inline-pivot-label"><a href="${esc(MetaBuilds.unitPage(action.choice.champion))}" target="_blank" rel="noopener noreferrer">MetaTFT <b>${action.choice.tier}</b> build</a></span><div>${action.crafts.map(compactItem).join('')}</div><button data-batch-champion="${esc(action.choice.champion)}">Build this alternative</button>`;card.append(box);
    }
  }
  function carouselIcon(target){
    if(!target)return '';
    const label=byId[target.item].name+(target.champion?' · '+target.champion:'')+(target.tier?' · MetaTFT '+target.tier+' build':'');
    return `<span class="carousel-target" data-carousel-item="${esc(target.item)}" data-source="${esc(target.source)}" title="${esc(label)}" aria-label="${esc(label)}">${icon(target.item)}</span>`;
  }
  function drawCarousel(){
    const rows=get().carousel;
    const guide=CompFinder.goalGuide(state),supported=rows.some(r=>r.count||r.pivot);
    document.querySelector('.shoppingintro').textContent=!guide
      ?'Live goal unavailable. You can still record components.'
      :supported?'Components for the goal’s item plan.':`No component priorities for ${guide.title}.`;
    const row=(r,n)=>{
      const target=r.targets?.[0]||r.pivotTargets?.[0];
      const label=!guide||r.count?'':r.pivot?'For a goal-comp alternative':'Not needed';
      const pinned=state.pins.includes(r.id);
      return `<div class="need decision-need ${pinned?'pinned':''}"><span class="pick-rank">${target?n+1:''}</span>${icon(r.id)}<div class="needname">${esc(shortNames[r.id])} ${r.count?`<b class="component-shortage" aria-label="${r.count} still needed">×${r.count}</b>`:''}${label?`<span class="component-option">${label}</span>`:''}${pinned?'<span class="carousel-pin-label">Pinned</span>':''}</div>${carouselIcon(target)}${target?`<small class="carousel-for">For ${esc(byId[target.item].name)}</small>`:''}<button data-action="pin" data-id="${r.id}" class="pin" aria-pressed="${pinned}" aria-label="Pin ${esc(byId[r.id].name)}">${pinned?'★':'☆'}</button><button data-action="gain" data-id="${r.id}" class="got" aria-label="Got one ${esc(byId[r.id].name)} from carousel">+ Got one</button></div>`;
    };
    document.getElementById('shopping').innerHTML=rows.map(row).join('');
  }
  function drawIntents(){
    const name=MetaReference.selected(),ids=DecisionPlanner.commitments(state,name);
    intent.hidden=!ids.length;intent.innerHTML=ids.length?'<span>Pivot target</span>'+ids.map(compactItem).join('')+'<button id="clear-pivot-intent" class="quiet" aria-label="Release pivot target">×</button>':'';
  }
  function pivotGoal(){
    const guide=CompFinder.goalGuide(state),unit=MetaBuilds.champion(pivotChampion);
    if(guide?.finalComp.some(u=>u.apiName===unit?.apiName))return guide;
  }
  function drawPivot(){
    document.getElementById('champion-pivot-title').innerHTML=IconUI.champion(pivotChampion)+'<span>Pivot '+esc(pivotChampion)+'</span>';
    const guide=pivotGoal(),results=document.getElementById('champion-pivot-results');
    if(!guide){
      const goal=CompFinder.goalGuide(state);
      results.textContent=goal?`${pivotChampion} has no item plan in ${goal.title}.`:'Live goal unavailable for item pivots.';
      return;
    }
    const plan=CompFinder.goalPlan(state);
    const query=Academy.normalizeName(pivotQuery),rows=[];
    for(const i of DATA.items){if(!Academy.normalizeName(i.name).includes(query))continue;const choice=DecisionPlanner.pivot(plan,pivotChampion,i.id);if(choice)rows.push({item:i,choice,ready:OfflineTracker.canCraft(state.owned,i)});}
    const recommended=row=>Number(MetaBuilds.isRecommendedTier(row.choice.tier));
    rows.sort((a,b)=>recommended(b)-recommended(a)||Number(b.ready)-Number(a.ready)||
      CompFinder.tierRank(a.choice.tier)-CompFinder.tierRank(b.choice.tier)||b.choice.score-a.choice.score||a.item.name.localeCompare(b.item.name));
    const notice=MetaBuilds.pivotNotice(pivotChampion);
    results.innerHTML=rows.map(({item:i,choice:b,ready})=>{
      const owned=state.queue.some(q=>q.done&&q.item===i.id&&!q.champion);
      return `<article class="decision-row"><div class="decision-primary">${icon(i.id)}<div><strong>${esc(i.name)}</strong><small><span class="pivot-meta-tier">MetaTFT ${IconUI.tierBadge(b.tier)} · ${b.games.toLocaleString()} games</span></small></div></div><div class="pivot-combination">${b.items.map(id=>`<span class="${DecisionPlanner.equipped(state,pivotChampion).some(x=>Academy.itemMatches(id,x))?'is-equipped':''}">${compactItem(id)}</span>`).join('')}</div><div class="decision-actions"><button data-plan-pivot="${esc(i.id)}">Plan pivot</button>${ready?`<button data-build-pivot="${esc(i.id)}">Build now</button>`:''}${owned?`<button data-owned-pivot="${esc(i.id)}">Use owned</button>`:''}</div></article>`;
    }).join('')||`<p class="decision-note">${notice||'No recorded combination matches this item and your completed items.'}</p>`;
  }
  function openPivot(name){pivotChampion=name;pivotQuery='';document.getElementById('champion-pivot-search').value='';drawPivot();pivot.showModal();MetaBuilds.request(name);document.getElementById('champion-pivot-search').focus();}
  function draw(){
    drawPlan();drawCarousel();drawIntents();
    if(pivot.open)drawPivot();
  }
  document.getElementById('champion-pivot-search').addEventListener('input',e=>{pivotQuery=e.target.value;drawPivot();});
  document.addEventListener('click',e=>{
    let b=e.target.closest('#craft-plan');if(b){const result=get().craft;if(result.actions.length)applyItemPivot(next=>DecisionPlanner.execute(next,result),'Items recorded. Remaining targets updated; Undo restores the whole change.');}
    b=e.target.closest('[data-batch-champion]');if(b){const action=get().craft.actions.find(a=>a.choice.champion===b.dataset.batchChampion);if(action)applyItemPivot(next=>DecisionPlanner.execute(next,{actions:[action]}),'Pivot crafted and remaining targets adjusted.');}
    b=e.target.closest('[data-plan-pivot],[data-build-pivot],[data-owned-pivot]');if(b&&pivotGoal()){
      const id=b.dataset.planPivot||b.dataset.buildPivot||b.dataset.ownedPivot,mode=b.dataset.buildPivot?'craft':b.dataset.ownedPivot?'owned':'plan';
      applyItemPivot(next=>DecisionPlanner.applyPivot(next,pivotChampion,id,mode),'Champion plan updated. Completed items kept.',()=>{
        pivot.close();MetaReference.filter(id);drawIntents();
      });
    }
    b=e.target.closest('#clear-pivot-intent');if(b)mutate(()=>{delete state.pivotIntents?.[Academy.normalizeName(MetaReference.selected())];},'Pivot target released. Current queue kept.');

  });
  const oldRender=render;render=function(){oldRender();draw();};
  document.addEventListener('carousel-meta-updated',()=>{cacheKey='';draw();});
  document.addEventListener('carousel-new-game',()=>{pivot.close();cacheKey='';draw();});
  render();return {openPivot,refresh:draw,get};
})();
