import assert from 'node:assert/strict';

export async function checkTierGroups(list, expected) {
  const rows = await list.evaluate(element=>[...element.children].map(row=>{
    if (row.matches('.build-threshold')) return row.innerText;
    const tier = row.querySelector('.build-tier');
    return {tier:tier?.innerText,title:tier?.title,visible:!!tier?.getBoundingClientRect().width};
  }));
  assert.deepEqual(rows.filter(row=>typeof row==='object').map(row=>row.tier),expected);
  let threshold;
  for (const row of rows) {
    if (typeof row==='string') {
      threshold = row;
      continue;
    }
    const recommended = /^[SA]$/.test(row.tier);
    assert.equal(threshold,recommended?'Recommended · S/A':'Below threshold · B–D');
    assert.equal(row.title,`${row.tier} tier · ${recommended?'Recommended':'Below threshold'}`);
    assert.ok(row.visible);
  }
  assert.deepEqual([...expected].sort((a,b)=>'SABCD'.indexOf(a)-'SABCD'.indexOf(b)),expected);
}

export async function checkItemIcons(items) {
  assert.ok(await items.count()>0);
  for (const item of await items.all()) {
    assert.ok(await item.getAttribute('title'));
    assert.equal(await item.locator('img.icon').count(),1);
    assert.match(await item.innerText(),/^(?:\d+|✓)?$/);
  }
}

export async function checkOwnedItemsBoard(page, width) {
  const board = page.getByRole('region',{name:'Owned items',exact:true});
  const cards = page.locator('#queue .qcard');
  const read = () => page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')));
  assert.ok(await board.isVisible());
  assert.ok(await board.getByText('No items recorded.',{exact:true}).isVisible());
  assert.equal(await cards.locator('[data-action="mark-built"]').count(),await cards.count());
  const row = cards.filter({has:page.locator('.recipe [data-action="gain"]')}).first();
  const uid = await row.getAttribute('data-queue-uid');
  const target = page.locator(`[data-queue-uid="${uid}"]`);
  const name = await target.locator('h3').innerText();
  const mark = target.getByRole('button',{name:`Mark as built: ${name}`,exact:true});
  const drawer = page.locator('.completed-drawer');
  const completed = drawer.locator('.completeitem').filter({has:page.locator(`[data-action="restore"][data-id="${uid}"]`)});
  const restore = completed.getByRole('button',{name:new RegExp('^Restore ')});
  const before = await read();
  if (width===390) await mark.tap();
  else await mark.click();
  assert.equal(await target.count(),0);
  assert.ok(await restore.isVisible());
  assert.equal(await drawer.getAttribute('open'),'');
  await checkItemIcons(completed.locator('.completed-holder'));
  assert.equal(await completed.innerText(),'Restore');
  const marked = await read();
  const item = marked.queue.find(item=>item.uid===uid);
  assert.equal(item.done,true);
  const group = item.champion?'Equipped items':'Unassigned completed items';
  const count = board.getByRole('group',{name:group,exact:true}).locator(`[data-owned-item="${item.item}"]`);
  await checkItemIcons(count);
  assert.equal(await count.innerText(),'1');
  assert.deepEqual(marked.owned,before.owned);
  await restore.click();
  assert.ok(await mark.isVisible());
  assert.deepEqual((await read()).owned,before.owned);
  assert.ok(await board.getByText('No items recorded.',{exact:true}).isVisible());

  await target.locator('.recipe [data-action="gain"]').first().click();
  const withComponent = (await read()).owned;
  const loose = board.getByRole('group',{name:'Loose components',exact:true}).locator('[data-owned-item]');
  await checkItemIcons(loose);
  assert.equal(await loose.innerText(),'1');
  await mark.click();
  assert.deepEqual((await read()).owned,withComponent);
  const explore = page.getByRole('button',{name:'Explore builds',exact:true});
  await explore.click();
  assert.ok(await board.isVisible() && await loose.isVisible() && await count.isVisible() && await restore.isVisible());
  await page.getByRole('button',{name:'Back to plan',exact:true}).click();
  for (let i=0;i<2;i++) await page.locator('#undo').click();
  assert.ok(await board.getByText('No items recorded.',{exact:true}).isVisible());
}
