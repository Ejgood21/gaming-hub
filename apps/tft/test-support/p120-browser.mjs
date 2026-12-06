import assert from 'node:assert/strict';
import {waitForLive18_7} from './p112-browser.mjs';

const flickerblade = 'Academy_DA_Artifact_NavoriFlickerblade';
const edgeOfNight = 'GuardianAngel';
const guinsoos = 'GuinsoosRageblade';
const titans = 'TitansResolve';
const yi = 'Master Yi';
const saved = page => page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')));
const ordered = items => [...items].sort();

export async function checkAugmentReasonsAndAnvils(page,width) {
  const augmentButton = page.getByRole('button',{name:'Augment choices',exact:true});
  const anvilButton = page.getByRole('button',{name:'Anvil choices',exact:true});
  const chooser = page.getByRole('dialog',{name:'Choose your augment',exact:true});
  const anvil = page.getByRole('dialog',{name:'Anvil choices',exact:true});
  const closeAugment = chooser.getByRole('button',{name:'Close augment chooser',exact:true});
  const closeAnvil = anvil.getByRole('button',{name:'Close anvil choices',exact:true});
  const chooseYi = page.getByRole('button',{name:'Choose Yi Rengar',exact:true});

  async function newGame() {
    await page.getByRole('button',{name:'New game',exact:true}).click();
    await waitForLive18_7(page);
  }
  async function aimYi() {
    if (!await chooseYi.isVisible()) await page.locator('#finder-more').click();
    await chooseYi.click();
    await page.locator('#app-title').getByText('Yi Rengar',{exact:true}).waitFor();
  }
  async function openFromTop(button,dialog) {
    await page.evaluate(()=>window.scrollTo(0,0));
    const visibleAtTop = await button.evaluate(el=>{
      const {left,top,right,bottom} = el.getBoundingClientRect();
      const hit = document.elementFromPoint((left+right)/2,(top+bottom)/2);
      return !window.scrollY&&left>=0&&right<=innerWidth&&top>=0&&bottom<=innerHeight&&el.contains(hit);
    });
    assert.ok(visibleAtTop,await button.innerText());
    await button.click();
    await dialog.waitFor();
    assert.equal(await page.evaluate(()=>window.scrollY),0);
    assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  const enterAugment = async name => {
    await chooser.getByRole('searchbox').fill(name);
    await chooser.locator('#augment-search-results').getByText(name,{exact:true}).click();
    return chooser.locator('.augment-offer').filter({
      has:page.getByRole('button',{name:new RegExp('^Change offer [1-3]: '+RegExp.escape(name)+'$')})
    });
  };
  const assertTab = async name => {
    await anvil.waitFor();
    assert.equal(await anvil.getByRole('button',{name,exact:true}).getAttribute('aria-pressed'),'true');
  };

  await newGame();
  await openFromTop(augmentButton,chooser);
  await closeAugment.click();
  await openFromTop(anvilButton,anvil);
  await assertTab('Components');
  await closeAnvil.click();
  await aimYi();
  await openFromTop(augmentButton,chooser);

  const caps = await enterAugment('Deadlier Caps');
  assert.equal(await caps.locator('.augment-verdict-line').textContent(),'Do not take Deadlier Caps');
  assert.match(await caps.locator('.augment-phrase').textContent(),/^Ability Power doesn't help this AD comp/);
  await caps.getByRole('button',{name:'Reroll this offer',exact:true}).click();

  const single = await enterAugment('Upward Mobility');
  const singleReason = single.locator('.augment-phrase');
  assert.equal(await singleReason.textContent(),'Only fits AP Fast 9');
  assert.equal(await singleReason.locator('img.champ-icon').count(),1);
  await single.getByText('Why and effect',{exact:true}).click();
  assert.doesNotMatch(await single.innerText(),/Academy recommends this augment|Fits your comp|Decent for your comp/i);
  await single.locator('.augment-description').getByText(/Buying XP costs/).waitFor();

  const several = (await enterAugment('Living Forge')).locator('.augment-phrase');
  assert.equal(await several.textContent(),'Fits several comps');
  assert.equal(await several.locator('.inline-entity').count(),0);

  const components = await enterAugment('Iron Assets');
  await components.getByRole('button',{name:'Took this',exact:true}).click();
  await chooser.waitFor({state:'hidden'});
  await assertTab('Components');
  await closeAnvil.click();
  assert.equal((await saved(page)).chosenAugments[0],'DA_IronAssets');

  await openFromTop(augmentButton,chooser);
  const two = await enterAugment('Nesting Anvils');
  const twoReason = two.locator('.augment-phrase');
  assert.deepEqual(ordered(await twoReason.locator('.inline-entity > span:last-child').allTextContents()),['Adaptor Reroll','Yi Rengar']);
  assert.equal(await twoReason.locator('img.champ-icon').count(),2);
  assert.ok(await chooser.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await two.getByRole('button',{name:'Took this',exact:true}).click();
  await chooser.waitFor({state:'hidden'});
  await assertTab('Artifacts');
  await closeAnvil.click();
  assert.equal((await saved(page)).chosenAugments[1],'DA_NestingAnvils');

  await newGame();
  await openFromTop(augmentButton,chooser);
  const fullItem = await enterAugment('We Stick Together');
  await fullItem.getByRole('button',{name:'Took this',exact:true}).click();
  await chooser.waitFor({state:'hidden'});
  await assertTab('Completed');
  await closeAnvil.click();

  // Start with a fresh plan and use the anvil entry directly, as in the report.
  await newGame();
  await aimYi();
  const yiCell = page.locator('.board-cell[aria-label^="Master Yi,"]');
  const before = await saved(page);
  const yiItems = plan => plan.queue.filter(item=>item.champion===yi);
  const pending = plan => ordered(yiItems(plan).filter(item=>!item.done).map(item=>item.item));
  assert.deepEqual(pending(before),ordered([edgeOfNight,guinsoos,titans]));
  await yiCell.getByRole('button',{name:'Master Yi: Edge of Night, Planned',exact:true}).waitFor();

  await yiCell.getByRole('button',{name:'Open Master Yi S/A item builds',exact:true}).click();
  await page.locator('#reference-data-summary').getByText(/^[1-9]\d* builds · live$/).waitFor({timeout:25000});
  const build = page.locator('.reference-build').filter({has:page.locator(`[data-reference-filter="${flickerblade}"]`)});
  assert.equal(await build.count(),1);
  assert.deepEqual(ordered(await build.locator('[data-reference-filter]').evaluateAll(items=>items.map(item=>item.dataset.referenceFilter))),
    ordered([flickerblade,edgeOfNight,guinsoos]));
  const stats = {tier:await build.locator('.build-tier').textContent(),games:await build.locator('.build-games').textContent(),avg:await build.locator('.build-average').textContent()};
  await page.getByRole('button',{name:'Close builds',exact:true}).click();

  await openFromTop(anvilButton,anvil);
  await anvil.getByRole('button',{name:'Artifacts',exact:true}).click();
  await anvil.getByRole('button',{name:'My offers',exact:true}).click();
  for (const name of ['Flickerblades','Rapid Firecannon']) {
    await anvil.getByRole('searchbox').fill(name);
    await anvil.locator('#anvil-search-matches').getByText(name,{exact:true}).click();
  }
  const offer = anvil.locator('.anvil-row').filter({hasText:'Flickerblades'});
  assert.match(await offer.innerText(),/MetaTFT [SA] combination/);
  assert.ok(await offer.getByText(yi,{exact:true}).isVisible());
  assert.deepEqual((await saved(page)).queue,before.queue);
  await offer.locator('[data-take-anvil]').click();
  await anvil.waitFor({state:'hidden'});

  assert.deepEqual(ordered(await yiCell.locator('.board-item').evaluateAll(items=>items.map(item=>item.getAttribute('aria-label')))),ordered([
    'Master Yi: Flickerblades, Completed',
    'Master Yi: Edge of Night, Planned',
    "Master Yi: Guinsoo's Rageblade, Planned"
  ]));
  const queue = page.locator('#queue');
  assert.equal(await queue.locator('.qcard[aria-label="Edge of Night · Master Yi"]').count(),1);
  assert.equal(await queue.locator('.qcard[aria-label="Guinsoo\'s Rageblade · Master Yi"]').count(),1);
  assert.equal(await queue.locator('.qcard[aria-label="Titan\'s Resolve · Master Yi"]').count(),0);
  assert.equal(await page.locator('#completed [aria-label="Flickerblades for Master Yi"]').count(),1);
  const after = await saved(page);
  assert.deepEqual(pending(after),ordered([edgeOfNight,guinsoos]));
  assert.deepEqual(yiItems(after).filter(item=>item.done).map(item=>[item.item,item.received]),[[flickerblade,true]]);
  assert.deepEqual(after.queue.filter(item=>item.champion!==yi),before.queue.filter(item=>item.champion!==yi));
  assert.deepEqual(after.owned,before.owned);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);

  await page.locator('#undo').click();
  assert.deepEqual((await saved(page)).queue,before.queue);
  return stats;
}
