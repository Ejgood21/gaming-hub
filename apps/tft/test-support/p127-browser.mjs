import assert from 'node:assert/strict';

const borders = new Map([
  ['1-Cost Reroll','rgb(172, 172, 172)'],
  ['2-Cost Reroll','rgb(34, 197, 94)'],
  ['3-Cost Reroll','rgb(0, 144, 255)'],
  ['4-Cost Fast 8','rgb(168, 85, 247)'],
  ['Fast 9','rgb(234, 179, 8)']
]);
const stickers = new Map([
  [-1,['Variations','#afff00']], [1,['New','#ffce00']], [2,['Rising','#afff00']],
  [3,['Falling','#ff002b']], [4,['Experimental','#31c8ff']], [5,['Risky','#ff002b']],
  [6,['Meta','#ffce00']], [7,['Danger','#ff002b']], [8,['S Tier','#ff002b']],
  [9,['A Tier','#ff6700']], [10,['B Tier','#ffce00']], [11,['C Tier','#afff00']]
]);
const assets = 'https://assets.tftacademy.com/';

function readCompIcons(containers) {
  return containers.map(container=>{
    const icon = container.querySelector('.comp-icon');
    if (!icon) return null;
    const sticker = icon.querySelector('.comp-sticker');
    const artwork = icon.querySelector('.comp-portrait');
    return {
      border: container.classList.contains('academy-comp-icon')
        ? getComputedStyle(icon,'::before').backgroundColor : getComputedStyle(artwork).borderTopColor,
      hex: container.classList.contains('academy-comp-icon'),
      borderWidth: getComputedStyle(artwork).borderTopWidth,
      sticker: sticker && [sticker.title,sticker.querySelector('svg > path').getAttribute('fill')],
      glyph: sticker?.querySelector('svg > path + path')?.getAttribute('d'),
      secondary: [...icon.querySelectorAll('.comp-secondary img')].map(img=>img.getAttribute('src')),
      text: icon.textContent
    };
  });
}

function verifyIcon(icon,guide,bundled) {
  assert.ok(guide);
  assert.ok(icon,`${guide.title} needs a comp icon`);
  assert.equal(icon.border,borders.get(guide.style)||'rgb(192, 192, 192)',guide.title);
  assert.equal(icon.borderWidth,icon.hex?'0px':'2px',guide.title);
  assert.deepEqual(icon.sticker,stickers.get(guide.sticker)||null,guide.title);
  if (icon.sticker) assert.ok(icon.glyph,guide.title);
  if (guide.sticker===2 || guide.sticker===3) {
    const [,offset] = /^m12 \d+ 4\s?(-?\d+)/.exec(icon.glyph);
    assert.equal(Number(offset)>0,guide.sticker===2,guide.title);
  }
  const augment = guide.mainAugment?.apiName, item = guide.mainItem?.apiName;
  const expected = [];
  if (augment) expected.push(bundled.augments.find(a=>a.apiName===augment)?.icon || assets+`augments/${encodeURIComponent(augment)}.webp`);
  if (item) expected.push(bundled.items.find(i=>i.apiName===item)?.icon || assets+`items/${encodeURIComponent(item)}.webp`);
  assert.deepEqual(icon.secondary,expected,guide.title);
  assert.equal(icon.text,'',guide.title);
}

export async function checkListedCompIcons(page,guides,bundled) {
  const byHref = new Map(guides.map(g=>['https://tftacademy.com/tierlist/comps/'+encodeURIComponent(g.compSlug||''),g]));
  const byId = new Map(guides.map(g=>[g.id,g]));
  const reference = page.locator('#academy-source-guides a');
  const hrefs = await reference.evaluateAll(links=>links.map(a=>a.href));
  const referenceIcons = await reference.evaluateAll(readCompIcons);
  assert.equal(hrefs.length,guides.length);
  hrefs.forEach((href,i)=>verifyIcon(referenceIcons[i],byHref.get(href),bundled));

  const rows = page.locator('#comp-suggestions .comp-suggestion');
  await rows.first().waitFor();
  const more = page.getByRole('button',{name:/^All \d+ comps$/});
  if (await more.isVisible()) await more.click();
  const ids = await rows.locator('[data-choose-comp]').evaluateAll(buttons=>buttons.map(button=>button.dataset.chooseComp));
  const rankedIcons = await rows.evaluateAll(readCompIcons);
  assert.ok(ids.length);
  ids.forEach((id,i)=>verifyIcon(rankedIcons[i],byId.get(id),bundled));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),page.viewportSize().width);
}

export async function checkSelectedCompIcon(page,guide,bundled) {
  for (const selector of ['#app-title','.academy-comp-icon']) {
    const heading = page.locator(selector);
    await heading.waitFor();
    const [icon] = await heading.evaluateAll(readCompIcons);
    verifyIcon(icon,guide,bundled);
  }
}

export async function checkPivotCompIcon(page,guides,bundled) {
  const button = page.getByRole('button',{name:/^Pivot to /});
  await button.waitFor();
  const id = await button.getAttribute('data-choose-comp');
  const guide = guides.find(g=>g.id===id);
  const [icon] = await button.evaluateAll(readCompIcons);
  verifyIcon(icon,guide,bundled);
  await button.click();
  await checkSelectedCompIcon(page,guide,bundled);
  return guide;
}
