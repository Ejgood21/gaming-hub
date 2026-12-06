import assert from 'node:assert/strict';

export async function receiveItem(page, name, id) {
  await page.getByRole('button',{name:'Record received item',exact:true}).click();
  await page.locator('#receive-search').fill(name);
  await page.locator(`[data-receive-item="${id}"]`).click();
}

export async function checkAdviceGoal(page, title) {
  assert.match(await page.locator('#goal-title').innerText(),new RegExp('^Goal: '+RegExp.escape(title)));
  for (const id of ['queue-title','shopping-title']) {
    assert.ok((await page.locator('#'+id).innerText()).endsWith(' · '+title));
  }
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
  const shop=page.getByRole('dialog',{name:'Shop flags · '+title,exact:true});
  await shop.locator('.goal-shop-flag').first().waitFor();
  assert.ok((await shop.locator('.goal-shop-flag').evaluateAll(
    flags=>flags.map(flag=>flag.title))).every(name=>name===title));
  await shop.getByRole('button',{name:'Close champion picker',exact:true}).click();
}

export async function checkHolderCard(page, id, name, {pivot=false}={}) {
  const card=page.locator(`[data-holder-item="${id}"]`);
  await card.getByRole('heading',{name}).waitFor({timeout:60000});
  assert.equal(await card.locator('.holder-advice-build img').count(),3);
  assert.match(await card.locator('.holder-advice-stats').innerText(),/^MetaTFT [SA] · \d+\.\d{2} avg place · [\d,]+ games$/);
  assert.equal(await card.getByRole('button',{name:/^Switch goal to /}).count(),Number(pivot));
  return card;
}

export async function checkPlainAdvice(page, text) {
  const line=page.locator('#holder-advice').getByText(text,{exact:true});
  await line.waitFor({timeout:60000});
  assert.equal(await line.locator('*').count(),0);
}

export async function checkLiveHolderAdvice(page, width) {
  const initial='AD Juggs (Vayne)';
  const goal=page.locator('#goal-title');
  await page.getByRole('button',{name:'Choose '+initial,exact:true}).click();
  await checkAdviceGoal(page,initial);

  await receiveItem(page,'Deathblade','Deathblade');
  await checkHolderCard(page,'Deathblade',new RegExp('holds Deathblade in '+RegExp.escape(initial)));

  await receiveItem(page,'Quicksilver','Quicksilver');
  const cross=await checkHolderCard(page,'Quicksilver',/holds Quicksilver in /);
  assert.equal(await cross.locator('.holder-advice-reason').innerText(),`No S/A holder in ${initial}.`);

  const noItem='Academy_DA_Artifact_Manazane';
  await receiveItem(page,'Manazane',noItem);
  await checkPlainAdvice(page,'No S/A build uses Manazane.');

  await receiveItem(page,'Heartsteel Emblem','Academy_DA_Heartsteel19_Emblem');
  await checkPlainAdvice(page,'No S/A build uses Heartsteel Emblem yet this patch.');

  const emblem='Academy_DA_Arcanist19_Emblem';
  await receiveItem(page,'Arcanist Emblem',emblem);
  const verdict=await checkHolderCard(page,emblem,/^Pivot to .+ with .+$/,{pivot:true});
  assert.equal(await goal.innerText(),'Goal: '+initial);
  const pivot=verdict.getByRole('button',{name:/^Switch goal to /});
  const destination=(await pivot.innerText()).replace(/^Switch goal to /,'');
  assert.notEqual(destination,initial);
  if(width===390)await pivot.tap();
  else await pivot.click();
  await checkAdviceGoal(page,destination);
  await checkHolderCard(page,emblem,new RegExp('holds Arcanist Emblem in '+RegExp.escape(destination)));
  const pending=await page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')).queue.filter(q=>!q.done));
  assert.ok(pending.length&&pending.every(q=>q.sourceComp===destination));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  console.log(`${width} × 844 · live emblem, exact no-use, in-comp and cross-comp holders, and one-tap goal pivot to ${destination} passed`);
}
