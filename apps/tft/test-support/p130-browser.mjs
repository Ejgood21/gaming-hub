import assert from 'node:assert/strict';

export async function checkBoardTransformVeto(page) {
  const board = page.locator('.plan-champions');
  await board.locator('summary').click();
  for (const name of ['Renekton','Ashe']) {
    await board.getByRole('searchbox').fill(name);
    await board.getByRole('button',{name:`Add ${name}`,exact:true}).click();
    await board.getByRole('button',{name:`${name} 3 stars`,exact:true}).click();
  }

  await page.getByRole('button',{name:'Augment choices',exact:true}).click();
  const chooser = page.getByRole('dialog',{name:'Choose your augment',exact:true});
  assert.equal(await chooser.locator('#augment-goal').innerText(),'Goal: Lifeguard on Duty Renekton');
  await chooser.locator('[data-augment-round="1"]').click();
  const enter = async name => {
    await chooser.getByRole('searchbox').fill(name);
    await chooser.locator('#augment-search-results').getByText(name,{exact:true}).click();
    return chooser.locator('.augment-offer').filter({has:page.getByRole('button',{
      name:new RegExp(`^Change offer [1-3]: ${RegExp.escape(name)}$`)
    })});
  };
  const verdict = chooser.locator('#augment-verdict');
  const assertVeto = async (card,name) => {
    assert.equal(await card.getAttribute('data-verdict'),'avoid');
    assert.equal(await card.locator('.augment-verdict-line').innerText(),`Do not take ${name}`);
    assert.equal(await card.locator('.augment-phrase').innerText(),
      'Replaces your whole board — your 3-star Renekton would be gone.');
    assert.doesNotMatch(await verdict.innerText(),new RegExp(RegExp.escape(name)));
  };

  const recombobulator = await enter('Recombobulator');
  await assertVeto(recombobulator,'Recombobulator');
  await enter('Fighter Apprentice');
  await enter('Small Grab Bag');
  await assertVeto(recombobulator,'Recombobulator');
  const recommendation = await verdict.innerText();
  assert.match(recommendation,/^Take (?:Fighter Apprentice|Small Grab Bag)$/);
  const pick = chooser.locator('.augment-offer[data-verdict="take"]');
  assert.equal(await pick.count(),1);
  await pick.getByText('Why and effect',{exact:true}).click();
  assert.match(await pick.locator('.augment-description li').first().innerText(),
    /^(?:Offers a component your current targets need|Random components can fill your remaining recipes)/);

  await recombobulator.getByRole('button',{name:'Change offer 1: Recombobulator',exact:true}).click();
  const pandora = await enter("Pandora's Box");
  await assertVeto(pandora,"Pandora's Box");
  assert.match(await verdict.innerText(),/^Take (?:Fighter Apprentice|Small Grab Bag)$/);
  assert.ok(await chooser.evaluate(dialog=>dialog.scrollWidth<=dialog.clientWidth+1));
  await chooser.getByRole('button',{name:'Close augment chooser',exact:true}).click();
  return recommendation;
}
