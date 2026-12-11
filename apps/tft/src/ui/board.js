(() => {
  const overview=document.querySelector('.plan-overview');
  overview.innerHTML=`
    <section class="board-panel academy-build panel" aria-label="Academy build"></section>
    <section class="board-panel positioning-panel panel" aria-labelledby="final-board-title">
      <div class="board-heading">
        <h2 id="final-board-title">Positioning Example</h2>
        <button id="restore-academy" class="quiet">Reset to Academy plan</button>
      </div>
      <div id="position-board"></div>
      <div class="board-legend"><span>○ Planned</span><span>◐ Components ready</span><span>✓ Completed</span><span>↔ Changed</span></div>
      <div id="board-extras"></div>
    </section>
    <details class="tips-panel panel" open><summary>Academy tips</summary><div id="academy-tips"></div></details>`;
  const buildPanel=overview.querySelector('.academy-build');
  document.getElementById('restore-academy').addEventListener('click',()=>mutate(()=>PlanAdvisor.restoreAcademy(state),'Academy targets restored. Inventory kept.'));
  if(state.activeComp&&!state.activeComp.guide){const g=Academy.guide(state);if(g){state.activeComp.guide=Academy.cleanGuide(g);save();}}
  let assignmentUid='';
  const assign=document.createElement('dialog');assign.id='assign-holder';assign.innerHTML='<div class="modal-heading"><h2 id="holder-title">Item holder</h2><button data-close="assign-holder" aria-label="Close holder chooser">×</button></div><p>Assign this completed item so the board and suggestions use it.</p><label>Champion <select id="holder-select"></select></label><button id="holder-save">Assign item</button>';document.body.append(assign);
  assign.setAttribute('aria-labelledby','holder-title');
  const holderPicker=IconUI.picker(document.getElementById('holder-select'),'champion','Item holder');
  function champNames(){return [...new Set([...(Academy.guide(state)?.finalComp||[]).map(c=>Academy.snapshot.champions.find(u=>u.apiName===c.apiName)?.name),...state.queue.map(q=>q.champion)].filter(Boolean))];}
  function openHolder(uid){const q=state.queue.find(q=>q.uid===uid&&q.done);if(!q)return;assignmentUid=uid;document.getElementById('holder-title').innerHTML=IconUI.itemIcon(q.item)+'<span>Item holder</span>';const s=document.getElementById('holder-select');s.innerHTML='<option value="">Unassigned</option>'+champNames().map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');s.value=Academy.equipment(state).get(uid)||'';holderPicker.refresh();holderPicker.close();assign.showModal();}
  document.getElementById('holder-save').addEventListener('click',()=>{const q=state.queue.find(q=>q.uid===assignmentUid&&q.done);const name=document.getElementById('holder-select').value;
    if(q&&!Academy.canEquip(state,name,q.item,q.uid)){toast(name+' has no room for this item.');return;}
    if(q)mutate(()=>{q.champion=name;},'Item holder updated.');assign.close();});
  document.addEventListener('click',e=>{const b=e.target.closest('[data-assign-holder]');if(b)openHolder(b.dataset.assignHolder);});
  const champion=(unit)=>Academy.snapshot.champions.find(c=>c.apiName===unit.apiName)||{cost:1,name:unit.apiName.replace(/^DA_/,'')};
  const flexLevel=apiName=>/^TFT_Flex_Lv(\d+)$/.exec(apiName)?.[1];
  let displayedGuide,displayedSnapshot;
  function renderBuildPanel(guide){
    if(guide===displayedGuide&&Academy.snapshot===displayedSnapshot)return;
    displayedGuide=guide;
    displayedSnapshot=Academy.snapshot;
    if(!guide){buildPanel.innerHTML='';return;}

    const {items,augments}=Academy.snapshot;
    const itemNames=new Map(items.map(item=>[item.apiName,item.name]));
    const augmentsById=new Map(augments.map(augment=>[augment.apiName,augment]));
    const recommended=guide.augments.slice(0,8).map(({apiName})=>{
      const augment=augmentsById.get(apiName);
      const name=augment?.name||apiName;
      const description=augment?.description?.trim();
      const tooltip=description?`${name}\n${description}`:name;
      return `<li title="${esc(tooltip)}">${augmentIcon(apiName)}<span class="academy-build-label">${esc(name)}</span></li>`;
    }).join('');
    const typeOrder=guide.augmentTypes.map(type=>type[0].toUpperCase()+type.slice(1).toLowerCase()).join(' › ');
    const itemIcon=apiName=>{
      const id=Academy.itemMap.get(apiName);
      if(id)return IconUI.itemIcon(id);
      const name=esc(itemNames.get(apiName)||apiName);
      const src='https://assets.tftacademy.com/items/'+encodeURIComponent(apiName)+'.webp';
      return `<span class="item-icon" role="img" aria-label="${name}" title="${name}"><img class="icon" src="${esc(src)}" alt="" width="22" height="22" loading="lazy"></span>`;
    };
    const portrait=apiName=>{
      const name=esc(champion({apiName}).name);
      return `<span class="academy-build-champion" title="${name}">${IconUI.champion(apiName)}<span class="academy-build-label">${name}</span></span>`;
    };
    const unitList=(id,label,units,showPredecessors=false)=>{
      if(!units.length)return '';
      const rows=units.map(unit=>{
        const predecessors=showPredecessors?(unit.predecessors||[]).map(apiName=>{
          const level=flexLevel(apiName);
          return level?`<span>Lv ${level}</span>`:portrait(apiName);
        }):[];
        return `<li>${predecessors.length?`<span class="academy-build-predecessors">${predecessors.join('<span aria-hidden="true">/</span>')} <span aria-label="replaced by">→</span></span>`:''}${portrait(unit.apiName)}${unit.items.map(itemIcon).join('')}</li>`;
      }).join('');
      return `<section aria-labelledby="${id}"><h3 id="${id}">${label}</h3><ul class="academy-build-units" role="list">${rows}</ul></section>`;
    };
    const traits=Academy.finalTraits(guide).map(({apiName,name,count})=>{
      const iconUrl=apiName?'https://assets.tftacademy.com/traits/'+encodeURIComponent(apiName)+'.webp':'';
      return `<li title="${esc(name)} · ${count}">
        ${iconUrl?`<img class="trait-icon" src="${esc(iconUrl)}" alt="${esc(name)}" width="22" height="22">`:''}
        <span ${iconUrl?'hidden':''}>${esc(name)}</span><b>${count}</b>
      </li>`;
    }).join('');
    const priority=Academy.priorities(guide).map(({id,component},n)=>{
      const name=esc(byId[id].name);
      return `${n?'<span aria-hidden="true">›</span>':''}<span class="academy-priority-item" title="${name}" aria-label="${n+1}. ${name}">${icon(id)}${component?`<small>${esc(shortNames[id]||byId[id].name)}</small>`:''}</span>`;
    }).join('');
    const subtitle=Academy.compSubtitle(guide);
    const flex=unitList('academy-build-flex','Flex Units',guide.maxCap,true);
    const alternatives=unitList('academy-build-alt','Alt Builds',guide.altBuilds);
    const levelUp=unitList('academy-build-level-up','Level-up units',guide.levelUpUnits,true);
    buildPanel.innerHTML=`
      <header class="academy-comp-header">
        <div class="academy-comp-icon">
          ${IconUI.comp(guide)}<span class="academy-tier tier-${esc(guide.tier)}">${esc(guide.tier)}</span>
        </div>
        <div class="academy-comp-heading">
          <h2 id="academy-build-title"><span class="comp-name">${esc(guide.title)}</span>${subtitle?`<span class="comp-subtitle"> · ${esc(subtitle)}</span>`:''}</h2>
          ${traits?`<ul class="comp-traits" aria-label="Final comp traits" role="list">${traits}</ul>`:''}
        </div>
        <div class="academy-guide-source">
          <a id="board-source" target="_blank" rel="noopener noreferrer">Academy original ↗</a>
          <span id="board-source-status" class="source-notice"></span>
        </div>
      </header>
      ${unitList('academy-build-final','Final Comp',guide.finalComp)}
      <div class="academy-build-rows${flex||alternatives||levelUp?' has-side':''}">
        <div>
          ${unitList('academy-build-early','Early Units',guide.earlyComp)}
          ${priority?`<section aria-labelledby="academy-priority-title">
            <h3 id="academy-priority-title">Item Priority</h3>
            <div id="academy-priority" class="academy-priority">${priority}</div>
          </section>`:''}
        </div>
        ${flex||alternatives||levelUp?`<div class="academy-build-side">${flex}${alternatives}${levelUp}</div>`:''}
      </div>
      ${recommended||typeOrder?`<section aria-labelledby="academy-build-augment-title">
        <h3 id="academy-build-augment-title">Augments</h3>
        ${recommended?`<ol class="academy-build-augments" aria-label="Recommended augments" role="list">${recommended}</ol>`:''}
        ${typeOrder?`<p class="academy-build-order" title="Augment type order">${esc(typeOrder)}</p>`:''}
      </section>`:''}`;
  }
  buildPanel.addEventListener('error',event=>{
    const image=event.target;
    if(!image.classList.contains('trait-icon'))return;
    image.hidden=true;
    image.nextElementSibling.hidden=false;
  },true);
  function renderBoard(){
    const liveGuide=Academy.currentGuide(state);
    const guide=Academy.guide(state);
    renderBuildPanel(liveGuide||guide);
    overview.hidden=!guide;if(!guide)return;
    const activePatch=state.activeComp?.patch;
    const current=Academy.live&&activePatch===Academy.snapshot.patch&&liveGuide;
    document.getElementById('board-source-status').textContent=current?'':`Saved plan${activePatch?' · Patch '+activePatch:''}`;
    document.getElementById('restore-academy').disabled=!liveGuide;
    const source=document.getElementById('board-source'),sourceGuide=liveGuide||guide;
    source.href='https://tftacademy.com/tierlist/comps'+(sourceGuide.compSlug?'/'+encodeURIComponent(sourceGuide.compSlug):'');
    source.setAttribute('aria-label','View original '+guide.title+' guide on TFT Academy (opens in a new tab)');
    const holders=Academy.equipment(state),allocated=Tracker.allocate(state,DATA.items),rows=new Map(allocated.rows.map(q=>[q.uid,q]));
    const names=new Set(guide.finalComp.map(c=>champion(c).name));
    const plan=state.queue.filter(q=>names.has(q.done?holders.get(q.uid):q.champion));
    const cell=(u)=>{
      if(!u)return '<div class="board-cell empty-cell" aria-hidden="true"><span></span></div>';
      const c=champion(u),items=plan.filter(q=>(q.done?holders.get(q.uid):q.champion)===c.name);
      const baseline=u.items.map(id=>Academy.itemMap.get(id));const actual=items.map(q=>q.item);
      const adjusted=baseline.length!==actual.length||!MetaBuilds.fits(baseline,actual);
      const color=['','#a5a5a5','#19bc69','#158ee8','#a046d0','#eacb4e'][Math.min(5,c.cost)]||'#a5a5a5';
      return `<div class="board-cell unit-cell" style="--unit-color:${color}" aria-label="${esc(c.name)}, Academy target ${u.stars||1} star${u.stars===1?'':'s'}"><button class="board-champion" data-champion-builds="${esc(c.name)}" aria-label="Open ${esc(c.name)} item builds" aria-haspopup="dialog" aria-expanded="false" title="${esc(c.name)} · item builds"><span class="champion-hex">${IconUI.champion(u.apiName,'champion-portrait')}</span>${u.stars===3?'<span class="board-stars">★★★</span>':''}<span class="board-name">${esc(c.name)}</span></button><div class="board-items">${items.map(q=>{
        const r=rows.get(q.uid),ready=!q.done&&r?.slots.length===2&&r.slots.every(s=>s.have),label=q.done?'Completed':ready?'Components ready':'Planned';
        return `<button class="board-item ${q.done?'is-done':ready?'is-ready':'is-planned'}" ${q.done?`data-assign-holder="${q.uid}"`:`data-board-target="${q.uid}"`} title="${esc(byId[q.item].name)} · ${label}${q.done?' · click to change holder':' · click to pivot'}" aria-label="${esc(c.name)}: ${esc(byId[q.item].name)}, ${label}">${icon(q.item)}<b>${q.done?'✓':ready?'◐':''}</b></button>`;
      }).join('')}</div>${adjusted?'<span class="board-adjusted" title="Your item plan differs from Academy">↔</span>':''}</div>`;
    };
    const occupied=new Map(),unplaced=[];for(const u of guide.finalComp){if(Number.isInteger(u.boardIndex)&&u.boardIndex>=0&&u.boardIndex<28&&!occupied.has(u.boardIndex))occupied.set(u.boardIndex,u);else unplaced.push(u);}
    document.getElementById('position-board').innerHTML=Array.from({length:4},(_,r)=>`<div class="hex-row">${Array.from({length:7},(_,c)=>cell(occupied.get(r*7+c))).join('')}</div>`).join('')+(unplaced.length?'<div class="unplaced-units"><small>Position not supplied by Academy</small>'+unplaced.map(cell).join('')+'</div>':'');
    const extras=state.queue.filter(q=>q.done&&!names.has(holders.get(q.uid)));
    document.getElementById('board-extras').innerHTML=extras.length?'<span>Assign completed items</span>'+extras.map(q=>`<button data-assign-holder="${q.uid}" title="Assign ${esc(byId[q.item].name)} to a champion">${icon(q.item)}<span>${q.champion?IconUI.championLabel(q.champion):'Choose holder'}</span></button>`).join(''):'';
    const tips=[{stage:'General Tips',tip:sourceGuide.augmentsTip||''},...[2,3,4].map(n=>({stage:'Stage '+n,tip:(sourceGuide.tips||[]).find(t=>String(t.stage).match(/\d+/)?.[0]===String(n))?.tip||''}))];
    document.getElementById('academy-tips').innerHTML=tips.map(t=>`<section class="academy-tip"><h3>${esc(t.stage)}</h3><p>${esc(t.tip||'No tip provided.')}</p></section>`).join('');
  }

  overview.addEventListener('click',e=>{
    const target=e.target.closest('[data-board-target]');if(target)PivotDialog.open(target.dataset.boardTarget);
  });
  const oldRender=render;render=function(){oldRender();renderBoard();
    for(const tile of document.querySelectorAll('#completed .completeitem')){const uid=tile.querySelector('[data-action="restore"]')?.dataset.id,img=tile.querySelector('img');if(!uid||!img)continue;const button=document.createElement('button');button.className='completed-holder';button.dataset.assignHolder=uid;const q=state.queue.find(q=>q.uid===uid);button.title=byId[q.item].name;button.setAttribute('aria-label',`Assign ${byId[q.item].name}; holder: ${Academy.equipment(state).get(uid)||'unassigned'}`);img.before(button);button.append(img);}
  };
  document.addEventListener('carousel-meta-updated',renderBoard);
  render();
})();
