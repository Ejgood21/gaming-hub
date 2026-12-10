/* Compact champion reference. */
(() => {
  const makeDialog=(id,html)=>{const d=document.createElement('dialog');d.id=id;d.innerHTML=html;document.body.append(d);return d;};
  const reference=makeDialog('meta-reference',`
    <div class="modal-heading"><h2 id="reference-title">MetaTFT item builds</h2><button data-close="meta-reference" aria-label="Close builds">×</button></div>
    <button type="button" id="reference-holder-mode" aria-controls="reference-holder-view">Best holder for this item</button>
    <div id="reference-champion-view" class="reference-view">
      <div class="reference-controls"><label>Champion <select id="reference-champion"></select></label><label>Containing item <select id="reference-item"><option value="">Any item</option></select></label></div>
      <div class="reference-options"><label><input type="checkbox" id="reference-equipped" checked> Match completed items</label><button id="reference-pivot">Pivot to an item…</button><button id="reference-site">Open MetaTFT here ↗</button></div>
      <div id="reference-owned" class="reference-owned"></div>
      <div class="reference-hint"><span>Green ✓ = completed on this champion</span><button id="reference-clear">Clear item filter</button></div>
      <details class="reference-data"><summary id="reference-data-summary">Data details</summary><p id="reference-date" class="reference-date"></p></details>
      <div class="reference-table-heading"><span>Build</span><span>Tier</span><span>Avg place</span><span>Games</span></div>
      <div id="reference-results"></div>
    </div>
    <div id="reference-holder-view" class="reference-view" hidden>
      <div id="reference-holder-picker"><select id="reference-holder-item"><option value="">Choose an item</option></select></div>
      <div id="reference-holder-result" role="status"></div>
    </div>`);
  reference.setAttribute('aria-labelledby','reference-title');
  const site=makeDialog('meta-site','<div class="modal-heading"><h2 id="site-title">MetaTFT</h2><a id="site-external" target="_blank" rel="noopener noreferrer">Open in new tab ↗</a><button data-close="meta-site" aria-label="Close MetaTFT page">×</button></div><p class="frame-note" role="status"></p><iframe id="meta-frame" title="MetaTFT champion page" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" referrerpolicy="strict-origin-when-cross-origin"></iframe>');
  site.setAttribute('aria-labelledby','site-title');
  const frame=site.querySelector('iframe'),frameNote=site.querySelector('.frame-note');
  function openPage(url,title,portrait='',home=false){
    site.querySelector('h2').innerHTML=portrait+'<span>'+esc(title)+'</span>';
    site.querySelector('a').href=url;
    site.querySelector('button').setAttribute('aria-label',home?`Close ${title} page`:'Close MetaTFT page');
    frameNote.textContent=home
      ?`If ${title} blocks embedding or search doesn’t load here, use Open in new tab.`
      :'If the page stays blank or embedding is blocked, use the new-tab link.';
    frame.title=title;
    frame.hidden=false;
    frame.src=url;
    site.showModal();
  }
  for(const [id,url] of [['academy-home','https://tftacademy.com/tierlist/comps'],['metatft-home','https://www.metatft.com']]){
    const button=document.getElementById(id);
    button.addEventListener('click',()=>openPage(url,button.textContent,'',true));
  }
  frame.addEventListener('error',()=>{
    frame.hidden=true;
    frameNote.textContent='This page couldn’t load in the dialog. Use Open in new tab.';
  });
  const champSelect=document.getElementById('reference-champion'),itemSelect=document.getElementById('reference-item');
  let selected='',itemFilter='',matchEquipped=true,opener=null,lastSnapshot;
  const champPicker=IconUI.picker(champSelect,'champion','Champion'),itemPicker=IconUI.picker(itemSelect,'item','Containing item');
  const championView=document.getElementById('reference-champion-view');
  const title=document.getElementById('reference-title');
  const holderMode=document.getElementById('reference-holder-mode'),holderView=document.getElementById('reference-holder-view');
  const holderSelect=document.getElementById('reference-holder-item'),holderControl=document.getElementById('reference-holder-picker');
  const holderResult=document.getElementById('reference-holder-result'),holderPicker=IconUI.picker(holderSelect,'item','Item',undefined,{iconsOnly:true});
  let holderSnapshot;
  function tierGroups(builds,getTier,renderRow){
    return builds.map((row,index)=>{
      const recommended=MetaBuilds.isRecommendedTier(getTier(row));
      const start=index===0||recommended!==MetaBuilds.isRecommendedTier(getTier(builds[index-1]));
      const heading=start?`<h3 class="build-threshold ${recommended?'recommended':'below-threshold'}">${recommended?'Recommended · S/A':'Below threshold · B–D'}</h3>`:'';
      return heading+renderRow(row);
    }).join('');
  }
  function champions(){
    lastSnapshot=Academy.snapshot;
    const all=[...new Map(Academy.snapshot.champions.filter(c=>c.name).map(c=>[c.name,c])).values()].sort((a,b)=>a.name.localeCompare(b.name));
    champSelect.innerHTML=all.map(c=>`<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
    if(!all.some(c=>c.name===selected))selected=state.queue.find(q=>q.champion)?.champion||all[0]?.name||'';
    champSelect.value=selected;champPicker.refresh();
  }
  function drawReference(){
    const data=MetaBuilds.find(selected,true)?.entry,builds=MetaBuilds.referenceBuilds(selected,data);
    const current=MetaBuilds.isCompatible(data),noBuildsRecorded=current&&data.noBuildsRecorded===true;
    const ids=[...new Set(builds.flatMap(b=>b.ids))].sort((a,b)=>byId[a].name.localeCompare(byId[b].name));
    itemSelect.innerHTML='<option value="">Any item</option>'+ids.map(id=>`<option value="${esc(id)}">${esc(byId[id].name)}</option>`).join('');
    if(itemFilter&&!ids.includes(itemFilter))ids.push(itemFilter);itemSelect.value=itemFilter;itemPicker.refresh();
    const holders=MetaBuilds.equipment(state),equipped=state.queue.filter(q=>q.done&&Academy.normalizeName(holders.get(q.uid)||'')===Academy.normalizeName(selected)).map(q=>q.item);
    const intents=current?DecisionPlanner.commitments(state,selected):[];
    const filtered=builds.filter(b=>{
      const remaining=DecisionPlanner.subtract(b.ids,equipped);
      return (!itemFilter||b.ids.includes(itemFilter))&&(!matchEquipped||remaining!==null)&&
        MetaBuilds.fits(remaining||[],intents);
    });
    document.getElementById('reference-date').textContent=MetaBuilds.isCurrentSet(data)?`${filtered.length} builds · ${data.rankFilter==='ALL'?'All ranks':'Platinum+'} · Patch ${data.patch||'?'}${current?'':' · saved data'}`:'No rankings available for this champion in the loaded set.';
    const connection=MetaBuilds.connection(selected);
    if(holderView.hidden)title.innerHTML=IconUI.champion(selected)+'<span>'+esc(selected)+' <small>MetaTFT item builds</small></span>';
    document.getElementById('reference-data-summary').textContent=`${filtered.length} builds · ${connection.source}${data&&!current?' · saved data':''}${connection.error?' · refresh unavailable':''}`;
    document.getElementById('reference-owned').innerHTML=equipped.length?'<span>Equipped</span>'+equipped.map(id=>`<span class="equipped-chip" title="${esc(byId[id].name)}">${icon(id)}<b>✓</b></span>`).join(''):'<span>No completed items assigned to this champion</span>';
    document.getElementById('reference-pivot').disabled=!current||noBuildsRecorded;
    document.getElementById('reference-clear').disabled=!itemFilter;
    document.getElementById('reference-results').innerHTML=tierGroups(filtered,b=>b.tier,b=>{
      const copies=[...equipped];
      const cells=b.ids.map(id=>{const at=copies.findIndex(x=>Academy.itemMatches(id,x)),owned=at>=0;if(owned)copies.splice(at,1);
        return `<button class="build-item ${owned?'equipped':''} ${itemFilter===id?'filter-selected':''}" data-reference-filter="${esc(id)}" title="${esc(byId[id].name)}${owned?' · completed on '+esc(selected):' · not completed on '+esc(selected)} · click to filter" aria-label="${esc(byId[id].name)}${owned?', completed on '+esc(selected):', not completed on '+esc(selected)}. Filter builds containing this item">${icon(id)}${owned?'<b class="equipped-check">✓</b>':''}</button>`;
      }).join('');
      return `<article class="reference-build"><div class="reference-items">${cells}</div>${IconUI.tierBadge(b.tier)}<span class="build-average">${Number(b.avg).toFixed(2)}</span><span class="build-games">${Number(b.games).toLocaleString()}</span></article>`;
    })||(noBuildsRecorded
      ?`<div class="reference-empty">No builds recorded for ${esc(selected)} on MetaTFT yet this patch.</div>`
      :'<div class="reference-empty">No matching builds.<br>Clear the item filter or turn off “Match completed items”. The live page may have newer data.</div>');
    document.getElementById('reference-site').innerHTML=IconUI.champion(selected)+'<span>MetaTFT page ↗</span>';
  }

  const holderRoster=guide=>[...new Set(guide.finalComp.map(unit=>unit.apiName))];
  function drawHolder(){
    const guide=Academy.guide(state),item=holderSelect.value;
    holderControl.hidden=!guide;
    if(!guide){holderResult.textContent='No comp selected.';return;}
    if(!item){holderResult.textContent='';return;}
    const roster=holderRoster(guide);
    const missing=roster.filter(unit=>!MetaBuilds.dataFor({champion:unit}));
    const checking=missing.some(unit=>{
      const {revision,phase}=MetaBuilds.connection(unit);
      return revision===Academy.revision&&(phase==='queued'||phase==='checking');
    });
    if(AcademyUI.isChecking()||checking){holderResult.textContent='Loading MetaTFT builds…';return;}
    if(!Academy.live||guide.set!==Academy.snapshot.set||!roster.length||missing.length){
      holderResult.textContent='Live MetaTFT builds are unavailable for this comp.';return;
    }
    const matches=MetaBuilds.holderBuilds(roster,item);
    if(!matches.length){
      holderResult.innerHTML=`${IconUI.itemIcon(item)} No matching build in this comp.`;
      return;
    }
    holderResult.innerHTML=tierGroups(matches,({build})=>build.tier,({unit,build})=>`<article class="holder-build">
      <strong>${IconUI.championLabel(MetaBuilds.champion(unit).name,unit)}</strong>
      <div class="holder-build-details">
        <div class="holder-build-items">${build.ids.map(IconUI.itemIcon).join('')}</div>
        ${IconUI.tierBadge(build.tier)}
        <span>${build.avg.toFixed(2)} avg place</span>
        <span>${build.games.toLocaleString()} games</span>
      </div>
    </article>`);
  }
  function refreshHolder(){
    if(holderSnapshot!==Academy.snapshot){
      holderSnapshot=Academy.snapshot;
      const previous=holderSelect.value;
      const ids=[...new Set(Academy.itemMap.values())].sort((a,b)=>byId[a].name.localeCompare(byId[b].name));
      holderSelect.innerHTML='<option value="">Choose an item</option>'+ids.map(id=>`<option value="${esc(id)}">${esc(byId[id].name)}</option>`).join('');
      if(ids.includes(previous))holderSelect.value=previous;
      holderPicker.refresh();
    }
    const guide=Academy.guide(state);
    if(holderSelect.value&&guide?.set===Academy.snapshot.set){
      for(const unit of holderRoster(guide))MetaBuilds.request(unit);
    }
    drawHolder();
  }
  function setHolderMode(show){
    holderView.hidden=!show;
    championView.hidden=show;
    holderMode.textContent=show?'Back to champion builds':'Best holder for this item';
    if(show){
      champPicker.close();itemPicker.close();
      title.textContent='MetaTFT best holders';
      refreshHolder();
    }else{
      holderPicker.close();
      drawReference();
    }
  }
  function openReference(name,button){
    opener=button;selected=name||selected;itemFilter='';holderSelect.value='';
    holderPicker.refresh();champPicker.close();itemPicker.close();
    champions();setHolderMode(false);reference.showModal();
    if(button)button.setAttribute('aria-expanded','true');
    MetaBuilds.request(selected);
  }
  window.MetaReference={open:openReference,selected:()=>selected,filter(id){itemFilter=id;matchEquipped=true;document.getElementById('reference-equipped').checked=true;drawReference();},refresh:drawReference,openPage};
  document.getElementById('reference-pivot').addEventListener('click',()=>DecisionUI.openPivot(selected));
  document.getElementById('reference-clear').addEventListener('click',()=>{itemFilter='';drawReference();});
  holderMode.addEventListener('click',()=>{
    const show=holderView.hidden;
    setHolderMode(show);
    if(!show)MetaBuilds.request(selected);
  });
  holderSelect.addEventListener('change',refreshHolder);
  document.addEventListener('click',e=>{const b=e.target.closest('[data-champion-builds]');if(b)openReference(b.dataset.championBuilds,b);});
  champSelect.addEventListener('change',()=>{selected=champSelect.value;itemFilter='';drawReference();MetaBuilds.request(selected);});
  itemSelect.addEventListener('change',()=>{itemFilter=itemSelect.value;drawReference();});
  document.getElementById('reference-equipped').addEventListener('change',e=>{matchEquipped=e.target.checked;drawReference();});
  document.getElementById('reference-results').addEventListener('click',e=>{const b=e.target.closest('[data-reference-filter]');if(b){itemFilter=b.dataset.referenceFilter;drawReference();}});
  document.getElementById('reference-site').addEventListener('click',()=>{
    MetaReference.openPage(MetaBuilds.unitPage(selected),selected+' · MetaTFT',IconUI.champion(selected));
  });
  site.addEventListener('close',()=>{if(!site.open)frame.removeAttribute('src');});
  reference.addEventListener('close',()=>{champPicker.close();itemPicker.close();holderPicker.close();if(opener){opener.setAttribute('aria-expanded','false');if(opener.isConnected)opener.focus();}});
  document.addEventListener('carousel-meta-updated',()=>{
    if(reference.open)(holderView.hidden?drawReference:drawHolder)();
  });
  document.addEventListener('carousel-new-game',()=>{reference.close();site.close();});
  const oldRender=render;render=function(){
    oldRender();
    for(const card of document.querySelectorAll('#queue .qcard')){
      const q=state.queue.find(q=>q.uid===card.dataset.queueUid),owner=card.querySelector('.item-owner');if(!q?.champion||!owner)continue;
      const b=document.createElement('button');b.className='queue-champion';b.dataset.championBuilds=q.champion;b.innerHTML=owner.innerHTML;b.setAttribute('aria-label',q.champion+' item builds');b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');owner.replaceChildren(b);
    }
    if(reference.open){
      if(lastSnapshot!==Academy.snapshot)champions();
      if(holderView.hidden){MetaBuilds.request(selected);drawReference();}
      else refreshHolder();
    }
  };
  render();
})();
