const HolderAdviceUI = (() => {
  const section=document.createElement('section');
  section.id='holder-advice';
  section.setAttribute('aria-label','Owned item advice');
  section.setAttribute('aria-live','polite');
  document.getElementById('goal-title').after(section);
  let html='',scheduled=false,ranked=[];
  const results=new Map();

  function request(units){
    for(const unit of units)MetaBuilds.request(unit);
    return units.some(unit=>{
      const {revision,phase}=MetaBuilds.connection(unit);
      return revision===Academy.revision&&(phase==='queued'||phase==='checking');
    })?'checking':'unavailable';
  }
  function card(item,emblem,goal,result){
    const itemArt=IconUI.itemIcon(item);
    if(result.status==='judgment'){
      const champion=MetaBuilds.champion(result.unit).name;
      return `<article class="holder-advice-card panel" data-holder-item="${esc(item)}">
        <div class="holder-advice-title">${itemArt}<h3>${esc(`Try ${champion} in ${result.guide.title}`)}</h3></div>
        <p class="holder-advice-reason">Judgment call based on the Academy guide’s main carry.</p>
      </article>`;
    }
    if(result.status==='no-holder'){
      return `<p class="holder-advice-message">${itemArt} No good holder in ${esc(result.guide.title)}.</p>`;
    }
    if(result.status==='none'){
      return `<p class="holder-advice-message">${itemArt} No MetaTFT build uses this item${emblem?' yet this patch':''}.</p>`;
    }
    if(!result.match){
      const message=result.status==='checking'?'Checking live MetaTFT builds…':
        result.status==='outside'?'No available target comp has a guide-itemed MetaTFT holder.':
          'Live MetaTFT builds are incomplete.';
      return `<p class="holder-advice-message">${itemArt} ${esc(message)}</p>`;
    }
    const {guide,match:{unit,build}}=result,champion=MetaBuilds.champion(unit).name;
    const different=guide.id!==goal?.id;
    const recommended=MetaBuilds.isRecommendedTier(build.tier);
    const canPivot=emblem&&different;
    const recommendPivot=canPivot&&recommended&&!result.manualOnly;
    const early=!guide.finalComp.some(u=>u.apiName===unit&&u.items?.length);
    const verdict=recommendPivot?`Pivot to ${guide.title} with ${champion}`:
      `${champion} can hold this item ${early?'on the early board for':'in'} ${guide.title}`;
    const reason=emblem
      ?`No ranked Academy guide uses this emblem.${recommendPivot&&goal?` This is the best supported pivot from ${goal.title}.`:''}`
      :'';
    return `<article class="holder-advice-card panel" data-holder-item="${esc(item)}">
      <div class="holder-advice-title">${itemArt}<h3>${esc(verdict)}</h3>${canPivot?academyTierBadges(guide):''}</div>
      <div class="holder-advice-build">${build.ids.map(IconUI.itemIcon).join('')}</div>
      <p class="holder-advice-stats">MetaTFT across all comps ${IconUI.tierBadge(build.tier)} <span>${recommended?'Recommended':'Below threshold'} · ${build.avg.toFixed(2)} avg place · ${build.games.toLocaleString()} games</span></p>
      ${reason?`<p class="holder-advice-reason">${esc(reason)}</p>`:''}
      ${canPivot?`<button type="button" data-choose-comp="${esc(guide.id)}" data-manual-goal>Switch goal to ${esc(guide.title)}</button>`:''}
    </article>`;
  }
  function draw(){
    const goal=CompFinder.goalGuide(state);
    const items=HolderAdvisor.items(state,goal,ranked);
    results.clear();
    const next=Academy.live?[...items].map(([item,emblem])=>{
      const advice=HolderAdvisor.find(item,emblem,goal,ranked,request);
      results.set(item,advice);
      return card(item,emblem,goal,advice);
    }).join(''):'';
    if(next!==html){html=next;section.innerHTML=next;}
    section.hidden=!next;
    document.dispatchEvent(new Event('carousel-holder-advice-updated'));
  }
  const previous=render;
  render=function(){
    previous();
    ranked=Academy.live&&state.queue.some(q=>q.done)?CompFinder.ranked(state):[];
    draw();
  };
  document.addEventListener('carousel-meta-updated',()=>{
    if(scheduled)return;
    scheduled=true;
    queueMicrotask(()=>{scheduled=false;draw();});
  });
  // Recheck results on focus and expiry even if no queue champion changed.
  window.addEventListener('focus',draw);
  setInterval(()=>{if(!document.hidden)draw();},60000);
  render();
  return {advice:item=>results.get(item)};
})();
