const KEY='carousel-tracker-v1';
const META_CACHE_KEY='carousel-metatft-v2';
const components=componentOrder.map(id=>byId[id]);
const shortNames={BFSword:'B.F. Sword',RecurveBow:'Bow',NeedlesslyLargeRod:'Rod',TearOfTheGoddess:'Tear',ChainVest:'Vest',NegatronCloak:'Cloak',GiantsBelt:'Belt',SparringGloves:'Gloves',Spatula:'Spatula',FryingPan:'Pan'};
let state=OfflineTracker.newGame(),history=[],storageOK=true;
try {const saved=JSON.parse(localStorage.getItem(KEY));if(saved)state=OfflineTracker.cleanState(saved);} catch(e){storageOK=false;}
LootTracker.ensure(state);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(id,cls='')=>`<img class="icon ${cls}" src="${byId[id].icon}" alt="" width="38" height="38">`;
const btn=(action,id,label,text,cls='',disabled=false)=>`<button data-action="${action}" data-id="${id}" data-focus="${action}-${id}" aria-label="${esc(label)}" title="${esc(label)}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
const componentRail=`<aside class="component-rail panel" aria-label="Component bench">
  <div class="component-heading"><h2>Components</h2></div>
  <button id="component-toggle" type="button" aria-expanded="false" aria-controls="bench">
    <strong>Components</strong><span class="component-chevron" aria-hidden="true">⌃</span>
  </button>
  <div id="bench" class="benchgrid"></div>
</aside>`;
document.getElementById('app').innerHTML=`
<header class="topbar">
  <div class="brand"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 2 29 9v14l-13 7L3 23V9Z" stroke="currentColor" stroke-width="1.8"/><path d="m16 8 7 4v8l-7 4-7-4v-8Z" stroke="currentColor" stroke-width="1.8"/></svg><div><h1 id="app-title">Carousel</h1><div id="comp-fit" hidden></div></div></div>
  <div class="topright"><div class="actions">
    <div class="site-actions"><button id="academy-home" type="button" class="quiet" aria-haspopup="dialog">TFTAcademy</button><button id="metatft-home" type="button" class="quiet" aria-haspopup="dialog">MetaTFT</button></div>
    <button data-action="undo" id="undo" class="quiet" disabled>↶ Undo</button>
    <div class="game-actions"><button id="paste-comp" type="button" class="quiet" aria-haspopup="dialog">Paste a comp</button><button data-action="reset" class="quiet">New game</button></div>
  </div></div>
</header>
<main class="wrap">
  <div id="storage-warning"></div>
  <div class="climb-layout">
    <div class="climb-plan">
      <p id="goal-title" class="goal-title"></p>
      <div class="workspace">
        <aside class="rightcol panel shopping" aria-labelledby="shopping-title">
          <div class="panelhead"><h2 id="shopping-title">Carousel priorities</h2></div>
          <p class="shoppingintro">The components your builds still need.</p>
          <p id="next-item-badge" class="next-item-badge" hidden></p><div id="shopping" class="shoppinglist"></div>
          <div class="shoppingfoot">Got one = carousel · ★ Pin to put first</div>
        </aside>
      </div>
    </div>
    <div class="plan-tools">
      ${componentRail}
      <section class="build-queue" aria-labelledby="queue-title">
        <div class="queuehead"><div><h2 id="queue-title">Build Queue</h2></div></div>
        <p id="queue-drag-help" class="visuallyhidden">Press Space to move, use the arrow keys to reorder, then press Enter to drop or Escape to cancel.</p>
        <div id="queue"></div><div id="completed"></div>
      </section>
    </div>
    <section class="plan-overview" aria-label="TFTAcademy guide" hidden></section>
  </div>
  <footer class="footer"><span id="saved">Saved in this browser</span><span>Recipes · Patch ${esc(DATA.patch)} · <a href="https://tftacademy.com/api/assets/items?set=${DATA.set}" target="_blank" rel="noopener">${esc(DATA.source)}</a></span></footer>
</main>
<div class="toast" id="toast" role="status" aria-live="polite"></div>`;
const componentToggle=document.getElementById('component-toggle');
const goalTitle=document.getElementById('goal-title');
componentToggle.addEventListener('click',()=>{
 componentToggle.setAttribute('aria-expanded',String(componentToggle.getAttribute('aria-expanded')==='false'));
});
function render(){
 const focus=document.activeElement?.dataset.focus;
 QueueOrder.ensure(state);
 const guide=CompFinder.goalGuide(state),goalPlan=CompFinder.goalPlan(state);
 const selected=guide||Academy.guide(state);
 const title=selected?Academy.compHeading(selected):state.activeComp?.title;
 goalTitle.textContent=guide?`Goal: ${title}`:title?`Goal: ${title} — current data unavailable`:'No comp selected';
 const a=Tracker.allocate(goalPlan,DATA.items),done=state.queue.filter(q=>q.done);
 const goalUids=new Set(a.rows.map(q=>q.uid));
 const manual=Tracker.allocate({...state,queue:state.queue.filter(q=>!q.done&&!goalUids.has(q.uid))},DATA.items);
 const next=a.rows[0],nextBadge=document.getElementById('next-item-badge');
 nextBadge.hidden=!guide;
 if(next){
   const item=byId[next.item],name=esc(item.name),covered=next.slots.filter(slot=>slot.have).length;
   const status=item.special?'Record when received':covered===next.slots.length?'Ready to make':covered+' / '+next.slots.length+' components';
   nextBadge.innerHTML=`${icon(item.id)}<strong class="next-item-name" title="${name}">Next: <span>${name}</span></strong><span class="next-item-status">${status}</span>`;
 }else{
   nextBadge.textContent=nextBadge.hidden?'':'Queue complete';
 }
 const queueCard=q=>{const i=byId[q.item];return `<article class="qcard" data-queue-uid="${q.uid}" aria-label="${esc(i.name)} · ${esc(q.champion||'Unassigned')}"><div class="qtop"><button class="queue-grip" aria-label="Reorder ${esc(i.name)}" aria-describedby="queue-drag-help" aria-pressed="false" data-focus="drag-${q.uid}">⠿</button>${icon(i.id)}<div class="itemtitle"><h3>${esc(i.name)}</h3>${q.champion?`<small class="item-owner">For ${q.earlyChampion&&q.earlyChampion!==q.champion?`${IconUI.championLabel(q.earlyChampion)} → `:''}${IconUI.championLabel(q.champion)}</small>`:'<small class="item-owner">Unassigned</small>'}</div><div class="recipe">${q.slots.map((c,idx)=>`${idx?'<span class="plus">+</span>':''}${c.have?`<span class="componentpill have" title="${esc(byId[c.id].name)} ready">${icon(c.id)}<span aria-hidden="true">✓</span></span>`:`<button class="componentpill" data-action="gain" data-id="${c.id}" data-focus="slot-${q.uid}-${idx}" aria-label="Record one ${esc(byId[c.id].name)} received">${icon(c.id)}<span aria-hidden="true">+</span></button>`}`).join('')}</div>${btn('remove',q.uid,`Remove ${i.name}`,'×','remove')}</div><div class="qbottom">${btn('mark-built',q.uid,'Mark as built: '+i.name,'Mark as built','mark-built')}</div></article>`;};
 document.getElementById('queue').innerHTML=(a.rows.map(queueCard).join('')+
   (manual.rows.length?'<h3 class="manual-queue-heading">Tracked items outside the live goal</h3>'+manual.rows.map(queueCard).join(''):''))||`<div class="empty"><div class="emptyicon" aria-hidden="true">${done.length?'✓':'+'}</div><h3>${done.length?'Every build, checked off.':'No items queued yet'}</h3><p>${done.length?'Your completed items are tracked above.':'Choose a comp in Explore builds or paste an Academy team code.'}</p></div>`;
 document.getElementById('completed').innerHTML=done.map(q=>`<div class="completeitem" role="listitem" title="${esc(byId[q.item].name)}${q.champion?' · '+esc(q.champion):''}" aria-label="${esc(byId[q.item].name)}${q.champion?' for '+esc(q.champion):''}">${icon(q.item)}${q.champion?IconUI.champion(q.champion,'completed-portrait'):''}${btn('restore',q.uid,`Restore ${byId[q.item].name}${q.champion?' for '+q.champion:''} to queue and return its tracked ingredients`,'Restore','quiet')}</div>`).join('');
 const needs=OfflineTracker.rankedNeeds(state,a.needs);
 document.getElementById('shopping').innerHTML=needs.map(({id,count,items})=>`<div class="need ${state.pins.includes(id)?'pinned':''}"><div class="needtop">${icon(id)}<div class="needname">${esc(byId[id].name)}<small title="${esc(items.join(', '))}">For ${esc(items[0])}${items.length>1?` +${items.length-1}`:''}</small></div><span class="needed" aria-label="${count} needed">×${count}</span></div><div class="needactions"><button class="pin ${state.pins.includes(id)?'active':''}" data-action="pin" data-id="${id}" data-focus="pin-${id}" aria-label="Prioritize ${esc(byId[id].name)}" aria-pressed="${state.pins.includes(id)}">${state.pins.includes(id)?'★':'☆'}</button>${btn('gain',id,`Got one ${byId[id].name} from carousel`,'+ Got one','got')}</div></div>`).join('')||`<div class="shopempty" style="grid-column:1/-1"><b>${a.rows.some(q=>byId[q.item].special)?'No components left to chase.':a.rows.length?'You have the ingredients.':done.length?'All planned items made.':'Your shopping list starts here.'}</b>${a.rows.length?'Check off your items as you make them.':'Add a build to see which components to collect.'}</div>`;
 document.getElementById('bench').innerHTML=components.map(c=>`<div class="benchitem ${(state.owned[c.id]||0)?'has':''}">${IconUI.itemIcon(c.id)}<div class="counter">${btn('lose',c.id,`Remove one ${c.name}`,'−','',!(state.owned[c.id]>0))}<output aria-label="${esc(c.name)} owned">${state.owned[c.id]||0}</output>${btn('gain',c.id,`Add one ${c.name}`,'+','',(state.owned[c.id]||0)>=99)}</div></div>`).join('');
 document.getElementById('undo').disabled=!history.length;
 document.getElementById('storage-warning').innerHTML=storageOK?'':'<p class="storagewarn">This browser couldn’t save your tracker.</p>';
 document.getElementById('saved').textContent=storageOK?'Saved in this browser':'Session only · Changes may not survive closing this tab';
 if(focus) document.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({preventScroll:true});
}
function save(){QueueOrder.ensure(state);LootTracker.ensure(state);try{localStorage.setItem(KEY,JSON.stringify(state));storageOK=true;}catch(e){storageOK=false;}}
let toastTimer;function toast(s){document.getElementById('toast').textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>document.getElementById('toast').textContent='',2400);}
function mutate(fn,message='Tracker updated.'){history.push(JSON.stringify(state));if(history.length>40)history.shift();fn();save();render();toast(message);}
const itemPivotConfirm=document.createElement('dialog');
itemPivotConfirm.setAttribute('aria-labelledby','item-pivot-confirm-title');
itemPivotConfirm.setAttribute('aria-describedby','item-pivot-confirm-message');
itemPivotConfirm.innerHTML=`<h2 id="item-pivot-confirm-title">Confirm item pivot</h2>
 <p id="item-pivot-confirm-message"></p><form method="dialog" class="dialogactions">
 <button value="cancel" autofocus>Cancel</button><button value="confirm" class="primary">Confirm</button></form>`;
document.body.append(itemPivotConfirm);
let pendingItemPivot;
itemPivotConfirm.querySelector('form').addEventListener('submit',event=>{
 event.preventDefault();
 const commit=pendingItemPivot;
 pendingItemPivot=null;
 itemPivotConfirm.close();
 if(event.submitter?.value==='confirm')commit?.();
});
itemPivotConfirm.addEventListener('close',()=>{if(!itemPivotConfirm.open)pendingItemPivot=null;});
function applyItemPivot(apply,message,onApplied){
 if(itemPivotConfirm.open)return;
 const next=structuredClone(state);
 if(!apply(next))return;
 const holders=rows=>rows.map(q=>q.champion?IconUI.championLabel(q.champion):'an unassigned holder').join(', ');
 const warnings=PivotPlanner.addedQueueCopies(state,next).map(({item,added,existing})=>{
   const name=byId[item].name;
   return existing.length?`${esc(name)} is already queued for ${holders(existing)}. Also queue it for ${holders(added)}?`
     :`Queue ${esc(name)} for ${holders(added)}? Each assignment needs its own copy.`;
 });
 if(!warnings.length){
   mutate(()=>{state=next;},message);
   onApplied?.();
   return;
 }
 const before=JSON.stringify(state),revision=Academy.revision;
 pendingItemPivot=()=>{
   if(Academy.revision!==revision||JSON.stringify(state)!==before){
     toast('The plan changed. Review the pivot again.');
     return;
   }
   mutate(()=>{state=next;},message);
   onApplied?.();
 };
 itemPivotConfirm.querySelector('p').innerHTML=warnings.join('\n\n');
 itemPivotConfirm.showModal();
}
function newGame(){
 // Invalidate in-flight imports and stats before clearing their storage.
 AcademyUI.cancelPending();
 seraphineReminder.close();
 state=OfflineTracker.newGame();
 history=[];
 try {
   for(const key of [KEY,'carousel-academy-v7',META_CACHE_KEY,'carousel-offline-preferences-v1']){
     localStorage.removeItem(key);
   }
 } catch {
   storageOK=false;
   componentToggle.setAttribute('aria-expanded','false');
   document.dispatchEvent(new Event('carousel-new-game'));
   toast('New game started. Saved data couldn’t be cleared in this browser.');
   return;
 }
 // Reinitialize the dialogs and in-memory caches, then check live data on startup.
 location.reload();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const {action,id}=b.dataset,q=state.queue.find(q=>q.uid===id);
 if(action==='reset'){newGame();return;}
 if(action==='undo'){if(history.length){state=JSON.parse(history.pop());save();render();toast('Last change undone.');}return;}
 if(action==='gain'&&(state.owned[id]||0)<99)mutate(()=>LootTracker.gain(state,id,b.closest('#shopping')?'carousel':b.closest('#bench')?'loot':'other'),`${byId[id].name} collected.`);
 if(action==='lose'&&state.owned[id]>0)mutate(()=>LootTracker.remove(state,id),`${byId[id].name} removed from bench.`);
 if(action==='pin')mutate(()=>state.pins=state.pins.includes(id)?state.pins.filter(x=>x!==id):[...state.pins,id],`${byId[id].name} priority changed.`);
 if(action==='remove'&&q)mutate(()=>state.queue=state.queue.filter(x=>x.uid!==id),`${byId[q.item].name} removed. Undo to bring it back.`);
 if(action==='mark-built'&&q&&!q.done){
   mutate(()=>OfflineTracker.receive(state,q),`${byId[q.item].name} marked as built.`);
   const restore=document.querySelector(`[data-focus="restore-${CSS.escape(id)}"]`);
   const drawer=restore?.closest('.completed-drawer');
   if(drawer)drawer.open=true;
   restore?.focus({preventScroll:true});
 }
 if(action==='restore'&&q&&q.done)mutate(()=>Tracker.restore(state,q),`${byId[q.item].name} returned to queue${Object.values(q.used||{}).some(Boolean)?'; recorded ingredients returned to bench':''}.`);
});
render();
