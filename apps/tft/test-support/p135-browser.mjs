import assert from 'node:assert/strict';
import {checkHolderCard, receiveItem} from './p129-browser.mjs';

const rageblade='GuinsoosRageblade';

export async function chooseHolderGoal(page, title) {
  await page.locator('#academy-status').getByText(/^Live · Patch /).waitFor({timeout:25000});
  const explore=page.getByRole('button',{name:'Explore builds',exact:true});
  if(await explore.isVisible())await explore.click();
  const choose=page.getByRole('button',{name:`Choose ${title}`,exact:true});
  if(!await choose.count())await page.locator('#finder-more').click();
  await choose.click();
  assert.match(await page.locator('#goal-title').innerText(),new RegExp('^Goal: '+RegExp.escape(title)+'(?: · |$)'));
}

async function checkPickerLayout(dialog, popupId, actionId) {
  const popup=dialog.locator(`#${popupId}`);
  const search=popup.getByRole('searchbox');
  assert.ok(await search.evaluate(el=>document.activeElement===el));
  await search.press('End');
  assert.deepEqual(await popup.evaluate((popup,actionId)=>{
    const dialog=popup.closest('dialog');
    const bounds=dialog.getBoundingClientRect();
    const box=popup.getBoundingClientRect();
    const list=popup.querySelector('.icon-select-options');
    const last=list.querySelector('button:last-child');
    const hit=el=>{
      const {left,top,width,height}=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(left+width/2,top+height/2));
    };
    return {
      popupFits:box.left>=bounds.left&&box.right<=bounds.right&&box.top>=bounds.top&&box.bottom<=bounds.bottom,
      listScrolled:list.scrollHeight>list.clientHeight&&list.scrollTop>0,
      lastReachable:document.activeElement===last&&hit(last),
      searchReachable:hit(popup.querySelector('input')),
      actionReachable:hit(document.getElementById(actionId))
    };
  },actionId),{popupFits:true,listScrolled:true,lastReachable:true,searchReachable:true,actionReachable:true});
  return search;
}

async function checkAssignHolder(page, champion) {
  await page.locator('#board-extras [data-assign-holder]').click();
  const dialog=page.locator('#assign-holder[open]');
  const trigger=dialog.getByRole('button',{name:'Item holder',exact:true});
  await trigger.click();
  const search=await checkPickerLayout(dialog,'holder-select-choices','holder-save');
  await search.fill(champion);
  assert.equal(await dialog.locator('#holder-select-choices .icon-select-option').count(),1);
  await search.press('Enter');
  assert.equal(await dialog.locator('#holder-select').inputValue(),champion);
  await trigger.press('ArrowDown');
  await dialog.getByRole('button',{name:'Assign item',exact:true}).click();
  assert.equal(await dialog.isVisible(),false);
  const queue=await page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')).queue);
  assert.equal(queue.find(q=>q.item===rageblade&&q.done).champion,champion);
}

export async function checkLuckyKayleHolder(page, guide, champions) {
  await chooseHolderGoal(page,guide.title);
  const eligible=[guide.mainChampion,...guide.earlyComp.filter(unit=>unit.items?.length)]
    .map(unit=>RegExp.escape(champions.find(c=>c.apiName===unit.apiName).name));

  await page.getByRole('button',{name:'Record received item',exact:true}).click();
  const receive=page.getByRole('dialog',{name:'Received a completed item',exact:true});
  await receive.getByRole('button',{name:'Received item holder',exact:true}).click();
  const holderSearch=await checkPickerLayout(receive,'receive-champion-choices','receive-search');
  await holderSearch.press('Escape');
  await receive.getByRole('searchbox',{name:'Find an item',exact:true}).fill('Rageblade');
  await receive.locator(`[data-receive-item="${rageblade}"]`).click();

  const statsHeading=new RegExp(`^(?:${eligible.join('|')}) can hold this item (?:in|on the early board for) Lucky Kayle$`);
  const card=page.locator(`[data-holder-item="${rageblade}"]`);
  const verdict=card.getByRole('heading',{name:statsHeading}).or(card.getByRole('heading',{name:'Try Kayle in Lucky Kayle',exact:true}));
  await verdict.waitFor({timeout:60000});
  if(statsHeading.test(await verdict.innerText()))await checkHolderCard(page,rageblade,statsHeading);
  else assert.equal(await card.locator('.holder-advice-stats').count(),0);
  assert.doesNotMatch(await card.innerText(),/Olaf/);
  console.log(`${page.viewportSize().width} × 844 · Lucky Kayle + Guinsoo’s Rageblade · ${await verdict.innerText()}`);
  await checkAssignHolder(page,'Kayle');
}

export async function checkNoItemHolder(page, guide) {
  await chooseHolderGoal(page,guide.title);
  await page.getByRole('button',{name:'Open Morgana item builds',exact:true}).click();
  const reference=page.locator('#meta-reference');
  await reference.locator('#reference-results [data-reference-filter="GuinsoosRageblade"]').first().waitFor();
  await reference.getByRole('button',{name:'Close builds',exact:true}).click();

  await receiveItem(page,'Rageblade',rageblade);
  const judgment=page.locator(`[data-holder-item="${rageblade}"]`);
  await judgment.getByRole('heading',{name:`Try Ahri in ${guide.title}`,exact:true}).waitFor();
  assert.match(await judgment.innerText(),/Judgment call/);
  assert.equal(await judgment.locator('.holder-advice-build,.holder-advice-stats').count(),0);
  assert.doesNotMatch(await judgment.innerText(),/Morgana can hold|avg place|games/);
  await checkAssignHolder(page,'Ahri');
}
