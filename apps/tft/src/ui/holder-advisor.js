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
    const name=byId[item].name;
    if(result.status==='none'){
      return `<p class="holder-advice-message">No S/A build uses ${esc(name)}${emblem?' yet this patch':''}.</p>`;
    }
    if(!result.match){
      const message=result.status==='checking'?`Checking live MetaTFT builds for ${name}…`:
        result.status==='outside'?`${name} has a MetaTFT build, but no available target comp includes a holder.`:
          `Live MetaTFT builds are incomplete for ${name}.`;
      return `<p class="holder-advice-message">${esc(message)}</p>`;
    }
    const {guide,match:{unit,build}}=result,champion=MetaBuilds.champion(unit).name;
    const different=guide.id!==goal?.id;
    const verdict=emblem&&different?`Pivot to ${guide.title} with ${champion}`:
      `${champion} holds ${name} in ${guide.title}`;
    const reason=emblem?different&&goal
      ?`No ranked Academy guide uses this emblem. This is the best supported pivot from ${goal.title}.`
      :'No ranked Academy guide uses this emblem. This comp has a live S/A build for it.':
      different?`No S/A holder in ${goal.title}.`:'';
    const buildItems=build.ids.map(id=>`<span title="${esc(byId[id].name)}">${icon(id)}<span>${esc(byId[id].name)}</span></span>`).join('');
    return `<article class="holder-advice-card panel" data-holder-item="${esc(item)}">
      <div class="holder-advice-title">${icon(item)}<div>
        <h3>${esc(verdict)}</h3>${emblem?`<span>${esc(name)}</span>`:''}
      </div></div>
      <div class="holder-advice-build">${buildItems}</div>
      <p class="holder-advice-stats">MetaTFT <b>${build.tier}</b> · ${build.avg.toFixed(2)} avg place · ${build.games.toLocaleString()} games</p>
      ${reason?`<p class="holder-advice-reason">${esc(reason)}</p>`:''}
      ${emblem&&different?`<button type="button" data-choose-comp="${esc(guide.id)}">Switch goal to ${esc(guide.title)}</button>`:''}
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
