import assert from 'node:assert/strict';

export function anchorInventoryState(active, completed, holder, hero, patch) {
  return {
    activeComp:{id:active.id, title:active.title, guide:active, patch},
    owned:{}, pins:[],
    augmentOffers:{round:0, ids:[hero.apiName,'','']},
    queue:[
      {item:'GargoyleStoneplate', champion:holder},
      ...completed.map(([item, champion])=>({item, champion, done:true, received:true}))
    ]
  };
}

export async function checkAnchorLockAndInventory(page, active, rival, hero, holder, rivalUnits) {
  await page.locator('#academy-status').getByText(/^Live · Patch /).waitFor({timeout:25000});
  await page.getByRole('button',{name:'Explore builds',exact:true}).click();
  for (const unit of rivalUnits) {
    await page.locator('#explore-unit-search').fill(unit);
    await page.getByRole('button',{name:'Add '+unit,exact:true}).click();
    await page.getByRole('button',{name:unit+' 3 stars',exact:true}).click();
  }
  await page.getByRole('button',{name:'Back to plan',exact:true}).click();
  const pivot = page.locator('.pivot-section');
  const rivalButton = pivot.getByRole('button',{name:'Pivot to '+rival.title,exact:true});
  const lock = pivot.getByRole('heading',{name:'Locked in by '+hero.name,exact:true});
  await rivalButton.waitFor();
  const checkLock = async () => {
    await lock.waitFor();
    assert.equal(await pivot.textContent(),'Locked in by '+hero.name);
    assert.equal(await rivalButton.count(),0);
    assert.equal(await page.locator('#app-title .comp-name').innerText(),active.title);
    assert.equal(await page.locator('#goal-title').innerText(),'Goal: '+await page.locator('#app-title').innerText());
  };

  await page.getByRole('button',{name:'Augment choices',exact:true}).click();
  const offers = page.locator('#augment-dialog');
  await offers.getByText(hero.name,{exact:true}).first().waitFor();
  await offers.locator('[data-augment-take="0"]').click();
  await checkLock();
  await page.getByRole('button',{name:'Explore builds',exact:true}).click();
  const rivalCard = page.locator('.comp-suggestion').filter({
    has:page.getByRole('heading',{name:rival.title,exact:true})
  });
  const rivalFit = await rivalCard.getAttribute('data-fit-score');
  const activeFit = await page.locator('#comp-fit').getAttribute('data-fit-score');
  assert.ok(rivalFit && activeFit && Number(rivalFit)>Number(activeFit),
    `Expected ${rival.title} (${rivalFit}) to outscore ${active.title} (${activeFit})`);

  await page.locator('#undo').click();
  await rivalButton.waitFor();
  await page.getByRole('button',{name:'First augment',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search first augment',exact:true}).fill(hero.name);
  await page.locator(`#first-augment-choices [data-option-value="${hero.apiName}"]`).click();
  await checkLock();
  await page.getByRole('button',{name:'Back to plan',exact:true}).click();

  const strip = page.getByRole('region',{name:'Owned items',exact:true});
  const loose = strip.getByRole('group',{name:'Loose components',exact:true});
  const equipped = strip.getByRole('group',{name:'Equipped items',exact:true});
  const count = (column,id) => column.locator(`[data-owned-item="${id}"]`);
  await page.keyboard.press('Digit5');
  await page.keyboard.press('Digit6');
  assert.equal(await count(loose,'ChainVest').textContent(),'1');
  assert.equal(await count(loose,'NegatronCloak').textContent(),'1');
  await page.getByRole('button',{name:'Craft Gargoyle Stoneplate for '+holder,exact:true}).click();
  assert.equal(await count(loose,'ChainVest').count(),0);
  assert.equal(await count(loose,'NegatronCloak').count(),0);
  assert.equal(await count(equipped,'GargoyleStoneplate').textContent(),'1');

  await page.keyboard.press('Digit3');
  assert.equal(await count(loose,'NeedlesslyLargeRod').textContent(),'1');
  await page.keyboard.press('Shift+Digit3');
  await page.keyboard.press('Digit7');
  assert.equal(await count(loose,'NeedlesslyLargeRod').count(),0);
  assert.equal(await count(loose,'GiantsBelt').textContent(),'1');
  assert.doesNotMatch(await page.locator('body').innerText(),/location unknown/i);
  assert.ok(await strip.evaluate(el=>{
    const [left,right] = Array.from(el.children,column=>column.getBoundingClientRect());
    const tiles = Array.from(el.querySelectorAll('[data-owned-item]'));
    return getComputedStyle(el).gridTemplateColumns.split(' ').length===2 &&
      left.top===right.top && left.right<right.left && right.right<=innerWidth &&
      tiles.length>1 && tiles.every(tile=>tile.querySelector('img')?.naturalWidth>0 && /^\d+$/.test(tile.textContent)) &&
      /^\d+$/.test(el.innerText.replace(/\s/g,''));
  }));

  await page.getByText('Manage completed items',{exact:true}).click();
  await page.getByRole('button',{name:`Restore Gargoyle Stoneplate for ${holder} to queue and return its tracked ingredients`,exact:true}).click();
  assert.equal(await count(equipped,'GargoyleStoneplate').count(),0);
  assert.equal(await count(loose,'ChainVest').textContent(),'1');
  assert.equal(await count(loose,'NegatronCloak').textContent(),'1');
}
