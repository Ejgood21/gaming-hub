(() => {
  const section=document.createElement('section');
  section.id='holder-advice';
  section.setAttribute('aria-label','Owned item advice');
  section.setAttribute('aria-live','polite');
  document.getElementById('goal-title').after(section);
  let html='',scheduled=false,ranked=[];

  function request(units){
    for(const unit of units)MetaBuilds.request(unit);
    return units.some(unit=>{
      const {revision,phase}=MetaBuilds.connection(unit);
      return revision===Academy.revision&&(phase==='queued'||phase==='checking');
    })?'checking':'unavailable';
  }
  function card(item,emblem,goal,result){
    const itemArt=IconUI.itemIcon(item);
    if(result.status==='none'){
      return `<p class="holder-advice-message">${itemArt} No MetaTFT build uses this item${emblem?' yet this patch':''}.</p>`;
    }
    if(!result.match){
      const message=result.status==='checking'?'Checking live MetaTFT builds…':
        result.status==='outside'?'No available target comp includes a MetaTFT holder.':
          'Live MetaTFT builds are incomplete.';
      return `<p class="holder-advice-message">${itemArt} ${esc(message)}</p>`;
    }
    const {guide,match:{unit,build}}=result,champion=MetaBuilds.champion(unit).name;
    const different=guide.id!==goal?.id;
    const recommended=MetaBuilds.isRecommendedTier(build.tier);
    const canPivot=emblem&&different&&recommended;
    const verdict=canPivot?`Pivot to ${guide.title} with ${champion}`:`${champion} holds this item in ${guide.title}`;
    const reason=emblem
      ?`No ranked Academy guide uses this emblem.${canPivot&&goal?` This is the best supported pivot from ${goal.title}.`:''}`
      :different?`No S/A holder in ${goal.title}.`:'';
    return `<article class="holder-advice-card panel" data-holder-item="${esc(item)}">
      <div class="holder-advice-title">${itemArt}<h3>${esc(verdict)}</h3></div>
      <div class="holder-advice-build">${build.ids.map(IconUI.itemIcon).join('')}</div>
      <p class="holder-advice-stats">MetaTFT ${IconUI.tierBadge(build.tier)} <span>${recommended?'Recommended':'Below threshold'} · ${build.avg.toFixed(2)} avg place · ${build.games.toLocaleString()} games</span></p>
      ${reason?`<p class="holder-advice-reason">${esc(reason)}</p>`:''}
      ${canPivot?`<button type="button" data-choose-comp="${esc(guide.id)}">Switch goal to ${esc(guide.title)}</button>`:''}
    </article>`;
  }
  function draw(){
    const goal=CompFinder.goalGuide(state);
    const items=HolderAdvisor.items(state,goal,ranked);
    const next=Academy.live?[...items].map(([item,emblem])=>
      card(item,emblem,goal,HolderAdvisor.find(item,emblem,goal,ranked,request))).join(''):'';
    if(next!==html){html=next;section.innerHTML=next;}
    section.hidden=!next;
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
})();
