import assert from 'node:assert/strict';
import {waitForLive18_7} from './p112-browser.mjs';

const removedCopy = /Explore builds|Find an Academy plan|Current champions|No champions recorded|First augment|Optional · select your 2-1 augment|★ marks builds that suit your augment|Completed items|No completed items recorded|Record items or augments to personalize|Ranked using Academy tiers/i;

async function assertNoOpenerGuide(page) {
  assert.equal(await page.locator('.opener-banner, a[href*="bunnymuffins.lol/openers"]').count(),0);
  assert.doesNotMatch(await page.locator('body').innerText(),/Opener guide/i);
}

export async function checkCompactEntries(page,width) {
  await page.getByRole('button',{name:'New game',exact:true}).click();
  await waitForLive18_7(page);
  const panel = page.getByRole('region',{name:'Explore builds',exact:true});
  await panel.waitFor();
  const listHeading = panel.locator('.finder-list-heading');
  const champions = page.locator('#explore-current-units');
  const owned = panel.locator('#explore-owned-items');
  const unitSearch = panel.getByRole('searchbox',{name:'Add a champion',exact:true});
  const itemSearch = panel.getByRole('searchbox',{name:'Add an owned completed item',exact:true});
  const augment = panel.getByRole('button',{name:'First augment',exact:true});
  const select = panel.locator('#first-augment');
  const carouselFollows = selector => page.locator(`${selector} + .shopping`).count();

  await assertNoOpenerGuide(page);
  assert.doesNotMatch(await page.locator('body').innerText(),removedCopy);
  assert.equal(await listHeading.locator('strong').innerText(),'TFT Academy tier list');
  assert.equal(await listHeading.locator('span').count(),0);
  assert.equal(await panel.locator('#finder-tier-notice').count(),1);
  assert.equal(await panel.locator('#augment-note').count(),0);
  assert.equal(await champions.innerHTML(),'');
  assert.equal(await owned.innerHTML(),'');
  assert.equal(await unitSearch.getAttribute('placeholder'),'Enter current champions');
  assert.equal(await itemSearch.getAttribute('placeholder'),'Enter owned items');
  assert.equal(await select.locator('option').first().textContent(),'Not chosen yet');
  assert.equal(await augment.getByText('Not chosen yet',{exact:true}).isVisible(),true);
  assert.equal(await page.locator('#explore-mode').isVisible(),false);
  assert.equal(await carouselFollows('.workspace'),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);

  await unitSearch.fill('Cait');
  const unitResults = panel.locator('#explore-unit-results');
  await unitResults.getByRole('button',{name:'Add Caitlyn',exact:true}).click();
  assert.equal(await unitResults.isVisible(),false);
  const twoStars = champions.getByRole('button',{name:'Caitlyn 2 stars',exact:true});
  await twoStars.click();
  assert.equal(await twoStars.getAttribute('aria-pressed'),'true');
  await panel.getByRole('button',{name:'Browse',exact:true}).click();
  const unitPicker = page.getByRole('dialog',{name:'Your champions',exact:true});
  await unitPicker.getByRole('searchbox').fill('Cait');
  assert.equal(await unitPicker.getByRole('button',{name:'Remove Caitlyn',exact:true}).getAttribute('aria-pressed'),'true');
  await unitPicker.getByRole('button',{name:'Close champion picker',exact:true}).click();
  await champions.getByRole('button',{name:'Remove Caitlyn',exact:true}).click();
  assert.equal(await champions.innerHTML(),'');

  await itemSearch.fill('rageblade');
  const itemResults = panel.locator('#owned-item-results');
  await itemResults.locator('[data-owned-quick="GuinsoosRageblade"]').click();
  assert.equal(await itemResults.isVisible(),false);
  await panel.getByRole('button',{name:'Browse all',exact:true}).click();
  const itemPicker = page.getByRole('dialog',{name:'Items you own',exact:true});
  await itemPicker.getByRole('searchbox').fill('rageblade');
  assert.match(await itemPicker.locator('[data-owned-add="GuinsoosRageblade"]').getAttribute('aria-label'),/1 already recorded/);
  await itemPicker.getByRole('button',{name:'Close owned item picker',exact:true}).click();
  await owned.locator('[data-owned-remove]').click();
  assert.equal(await owned.innerHTML(),'');

  const rows = panel.locator('.comp-suggestion');
  await rows.first().waitFor();
  const more = panel.locator('#finder-more');
  if (await more.isVisible()) await more.click();
  const rankedComps = () => rows.locator('[data-choose-comp]').evaluateAll(buttons=>buttons.map(button=>button.dataset.chooseComp));
  const before = await rankedComps();
  await augment.click();
  await panel.getByRole('searchbox',{name:'Search first augment',exact:true}).fill('Woven Magic');
  await panel.locator('[data-option-value="DA_WovenMagic"]').click();
  assert.equal(await select.inputValue(),'DA_WovenMagic');
  assert.notDeepEqual(await rankedComps(),before);
  assert.equal(await listHeading.locator('strong').innerText(),'Closest routes from what you have');
  assert.doesNotMatch(await panel.innerText(),removedCopy);
  const fast9 = rows.filter({has:page.getByRole('heading',{name:'AP Fast 9',exact:true})});
  await fast9.getByLabel(/^Woven Magic · /).waitFor();
  await fast9.getByRole('button',{name:'Choose AP Fast 9',exact:true}).click();

  await assertNoOpenerGuide(page);
  const banner = page.locator('#augment-priority');
  assert.equal(await banner.locator('small').innerText(),'3-2: Item › Combat › Econ');
  assert.equal(await page.locator('.climb-plan > .shopping:first-child').count(),1);
  const chooser = page.getByRole('dialog',{name:'Choose your augment',exact:true});
  for (const activate of [()=>banner.click(),()=>banner.press('Enter'),()=>banner.press('Space')]) {
    await activate();
    await chooser.waitFor();
    assert.equal(await chooser.locator('[data-augment-round="1"]').getAttribute('aria-pressed'),'true');
    await chooser.getByRole('button',{name:'Close augment chooser',exact:true}).click();
  }
  await page.getByText('Edit current champions',{exact:true}).click();
  await page.getByRole('searchbox',{name:'Add a champion',exact:true}).fill('Cait');
  await page.locator('#explore-unit-results').getByRole('button',{name:'Add Caitlyn',exact:true}).click();
  assert.equal(await champions.getByRole('button',{name:'Caitlyn 1 star',exact:true}).getAttribute('aria-pressed'),'true');

  const exploreMode = page.getByRole('button',{name:'Explore builds',exact:true});
  await exploreMode.click();
  await panel.waitFor();
  await page.getByRole('button',{name:'Back to plan',exact:true}).click();
  await panel.waitFor({state:'hidden'});
}
