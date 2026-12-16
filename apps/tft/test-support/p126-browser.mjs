import assert from 'node:assert/strict';

const trackerKey = 'carousel-tracker-v1';
const cacheKeys = ['carousel-academy-v7','carousel-metatft-v2','carousel-offline-preferences-v1'];

export async function checkMenuCleanup(page) {
  assert.equal(await page.locator('#utility-menu, #help, #settings-dialog, #import-dialog, #reset-carousel-data, [data-action="make"]').count(),0);
  const removed = /^(?:More options|Export backup|Import backup|Import a game|Mark made|Reset all saved data|Run checks|How it works|Data & keys|Settings|Enable bench keyboard shortcuts)$/i;
  assert.equal(await page.getByRole('button',{name:removed}).count(),0);
  assert.equal(await page.getByRole('checkbox',{name:removed}).count(),0);
  for (const name of ['New game','Paste a comp','↶ Undo','Record received item','Refresh live data']) {
    assert.ok(await page.getByRole('button',{name,exact:true}).isVisible(),name);
  }
}

export async function pasteTeamCode(page, code) {
  await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:new URL(page.url()).origin});
  await page.bringToFront();
  await page.evaluate(text=>navigator.clipboard.writeText(text),code);
  await page.keyboard.press('Control+v');
}

export async function checkNewGame(page, patch, champion) {
  const persisted = () => page.evaluate(key=>JSON.parse(localStorage.getItem(key)),trackerKey);
  const live = async () => {
    const status = page.locator('#academy-status');
    await status.getByText(/^Live · /).waitFor({timeout:25000});
    assert.ok((await status.innerText()).includes(`Patch ${patch}`));
  };
  const augment = await page.locator('#first-augment option').nth(1).getAttribute('value');
  assert.ok(augment);
  // Load a match with saved augment offers, then populate its board and inventory.
  await page.evaluate(({key,augment})=>{
    const plan = JSON.parse(localStorage.getItem(key));
    Object.assign(plan,{
      firstAugment:augment,
      chosenAugments:[augment,'',''],
      augmentOffers:{round:1,ids:[augment,'',''],seen:[augment],awaiting:[false,true,false]},
      pivotIntents:{ahri:['InfinityEdge']}
    });
    localStorage.setItem(key,JSON.stringify(plan));
  },{key:trackerKey,augment});
  await page.reload();
  await live();
  await page.locator('.plan-champions > summary').click();
  await page.locator('#explore-unit-search').fill(champion.name);
  await page.locator(`[data-add-unit="${champion.apiName}"]`).click();

  await page.getByRole('button',{name:'Record received item',exact:true}).click();
  await page.locator('#receive-search').fill('Infinity Edge');
  await page.locator('[data-receive-item="InfinityEdge"]').click();
  await page.getByRole('button',{name:'Got one B.F. Sword from carousel',exact:true}).click();
  await page.locator('#shopping [data-action="pin"][data-id="BFSword"]').click();
  await checkMenuCleanup(page);

  const before = await persisted();
  assert.ok(before.activeComp?.guide);
  assert.ok(before.queue.some(item=>!item.done));
  assert.ok(before.queue.some(item=>item.done && item.item==='InfinityEdge'));
  assert.ok(before.currentUnits.some(unit=>unit.apiName===champion.apiName));
  assert.equal(before.chosenAugments[0],augment);
  assert.equal(before.augmentOffers.ids[0],augment);
  assert.deepEqual(before.pins,['BFSword']);
  assert.equal(before.owned.BFSword,1);
  assert.ok(await page.locator('#undo').isEnabled());

  const keys = [trackerKey,...cacheKeys];
  await page.evaluate(([,academy,meta,preferences])=>{
    localStorage.setItem(academy,'{}');
    if(!localStorage.getItem(meta)) localStorage.setItem(meta,'[]');
    localStorage.setItem(preferences,JSON.stringify({shortcuts:false}));
  },keys);
  await page.addInitScript(keys=>{
    window.carouselStartupStorage = keys.map(key=>localStorage.getItem(key));
  },keys);

  const newGame = page.getByRole('button',{name:'New game',exact:true});
  await page.evaluate(()=>scrollTo(0,0));
  assert.ok(await newGame.evaluate(button=>{
    const {left,right,top,bottom,height} = button.getBoundingClientRect();
    const hit = document.elementFromPoint((left+right)/2,(top+bottom)/2);
    return height>=44&&left>=0&&right<=innerWidth&&top>=0&&bottom<=innerHeight&&button.contains(hit);
  }));
  await Promise.all([
    page.waitForRequest(request=>new URL(request.url()).hostname==='tftacademy.com'),
    page.waitForRequest(request=>new URL(request.url()).hostname==='api-hc.metatft.com'),
    page.viewportSize().width===390?newGame.tap():newGame.click()
  ]);
  await page.getByRole('heading',{name:'Carousel',exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.carouselStartupStorage),keys.map(()=>null));
  await live();

  assert.equal(await persisted(),null);
  assert.equal(await page.locator('#goal-title').textContent(),'No comp selected');
  assert.ok(await page.locator('#comp-suggestions .finder-fit').first().isVisible());
  assert.equal(await page.getByRole('region',{name:'Academy build',exact:true}).count(),0);
  assert.equal(await page.locator('#completed .completeitem, .current-unit, #chosen-augments [data-edit-augment], #shopping [aria-pressed="true"]').count(),0);
  assert.ok((await page.locator('#bench output').allTextContents()).every(count=>count==='0'));
  assert.equal(await page.locator('#component-toggle').getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('#comp-feedback').textContent(),'');
  assert.equal(await page.locator('#reference-intents').isVisible(),false);
  assert.ok(await page.locator('#undo').isDisabled());
  await page.keyboard.press('Control+z');
  assert.equal(await persisted(),null);
}
