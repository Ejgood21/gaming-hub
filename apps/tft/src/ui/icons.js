// Use the Academy cost palette for the five build styles.
const compBorders = new Map([
  ['1-Cost Reroll', '#acacac'],
  ['2-Cost Reroll', '#22c55e'],
  ['3-Cost Reroll', '#0090ff'],
  ['4-Cost Fast 8', '#a855f7'],
  ['Fast 9', '#eab308']
]);

// Verified against the Academy tierlist and its published sticker definitions.
const compStickers = new Map([
  [-1, ['Variations', '#afff00', '<path d="M12 5v14M6 11l6 5 6-5M10 7l2-2 2 2M6 14v-3h3m6 0h3v3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>']],
  [1, ['New', '#ffce00', '<path d="M12 6v12M6 12h12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>']],
  [2, ['Rising', '#afff00', '<path d="m12 5 4 5H8z"/><path d="m12 11 4 5H8z" opacity=".65"/>']],
  [3, ['Falling', '#ff002b', '<path d="m12 19 4-5H8z"/><path d="m12 13 4-5H8z" opacity=".65"/>']],
  [4, ['Experimental', '#31c8ff', '<path d="M9 5h6M10 5v5l-3.4 6.5a1.5 1.5 0 0 0 1.4 2h8a1.5 1.5 0 0 0 1.4-2L14 10V5M8 14h8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>']],
  [5, ['Risky', '#ff002b', '<path d="m13 5-6 8h4l-1 6 7-9h-5z"/>']],
  [6, ['Meta', '#ffce00', '<path d="m12 5 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>']],
  [7, ['Danger', '#ff002b', '<path d="m8 8 8 8m0-8-8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>']],
  [8, ['S Tier', '#ff002b', '<path d="M16 8c-1-2-7-2-7 1 0 4 7 2 7 6 0 3-6 3-8 1" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>']],
  [9, ['A Tier', '#ff6700', '<path d="m8 17 4-10 4 10m-6.5-3.5h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>']],
  [10, ['B Tier', '#ffce00', '<path d="M9 12h4c4 0 4-5 0-5H9v10h4c4 0 4-5 0-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>']],
  [11, ['C Tier', '#afff00', '<path d="M16 8c-4-3-8 0-8 4s4 7 8 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>']]
]);

function compSticker(value){
  const sticker=compStickers.get(value);
  if(!sticker)return '';
  const [label,fill,glyph]=sticker;
  return `<span class="comp-sticker" title="${label}"><svg viewBox="0 0 24 24"><path d="M12 1 22 6.5v11L12 23 2 17.5v-11Z" fill="${fill}"/>${glyph}</svg></span>`;
}

/* Shared portraits and searchable icon selectors. Native selects remain the
   state/event source; visible controls support mouse and keyboard navigation. */
const IconUI = {
  champion(name,cls=''){
    const normalized=Academy.normalizeName(name);
    const matches=c=>c.apiName===name||Academy.normalizeName(c.name)===normalized;
    const c=Academy.snapshot.champions.find(matches)||ACADEMY_BUNDLED.champions.find(matches);
    if(!c)return `<span class="champ-fallback ${cls}" aria-hidden="true">?</span>`;
    const embedded=ACADEMY_BUNDLED.champions.find(u=>u.apiName===c.apiName)?.icon;
    const src=embedded?.startsWith('data:')?embedded:c.icon||'https://assets.tftacademy.com/champions/champion_icons/'+encodeURIComponent(c.apiName)+'.webp';
    return `<img class="champ-icon ${cls}" src="${esc(src)}" alt="" width="28" height="28">`;
  },
  itemLabel(id){return `<span class="inline-entity">${icon(id)}<span>${esc(byId[id].name)}</span></span>`;},
  itemIcon(id){const name=esc(byId[id].name);return `<span class="item-icon" role="img" aria-label="${name}" title="${name}">${icon(id)}</span>`;},
  tierBadge(tier){
    const label=`${tier} tier · ${MetaBuilds.isRecommendedTier(tier)?'Recommended':'Below threshold'}`;
    return `<b class="build-tier tier-${tier}" aria-label="${label}" title="${label}">${tier}</b>`;
  },
  championLabel(name,apiName=name){return `<span class="inline-entity">${this.champion(apiName)}<span>${esc(name)}</span></span>`;},
  comp(guide){
    const border=compBorders.get(guide.style)||'#c0c0c0';
    const augment=guide.augmentIconId||guide.mainAugment?.apiName;
    const item=guide.mainItem?.apiName;
    const secondary=[];
    if(augment){
      const name=Academy.snapshot.augments?.find(a=>a.apiName===augment)?.name||augment;
      secondary.push(`<span class="comp-secondary" title="${esc(name)}">${augmentIcon(augment)}</span>`);
    }
    if(item){
      const bundled=ACADEMY_BUNDLED.items.find(i=>i.apiName===item);
      const name=Academy.snapshot.items.find(i=>i.apiName===item)?.name||bundled?.name||item;
      const src=bundled?.icon||'https://assets.tftacademy.com/items/'+encodeURIComponent(item)+'.webp';
      secondary.push(`<span class="comp-secondary" title="${esc(name)}"><img src="${esc(src)}" alt="" loading="lazy"></span>`);
    }
    return `<span class="comp-icon" style="--comp-border:${border}" aria-hidden="true">${this.champion(guide.mainChampion?.apiName||guide.title,'comp-portrait')}${compSticker(guide.sticker)}${secondary.length?`<span class="comp-secondaries">${secondary.join('')}</span>`:''}</span>`;
  },
  compLabel(guide){return `<span class="inline-entity">${this.comp(guide)}<span>${esc(guide.title)}</span></span>`;},
  picker(select,kind,label,noMatch=()=> 'No matches',{iconsOnly=false}={}){
    select.hidden=true;select.setAttribute('aria-hidden','true');select.tabIndex=-1;
    const wrap=document.createElement('div');wrap.className='icon-select';
    const trigger=document.createElement('button');trigger.type='button';trigger.id=select.id+'-trigger';trigger.className='icon-select-trigger';trigger.setAttribute('aria-label',label);trigger.setAttribute('aria-expanded','false');
    const pop=document.createElement('div');pop.className='icon-select-popup';pop.hidden=true;pop.id=select.id+'-choices';trigger.setAttribute('aria-controls',pop.id);
    pop.innerHTML=`<input type="search" class="icon-select-search" placeholder="Search ${kind==='champion'?'champions':kind==='augment'?'augments':'items'}…" aria-label="Search ${label.toLowerCase()}" autocomplete="off"><div class="icon-select-options" role="group" aria-label="${esc(label)} options"></div>`;
    wrap.append(trigger,pop);select.after(wrap);
    const search=pop.querySelector('input'),list=pop.querySelector('.icon-select-options');
    const picture=value=>!value?'<span class="any-icon" aria-hidden="true">✦</span>':kind==='champion'?IconUI.champion(value):kind==='augment'?augmentIcon(value):byId[value]?icon(value):'';
    const close=()=>{pop.hidden=true;trigger.setAttribute('aria-expanded','false');};
    const searchable=text=>kind==='augment'?Academy.normalizeName(text):text.toLowerCase();
    const caption=o=>iconsOnly&&o.value?'':`<span>${esc(o.textContent)}</span>`;
    const draw=()=>{const q=searchable(search.value);list.innerHTML=[...select.querySelectorAll('option')].filter(o=>
      (kind!=='augment'||!o.value.startsWith('reference:')||q)&&searchable(o.textContent).includes(q)).map(o=>`<button type="button" data-option-value="${esc(o.value)}" class="icon-select-option" aria-pressed="${o.value===select.value}"${iconsOnly?` aria-label="${esc(o.textContent)}" title="${esc(o.textContent)}"`:''}>${picture(o.value)}${caption(o)}${o.dataset.cue?`<small>${esc(o.dataset.cue)}</small>`:''}${o.value===select.value?'<b>✓</b>':''}</button>`).join('')||'<span class="picker-no-match" role="status">'+esc(noMatch(search.value))+'</span>';};
    const open=()=>{search.value='';draw();pop.hidden=false;trigger.setAttribute('aria-expanded','true');search.focus();};
    const refresh=()=>{const o=[...select.querySelectorAll('option')].find(o=>o.value===select.value)||select.querySelector('option');trigger.innerHTML=picture(o?.value||'')+(o?caption(o):'<span>Choose</span>')+'<span class="picker-chevron">⌄</span>';if(iconsOnly){trigger.title=o?.textContent||label;trigger.setAttribute('aria-label',o?.value?`${label}: ${o.textContent}`:label);}if(!pop.hidden)draw();};
    trigger.addEventListener('click',()=>pop.hidden?open():close());
    trigger.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();open();}});
    search.addEventListener('input',draw);
    pop.addEventListener('keydown',e=>{const options=[...list.querySelectorAll('button')],at=options.indexOf(document.activeElement);if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();trigger.focus();}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();options[e.key==='Home'?0:e.key==='End'?options.length-1:e.key==='ArrowDown'?Math.min(options.length-1,at+1):Math.max(0,at-1)]?.focus();}else if(e.key==='Enter'&&document.activeElement===search){e.preventDefault();options[0]?.click();}});
    list.addEventListener('click',e=>{const b=e.target.closest('[data-option-value]');if(!b)return;select.value=b.dataset.optionValue;close();select.dispatchEvent(new Event('change',{bubbles:true}));refresh();trigger.focus();});
    document.addEventListener('click',e=>{if(!wrap.contains(e.target))close();});
    select.addEventListener('change',refresh);refresh();
    return {refresh,close};
  }
};
document.addEventListener('error',event=>{
  const img=event.target;
  if(!img.classList?.contains('champ-icon'))return;
  const fallback=document.createElement('span');
  fallback.className=img.className;
  fallback.classList.replace('champ-icon','champ-fallback');
  fallback.textContent='?';
  fallback.setAttribute('aria-hidden','true');
  img.replaceWith(fallback);
},true);
