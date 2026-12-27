import assert from 'node:assert/strict';
import {checkItemIcons} from './p132-browser.mjs';

export async function receiveItem(page, name, id) {
  await page.getByRole('button',{name:'Record received item',exact:true}).click();
  await page.locator('#receive-search').fill(name);
  await page.locator(`[data-receive-item="${id}"]`).click();
}

export async function checkAdviceGoal(page, title) {
  assert.match(await page.locator('#goal-title').innerText(),new RegExp('^Goal: '+RegExp.escape(title)));
  const compHeading = await page.locator('#academy-build-title').innerText();
  assert.equal(await page.locator('#queue-title').innerText(),'Build Queue');
  assert.equal(await page.locator('#shopping-title').innerText(),'Carousel priorities');
  const firstTarget=await page.locator('#queue .qcard h3').first().innerText();
  assert.equal(await page.locator('#next-item-badge .next-item-name').innerText(),'Next: '+firstTarget);
  await page.getByRole('button',{name:'Augment choices',exact:true}).click();
  assert.equal(await page.locator('#augment-goal').innerText(),'Goal: '+title);
  await page.getByRole('button',{name:'Close augment chooser',exact:true}).click();
  await page.getByRole('button',{name:'Anvil choices',exact:true}).click();
  assert.equal(await page.locator('#anvil-goal').innerText(),'Goal: '+title);
  await page.getByRole('button',{name:'Close anvil choices',exact:true}).click();
  const editor=page.locator('.plan-champions');
  if(await editor.getAttribute('open')===null)await editor.locator('summary').click();
  await editor.getByRole('button',{name:'Browse',exact:true}).click();
  const shop=page.getByRole('dialog',{name:'Shop flags · '+compHeading,exact:true});
  await shop.locator('.goal-shop-flag').first().waitFor();
  assert.ok((await shop.locator('.goal-shop-flag').evaluateAll(
    flags=>flags.map(flag=>flag.title))).every(name=>name===title));
  await shop.getByRole('button',{name:'Close champion picker',exact:true}).click();
}

export async function checkHolderCard(page, id, name) {
  const card=page.locator(`[data-holder-item="${id}"]`);
  await card.getByRole('heading',{name}).waitFor({timeout:60000});
  assert.equal(await card.locator('.holder-advice-build img').count(),3);
  await checkItemIcons(card.locator('.item-icon'));
  const stats = card.locator('.holder-advice-stats');
  const tier = await stats.locator('.build-tier').innerText();
  const threshold = /^[SA]$/.test(tier)?'Recommended':'Below threshold';
  assert.match(await stats.innerText(),new RegExp(`^MetaTFT across all comps\\s+${tier}\\s+${threshold} · \\d+\\.\\d{2} avg place · [\\d,]+ games$`));
  return card;
}

async function checkUnrecommendedEmblem(page, id, name) {
  const advice=page.locator('#holder-advice');
  const line=advice.locator('.holder-advice-message').filter({hasText:'No MetaTFT build uses this item yet this patch.'})
    .filter({has:page.getByRole('img',{name,exact:true})});
  const below=advice.locator(`[data-holder-item="${id}"]`).filter({hasText:'Below threshold'});
  await line.or(below).waitFor({timeout:60000});
  await checkItemIcons(line.or(below).locator('.item-icon'));
  if(await below.count()){
    assert.match(await below.locator('h3').innerText(),/can hold this item/);
    for(const action of await below.getByRole('button',{name:/^Switch goal to /}).all()){
      assert.equal(await action.isEnabled(),true);
    }
  }
}

export async function checkLiveHolderAdvice(page, width) {
  const initial='AD Juggs (Vayne)';
  const goal=page.locator('#goal-title');
  await page.getByRole('button',{name:'Choose '+initial,exact:true}).click();
  await checkAdviceGoal(page,initial);

  await receiveItem(page,'Heartsteel Emblem','Academy_DA_Heartsteel19_Emblem');
  await checkUnrecommendedEmblem(page,'Academy_DA_Heartsteel19_Emblem','Heartsteel Emblem');

  const emblem='Academy_DA_Arcanist19_Emblem';
  await receiveItem(page,'Arcanist Emblem',emblem);
  const verdict=await checkHolderCard(page,emblem,/^(?:Pivot to .+ with .+|.+ can hold this item (?:in|on the early board for) .+)$/);
  assert.match(await goal.innerText(),new RegExp('^Goal: '+RegExp.escape(initial)+'(?: · |$)'));
  const pivot=verdict.getByRole('button',{name:/^Switch goal to /});
  const tier=await verdict.locator('.build-tier').innerText();
  const recommendsPivot=(await verdict.locator('h3').innerText()).startsWith('Pivot to ');
  if (!await pivot.count()) {
    assert.equal(recommendsPivot,false);
    if (/^[SA]$/.test(tier)) assert.ok((await verdict.locator('h3').innerText()).endsWith(initial));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    console.log(`${width} × 844 · live emblem holder (${tier} tier) and item icon tooltips passed`);
    return;
  }
  if(recommendsPivot)assert.match(tier,/^[SA]$/);
  const destination=(await pivot.innerText()).replace(/^Switch goal to /,'');
  assert.notEqual(destination,initial);
  if(width===390)await pivot.tap();
  else await pivot.click();
  await checkAdviceGoal(page,destination);
  await checkHolderCard(page,emblem,new RegExp('can hold this item (?:in|on the early board for) '+RegExp.escape(destination)));
  const pending=await page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')).queue.filter(q=>!q.done));
  assert.ok(pending.length&&pending.every(q=>q.sourceComp===destination));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  console.log(`${width} × 844 · live emblem, exact no-use, and one-tap goal pivot to ${destination} passed`);
}
