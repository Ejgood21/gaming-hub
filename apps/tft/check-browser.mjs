import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {checkAugmentReferencesAndCarousel, checkChampionStats, checkAugmentRerolls, checkCompFlipAndGrants, checkEmblemAiming, checkKarmaBoardAndOffers, checkRecordReceived} from './test-support/p112-browser.mjs';
import {checkChampionOptionalPlay} from './test-support/p116-browser.mjs';
import {checkComponentPriorities, componentPriorityGuide} from './test-support/p117-browser.mjs';
import {checkStyleAndText} from './test-support/p118-browser.mjs';
import {checkCompactEntries} from './test-support/p119-browser.mjs';
import {checkAugmentReasonsAndAnvils} from './test-support/p120-browser.mjs';
import {checkMenuCleanup, checkNewGame, pasteTeamCode} from './test-support/p126-browser.mjs';
import {checkListedCompIcons, checkSelectedCompIcon, checkPivotCompIcon} from './test-support/p127-browser.mjs';
import {checkLiveHolderAdvice,receiveItem} from './test-support/p129-browser.mjs';
import {checkBoardTransformVeto} from './test-support/p130-browser.mjs';
import {checkAnchorLockAndInventory, anchorInventoryState} from './test-support/p131-browser.mjs';
import {checkItemIcons,checkOwnedItemsBoard,checkTierGroups} from './test-support/p132-browser.mjs';
import {checkLuckyKayleHolder,checkNoItemHolder} from './test-support/p135-browser.mjs';

const require = createRequire(import.meta.url);
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const liveFixture = require('./test-support/live-fixture');
const {LIVE_CACHE_KEY} = require('./src/snapshots');
const academy = require('./data/academy-18.3b.json');
const core = require('./data/core-items.json');
const set19Openers = require('./test-support/p141-openers');
const anvilStrength = require('./test-support/p147-anvils');
const emblems = require('./test-support/p111-live-emblems.json');
const rankReplay = require('./test-support/p113-live-rank.json');
const {apFast9, mamawood, covenElise, solarEclipse, currentUnits, darkRitual} = require('./test-support/p16-comps');
const origin = 'https://carousel.test';
const liveOrigin = process.env.TFT_LIVE_PAGE_URL || origin;
let fixture = liveFixture({omitAcademyPatch:true,allowOtherUnits:true,guides:academy.guides.map(guide =>
  guide.title === 'Aphelios Elderwood' ? {...guide,tier:'X'} : guide
)});
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH,
  proxy:process.env.TFT_BROWSER_PROXY?{server:process.env.TFT_BROWSER_PROXY}:undefined
});
const errors = [];
const html = await readFile(new URL('carousel-companion.html',import.meta.url),'utf8');

async function newPage(width, ignoreHTTPSErrors = false) {
  const page = await browser.newPage({
    viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,ignoreHTTPSErrors
  });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error=>errors.push(error.message));
  page.on('console', message=>{if(message.type()==='error')errors.push(message.text()+' '+message.location().url);});
  await page.route(origin+'/**',route=>{
    const path = new URL(route.request().url()).pathname;
    return path==='/'?route.fulfill({contentType:'text/html',body:html}):route.fulfill({status:204});
  });
  if (process.env.TFT_BROWSER_STUB_REMOTE_IMAGES==='1') await stubRemoteImages(page);
  return page;
}

function stubRemoteImages(page) {
  return page.route(/^https:\/\/(?:assets\.tftacademy\.com|raw\.communitydragon\.org)\//,route=>route.fulfill({
    contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')
  }));
}

async function routeFixture(page, respond, {withYiFlickerblade=false}={}) {
  await page.route(/^https:\/\/(?:tftacademy\.com|api-hc\.metatft\.com)\//,async route=>{
    const url = new URL(route.request().url());
    if(url.pathname.endsWith('/unit_items')){
      await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{data:emblems.vanguardRows}});
      return;
    }
    const response = await respond(url);
    const json = response.type==='opaque'?null:await response.json();
    if (withYiFlickerblade&&url.searchParams.get('unit')==='DA_18_MasterYi_AD') {
      if (url.pathname.endsWith('/unit_detail_overall')) {
        json.levels = [{lvl_items:[2,3],places:[1200,1200,1200,1200,1200,1200,1200,1200]}];
      } else if (url.pathname.endsWith('/unit_detail_items')) {
        // Placement counts captured from the live Patch 18.7 three-item response.
        json.builds.push({
          buildNames:'DA_Artifact_NavoriFlickerblade|DA_EdgeOfNight|DA_GuinsoosRageblade',
          places:[213,286,223,188,158,141,118,74]
        });
      }
    }
    await route.fulfill({
      headers:{'Access-Control-Allow-Origin':'*'},
      ...(response.type==='opaque'?{status:204}:{json})
    });
  });
  await stubRemoteImages(page);
}

async function checkUnitPageLinks(page, champion, url, {inline=false}={}) {
  const heading = `${champion} TFT Builds, Items and Stats`;
  // Replay the website navigation independently of the live stats API.
  await page.context().route('https://www.metatft.com/units/**',route=>route.fulfill({
    contentType:'text/html',
    body:`<h1>${route.request().url()===url?heading:'Invalid Unit Selected'}</h1>`
  }));
  const checkNewTab = async link => {
    assert.equal(await link.getAttribute('href'),url);
    const [tab] = await Promise.all([page.waitForEvent('popup'),link.click()]);
    await tab.getByRole('heading',{name:heading,exact:true}).waitFor();
    assert.equal(tab.url(),url);
    await tab.close();
  };

  await page.locator('#reference-site').click();
  const frame = page.locator('#meta-frame');
  assert.equal(await frame.getAttribute('src'),url);
  await frame.contentFrame().getByRole('heading',{name:heading,exact:true}).waitFor();
  await checkNewTab(page.getByRole('link',{name:/Open in new tab/}));
  await page.getByRole('button',{name:'Close MetaTFT page',exact:true}).click();
  await page.getByRole('button',{name:'Close builds',exact:true}).click();

  if (inline) await checkNewTab(page.locator('.inline-pivot').getByRole('link',{name:/MetaTFT [SA] build/}));
}

async function selectReferenceChampion(page, champion) {
  if (await page.locator('#reference-champion').inputValue()===champion) return;
  await page.getByRole('button',{name:'Champion',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search champion',exact:true}).fill(champion);
  await page.locator(`#reference-champion-choices [data-option-value="${champion}"]`).click();
}

async function checkTaricEmptyReference(page) {
  const dialog = page.locator('#meta-reference');
  await dialog.getByText('No builds recorded for Taric on MetaTFT yet this patch.',{exact:true}).waitFor();
  assert.equal(await dialog.locator('#reference-data-summary').innerText(),'0 builds · live');
  assert.doesNotMatch(await dialog.innerText(),/unavailable|No matching builds/);
  assert.equal(await dialog.locator('.reference-build').count(),0);
}

async function replayInlinePivotLink() {
  const page = await newPage(390);
  const guide = academy.guides.find(g=>g.title==='Ahri Zyra');
  await page.addInitScript(({appOrigin,guide})=>{
    if (location.origin!==appOrigin) return;
    localStorage.setItem('carousel-tracker-v1',JSON.stringify({
      activeComp:{id:guide.id,title:guide.title,guide,patch:'18.3b'},
      queue:[{item:'Deathblade',champion:'Alune'}],owned:{NeedlesslyLargeRod:1,SparringGloves:1},pins:[]
    }));
  },{appOrigin:origin,guide});
  const stats = liveFixture({allowOtherUnits:true});
  await routeFixture(page,async url=>{
    const response = await stats(url);
    if (!url.pathname.endsWith('/unit_detail_items') || url.searchParams.get('unit')!=='DA_18_Alune') return response;
    const data = await response.json();
    data.builds[0].places = data.builds[0].places.map(count=>count*2);
    return {...response,json:async()=>data};
  });
  await page.goto(origin);
  await page.getByRole('button',{name:'Alune item builds',exact:true}).click();
  await page.locator('#reference-data-summary').getByText('1 builds · live',{exact:true}).waitFor();
  await checkUnitPageLinks(page,'Alune','https://www.metatft.com/units/18_Alune?set=TFTSet18',{inline:true});
  assert.deepEqual(errors,[]);
  console.log('Fixture replay passed for the MetaTFT iframe, new-tab link, and inline pivot link.');
  await page.close();
}

async function replayEmptyChampionBuilds() {
  const page = await newPage(390);
  await page.clock.install();
  const taric = 'DA_19_Taric', ahri = 'DA_19_Ahri';
  const unitIds = new Map([['DA_Taric18',taric],['DA_18_Ahri',ahri]]);
  const set19Champions = academy.champions.filter(unit=>unitIds.has(unit.apiName))
    .map(unit=>({...unit,apiName:unitIds.get(unit.apiName),set:19}));
  const ahriGuide = academy.guides.find(guide=>guide.title==='Ahri Morgana');
  const guide={...ahriGuide,set:19,mainChampion:{apiName:ahri},finalComp:ahriGuide.finalComp
    .filter(unit=>unitIds.has(unit.apiName)).map(unit=>({...unit,apiName:unitIds.get(unit.apiName)}))};
  await page.addInitScript(({appOrigin,guide})=>{
    if (location.origin!==appOrigin) return;
    localStorage.setItem('carousel-tracker-v1',JSON.stringify({
      activeComp:{id:guide.id,title:guide.title,guide,patch:'19.1b'},
      queue:[{item:'WarmogsArmor',champion:'Taric'}],owned:{},pins:[]
    }));
  },{appOrigin:origin,guide});
  const stats = liveFixture({academySet:19,academyPatch:'19.1b',metaPatch:'19.1b',allowOtherUnits:true,emptyUnits:[taric],
    assets:{...academy,champions:set19Champions},guides:[guide]
  });
  let taricRequests = 0;
  await routeFixture(page,url=>{
    if (url.pathname.endsWith('/unit_detail_items') && url.searchParams.get('unit')===taric) taricRequests++;
    return stats(url);
  });
  await page.goto(origin);
  const openTaric = page.getByRole('button',{name:'Taric item builds',exact:true});
  const closeBuilds = page.getByRole('button',{name:'Close builds',exact:true});
  await openTaric.click();
  await checkTaricEmptyReference(page);
  const saved = await page.evaluate(unit=>JSON.parse(localStorage.getItem('carousel-metatft-v2')).find(data=>data.unit===unit),taric);
  assert.deepEqual(saved.builds,[]);

  await page.clock.fastForward(60_000);
  await selectReferenceChampion(page,'Ahri');
  await page.locator('#reference-data-summary').getByText('1 builds · live',{exact:true}).waitFor();
  assert.equal(await page.locator('#reference-results .build-tier').innerText(),'S');
  await closeBuilds.click();
  await page.getByRole('button',{name:/^Pivot Warmog.* for Taric$/}).click();
  await page.locator('#pivot-data-note').getByText('Academy baseline · No MetaTFT builds recorded this patch',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Close pivot chooser',exact:true}).click();
  assert.equal(taricRequests,1);

  const refresh = page.getByRole('button',{name:'Refresh live data',exact:true});
  assert.equal(await refresh.isEnabled(),true);
  await Promise.all([
    page.waitForResponse(response=>{
      const url = new URL(response.url());
      return response.ok() && url.pathname.endsWith('/unit_detail_items') && url.searchParams.get('unit')===taric;
    }),
    refresh.click()
  ]);
  await openTaric.click();
  await checkTaricEmptyReference(page);
  await checkUnitPageLinks(page,'Taric','https://www.metatft.com/units/19_Taric?set=TFTSet19');
  assert.equal(await refresh.isEnabled(),true);
  assert.equal(taricRequests,2);
  assert.deepEqual(errors,[]);
  console.log('Fixture replay passed for empty Taric builds, live Ahri builds, the queue pivot notice, and manual refresh.');
  await page.close();
}

async function replaySet19Openers() {
  const page = await newPage(390);
  let guides = set19Openers.guides;
  await routeFixture(page,url=>liveFixture({
    academySet:set19Openers.set, academyPatch:set19Openers.patch, metaPatch:set19Openers.patch,
    assets:set19Openers, guides, allowOtherUnits:true
  })(url));
  await page.goto(origin);
  const guide = page.locator('#opener-guide');
  await guide.getByText('Opener guide Patch 19.1d',{exact:true}).click();
  const route = guide.getByText('Pentakill Emblem → 7 Pentakill',{exact:true});
  assert.equal(await route.count(),0);
  await page.getByRole('searchbox',{name:'Add an owned completed item'}).fill('Pentakill');
  await page.getByRole('button',{name:'Record owned Pentakill Emblem',exact:true}).click();
  await route.waitFor();

  guides = guides.filter(comp=>comp.compSlug!=='set-19-pentakayle');
  await page.getByRole('button',{name:'Refresh live data',exact:true}).click();
  await page.getByText('Live · Patch 19.1c',{exact:false}).waitFor();
  await route.waitFor({state:'detached'});
  await guide.getByText(/^Play for a win streak/).waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
}

async function replaySeraphineReminder() {
  const page = await newPage(390);
  const seraphine = {apiName:'DA_Seraphine19_Indie',items:[]};
  const stoneplate = ['DA_GargoyleStoneplate'];
  const hyperpop = set19Openers.guides.find(guide=>guide.title==='Hyperpop Reroll');
  const jhin = set19Openers.guides.find(guide=>guide.title==='Jazz Jhin');
  const guides = [
    {...hyperpop,finalComp:[{...hyperpop.finalComp[0],items:stoneplate},seraphine]},
    {...jhin,finalComp:[{...jhin.finalComp[0],items:stoneplate}],earlyComp:[seraphine],levelUpUnits:[seraphine]}
  ];
  const assets = {...set19Openers,champions:[...set19Openers.champions,
    {apiName:seraphine.apiName,name:'Seraphine',hexIndex:'427',cost:2,traits:['indie']}]};
  await routeFixture(page,liveFixture({academySet:19,academyPatch:'19.1c',metaPatch:'19.1c',assets,guides,allowOtherUnits:true}));
  await page.goto(origin);

  const reminder = page.locator('#seraphine-reminder');
  const confirm = reminder.getByRole('button',{name:'Got it — rolling 4×',exact:true});
  const choose = async title => {
    const button = page.locator('#comp-suggestions').getByRole('button',{name:'Choose '+title,exact:true});
    if (!await button.isVisible()) await page.getByRole('button',{name:'Explore builds',exact:true}).click();
    await button.click();
    assert.equal(await page.locator('#app-title .comp-name').innerText(),title);
  };
  const confirmReminder = async () => {
    await confirm.click();
    await reminder.waitFor({state:'hidden'});
  };
  const newGame = page.getByRole('button',{name:'New game',exact:true});
  const live = page.locator('#academy-status').getByText(/^Live · Patch 19\.1c/);
  await live.waitFor();
  await choose(jhin.title);
  assert.equal(await reminder.isVisible(),false);
  await choose(hyperpop.title);
  await page.getByRole('alertdialog',{name:'ROLL 4 TIMES FOR SERAPHINE',exact:true}).waitFor();
  assert.equal(await reminder.getByText('before first carousel',{exact:true}).isVisible(),true);
  assert.deepEqual(await reminder.boundingBox(),{x:0,y:0,width:390,height:844});
  assert.equal(await confirm.evaluate(button=>button===document.activeElement),true);
  const duration = () => reminder.evaluate(el=>parseFloat(getComputedStyle(el).animationDuration));
  const blink = await duration();
  assert.ok(blink>0);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.ok(await duration()>blink);
  await page.keyboard.press('Escape');
  await page.mouse.click(2,2);
  assert.equal(await reminder.isVisible(),true);
  assert.equal(await reminder.evaluate(dialog=>dialog.matches(':modal')),true);
  assert.equal(await newGame.evaluate(button=>{
    button.focus();
    return button===document.activeElement;
  }),false);

  await page.reload();
  await reminder.waitFor();
  await confirmReminder();
  await live.waitFor();
  await choose(jhin.title);
  assert.equal(await reminder.isVisible(),false);
  await choose(hyperpop.title);
  await reminder.waitFor();
  await confirmReminder();
  await page.reload();
  await live.waitFor();
  assert.equal(await reminder.isVisible(),false);

  const code = '02'+'444427'.padEnd(30,'0')+'TFTSet19';
  await page.getByRole('button',{name:'Paste a comp',exact:true}).click();
  const importDialog = page.locator('#team-code-dialog');
  await importDialog.getByRole('textbox',{name:'TFT Academy team code'}).fill(code);
  await importDialog.getByRole('button',{name:'Import',exact:true}).click();
  await reminder.waitFor();
  assert.equal(await importDialog.isVisible(),false);
  await confirmReminder();

  await pasteTeamCode(page,code);
  await reminder.waitFor();
  await confirmReminder();
  await newGame.click();
  await page.getByText('No comp selected',{exact:true}).waitFor();
  await live.waitFor();
  assert.equal(await reminder.isVisible(),false);
  await choose(hyperpop.title);
  await reminder.waitFor();
  await confirmReminder();
  assert.deepEqual(errors,[]);
  console.log('Fixture replay passed for Seraphine final-board selection, confirmation, re-selection, paste, and New game.');
  await page.close();
}

async function replayFixtures() {
  const page = await newPage(390);
  await routeFixture(page,url=>fixture(url));

  async function checkWidth(selectors){
    const clipped = await page.evaluate(selectors=>{
      const width=document.documentElement.clientWidth;
      return [
        ...(document.documentElement.scrollWidth>width?['page']:[]),
        ...[...document.querySelectorAll(selectors)].filter(el=>{
          const {width:span,left,right}=el.getBoundingClientRect();
          return span>0&&((!el.closest('#shopping')&&(left<0||right>width))||el.scrollWidth>el.clientWidth+1);
        }).map(el=>el.id||el.className)
      ];
    },selectors);
    assert.deepEqual(clipped,[]);
  }
  const suggestion = title => page.locator('.comp-suggestion').filter({
    has:page.getByRole('heading',{name:title,exact:true})
  });
  const newGame = async () => {
    await page.getByRole('button',{name:'New game',exact:true}).click();
  };
  const choose = title => suggestion(title).locator('[data-choose-comp]').click();
  const alternate = page.locator('.pivot-section');
  const savedPlan = () => page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')));
  const owned = name => page.locator(`#bench output[aria-label="${name} owned"]`);
  const add = name => page.getByRole('button',{name:'Add one '+name,exact:true}).click();
  const toggle = page.locator('#component-toggle');
  const stock = (name,count) => page.locator(`#owned-items-strip [aria-label="${name}: ${count}"]`);
  const bench = page.locator('#bench');
  const rod = 'Needlessly Large Rod', vest = 'Chain Vest';
  const inViewport = locator => locator.evaluate(el=>{
    const {top,right,bottom,left,width,height}=el.getBoundingClientRect();
    const hit=document.elementFromPoint(left+width/2,top+height/2);
    return width>0&&height>0&&top>=0&&right<=innerWidth&&bottom<=innerHeight&&left>=0&&el.contains(hit);
  });
  // An offline queue created before the free-form picker was removed.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded-offline-queue')) return;
    sessionStorage.setItem('seeded-offline-queue','1');
    localStorage.setItem('carousel-tracker-v1', JSON.stringify({
      queue:[{uid:'first',item:'InfinityEdge'},{uid:'second',item:'Deathblade'}],
      owned:{},pins:[]
    }));
  });

  await page.goto(origin);
  await page.getByText('Live · Patch 18.3b',{exact:false}).waitFor();
  assert.equal(await page.locator('.opener-banner').count(),0);
  assert.equal(await page.getByText('Add an item',{exact:false}).count(),0);
  await page.getByRole('button',{name:'Pivot Deathblade',exact:true}).last().click();
  await page.locator('[data-pivot-item="InfinityEdge"][data-pivot-kind="plan"]').click();
  assert.deepEqual(await page.locator('.manual-queue-heading ~ .qcard h3').allTextContents(),['Infinity Edge']);

  await page.getByRole('button',{name:'Got one B.F. Sword from carousel',exact:true}).click();
  await page.getByRole('button',{name:'Record received item',exact:true}).click();
  await page.locator('[data-receive-item="InfinityEdge"]').click();
  assert.equal(await page.locator('#completed .completeitem[aria-label^="Infinity Edge"]').count(),1);
  assert.equal(await owned('B.F. Sword').textContent(),'1');
  await page.locator('#undo').click();
  assert.deepEqual(await page.locator('.manual-queue-heading ~ .qcard h3').allTextContents(),['Infinity Edge']);

  await page.locator('#explore-unit-search').fill('Caitlyn');
  await page.locator('[data-add-unit="DA_18_Caitlyn"]').click();
  await page.getByRole('button',{name:'Caitlyn 2 stars',exact:true}).click();
  await page.locator('#owned-item-search').fill('rageblade');
  await page.locator('[data-owned-quick="GuinsoosRageblade"]').click();
  await page.locator('#finder-more').click();
  assert.deepEqual(await suggestion('Aphelios Elderwood').locator('.academy-tier').allTextContents(),['X · Situational','B · Patch 18.3b']);

  assert.equal(await alternate.isVisible(),false);
  await choose('Ahri Morgana');
  await alternate.getByRole('heading',{name:'A better fit for your game',exact:true}).waitFor();
  const before = await page.locator('#app-title .comp-name').textContent();
  const pivotAction = alternate.getByRole('button',{name:/^Pivot to /});
  const next = (await pivotAction.textContent()).replace(/^Pivot to /,'');
  assert.notEqual(next,before);
  await pivotAction.click();
  assert.equal(await page.locator('#app-title .comp-name').textContent(),next);
  assert.equal(await owned('B.F. Sword').textContent(),'1');
  assert.equal(await page.locator('#completed .completeitem[aria-label^="Guinsoo"]').count(),1);
  await page.locator('#undo').click();
  assert.equal(await page.locator('#app-title .comp-name').textContent(),before);
  await pivotAction.waitFor();

  const azirRammus=academy.guides.find(g=>g.title==='Azir Rammus');
  fixture = liveFixture({metaPatch:'18.7',omitAcademyPatch:true,allowOtherUnits:true,
    guides:[apFast9,mamawood,covenElise,solarEclipse,azirRammus,{...covenElise,id:'unknown-x-guide',title:'X guide without a badge'}]});
  async function startGame(){
    await newGame();
    await page.getByText('Live · Patch 18.7',{exact:false}).waitFor();
    for(const {apiName} of currentUnits){
      await page.locator('#explore-unit-search').fill(academy.champions.find(c=>c.apiName===apiName).name);
      await page.locator(`[data-add-unit="${apiName}"]`).click();
    }
    assert.equal(await page.locator('.unit-stars button[data-unit-stars="1"][aria-pressed="true"]').count(),6);
  }

  await newGame();
  await page.getByText('Live · Patch 18.7',{exact:false}).waitFor();
  await page.getByRole('button',{name:'Got one Needlessly Large Rod from carousel',exact:true}).click();
  await page.getByRole('button',{name:'Got one Chain Vest from carousel',exact:true}).click();
  const apFast9Row=suggestion('AP Fast 9');
  await suggestion('AP Fast 9').locator('.academy-tier').getByText('S',{exact:true}).waitFor();
  const scoreValue=async name=>Number(await apFast9Row.getAttribute('data-'+name+'-score'));
  assert.equal(await scoreValue('effective'),await scoreValue('fit')+24);
  const originalFit=await scoreValue('fit');
  await page.locator('#first-augment-trigger').click();
  const firstAugments=(await page.locator('#first-augment-choices .icon-select-option span').allTextContents())
    .map(label=>label.trim().replace(/\s+/g,' ').toLowerCase());
  assert.equal(new Set(firstAugments).size,firstAugments.length);
  await page.locator('#first-augment-choices input').fill('Beast Within');
  assert.deepEqual(await page.locator('#first-augment-choices .icon-select-option span').allTextContents(),['Beast Within','Beast Within+']);
  await page.locator('#first-augment-choices input').fill('Tons of Stats!');
  assert.deepEqual(await page.locator('#first-augment-choices .icon-select-option span').allTextContents(),['Tons of Stats!']);
  await page.locator('#first-augment-choices input').fill('Unrivaled');
  assert.deepEqual(await page.locator('#first-augment-choices .icon-select-option span').allTextContents(),['Unrivaled']);
  await page.locator('#first-augment-choices input').fill('Woven Magic');
  await page.locator('[data-option-value="DA_WovenMagic"]').click();
  assert.notEqual(await scoreValue('fit'),originalFit);
  await apFast9Row.getByLabel('Woven Magic · Good augment match').waitFor();

  await startGame();
  await checkWidth('#comp-finder, .comp-suggestion, .current-unit, .need');
  await page.locator('.academy-reference summary').click();
  const sourceRow = name => page.locator('#academy-source-guides li').filter({hasText:name}).locator('.academy-tier');
  for(const [name,badge] of [['Coven Elise','B · Patch 18.7'],['Solar Eclipse','A · Patch 18.7'],['X guide without a badge','Secondary tier unavailable']]){
    assert.deepEqual(await sourceRow(name).allTextContents(),['X',badge]);
  }
  await page.locator('.academy-reference summary').click();
  await choose('Mamawood');
  await alternate.getByRole('button',{name:'Pivot to AP Fast 9',exact:true}).click();
  const noPivot=alternate.getByRole('heading',{name:'No better fit yet',exact:true});
  await noPivot.waitFor();
  assert.equal(await alternate.getByRole('button').count(),0);
  await startGame();
  await choose('AP Fast 9');
  await noPivot.waitFor();
  await checkWidth('.pivot-section, .qcard, .queue-champion, .board-panel, .need');

  const card = name => page.locator('#queue .qcard').filter({has:page.getByRole('heading',{name,exact:true})});
  const holders = name => card(name).locator('.item-owner').allTextContents();
  const shoppingPanel = page.locator('.shopping');
  assert.equal(await page.locator('.opener-banner').count(),0);
  assert.equal(await page.locator('#augment-round-priority').innerText(),'2-1: Econ › Item › Combat');
  const lockedFit = async () => Number(await page.locator('#comp-fit').getAttribute('data-fit-score'));
  const carouselPriorities = () => page.locator('#shopping .need').allTextContents();
  const completeCrownguard = async received => {
    const fit=await lockedFit();
    const priorities=await carouselPriorities();
    if(received){
      await page.getByRole('button',{name:'Record received item',exact:true}).click();
      await page.locator('[data-receive-item="Crownguard"]').click();
    }else{
      await page.locator('#craft-options').getByRole('button',{name:/^Craft Crownguard/}).click();
    }
    assert.equal(await page.locator('#completed .completeitem[aria-label^="Crownguard"]').count(),1);
    assert.ok(await lockedFit()>fit);
    if(received)assert.notDeepEqual(await carouselPriorities(),priorities);
    assert.equal(await page.locator('#toast').textContent(),received?'Received Crownguard; loose components kept.':'Crownguard crafted.');
    assert.equal(await owned(rod).textContent(),'0');
    assert.equal(await owned(vest).textContent(),'0');
    await page.locator('#undo').click();
  };
  assert.deepEqual((await savedPlan()).owned,{});
  await completeCrownguard(true);
  await page.evaluate(()=>scrollTo(0,0));
  await toggle.click();
  await add(rod);
  await add(vest);
  await toggle.click();
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:844});
    await page.evaluate(()=>scrollTo(0,0));
    const shoppingTop=(await shoppingPanel.boundingBox()).y;
    if(width===390){
      assert.equal(await inViewport(toggle),true);
      assert.equal(await inViewport(stock(rod,1)),true);
      assert.equal(await inViewport(stock(vest,1)),true);
      assert.equal(await bench.isVisible(),false);
      await toggle.click();
    }else{
      assert.equal(await toggle.isVisible(),false);
      const target=await shoppingPanel.boundingBox();
      assert.ok((await bench.boundingBox()).x>=target.x+target.width);
    }
    assert.equal(await inViewport(bench),true);
    assert.equal((await shoppingPanel.boundingBox()).y,shoppingTop);
    assert.equal(await owned(rod).textContent(),'1');
    assert.equal(await owned(vest).textContent(),'1');
    await add(rod);
    assert.equal(await owned(rod).textContent(),'2');
    await page.getByRole('button',{name:'Remove one '+rod,exact:true}).click();
    assert.equal(await owned(rod).textContent(),'1');
    assert.equal(await page.evaluate(()=>scrollY),0);
    if(width===390)await toggle.click();
  }
  await page.setViewportSize({width:390,height:844});

  await completeCrownguard(false);
  await page.getByRole('button',{name:'Record received item',exact:true}).click();
  await page.locator('#receive-search').fill('Crownguard');
  await page.locator('#receive-items [data-receive-item="Crownguard"]').click();
  assert.equal(await page.locator('#completed .completeitem[aria-label^="Crownguard"]').count(),1);
  assert.equal(await owned(rod).textContent(),'1');
  assert.equal(await owned(vest).textContent(),'1');
  await page.locator('#undo').click();
  await page.locator('#undo').click();
  await page.locator('#undo').click();

  const originalQueue = (await savedPlan()).queue;
  assert.equal(originalQueue.length,10);
  assert.deepEqual([originalQueue[0],originalQueue[2]].map(q=>[q.item,q.champion]),[['SpearOfShojin','Ivern'],['BlueBuff','Alune']]);
  const openShojin=()=>page.getByRole('button',{name:'Pivot Spear of Shojin for Ivern',exact:true}).click();
  await openShojin();
  await page.locator('#pivot-search').fill('Spear of Shojin');
  await page.getByText('No matching items.',{exact:true}).waitFor();
  await page.locator('#pivot-search').fill('Blue Buff');
  await checkWidth('#pivot-dialog, .pivot-option, .pivot-actions');
  const confirmation=page.getByRole('dialog',{name:'Confirm item pivot',exact:true});
  const planInstead=id=>page.locator(`[data-pivot-item="${id}"][data-pivot-kind="plan"]`).click();
  const confirmCopy=async (id,message,accept)=>{
    await planInstead(id);
    await confirmation.getByText(message,{exact:true}).waitFor();
    assert.deepEqual((await savedPlan()).queue,originalQueue);
    await confirmation.getByRole('button',{name:accept?'Confirm':'Cancel',exact:true}).click();
    if(accept)await page.locator('#pivot-dialog').waitFor({state:'hidden'});
    else assert.deepEqual((await savedPlan()).queue,originalQueue);
  };
  const blueMessage='Blue Buff is already queued for Alune. Also queue it for Ivern?';
  await confirmCopy('BlueBuff',blueMessage,false);
  assert.deepEqual(await holders('Spear of Shojin'),['For Ivern']);
  assert.deepEqual(await holders('Blue Buff'),['For Alune']);
  await confirmCopy('BlueBuff',blueMessage,true);
  assert.deepEqual((await holders('Blue Buff')).sort(),['For Alune','For Ivern']);
  assert.equal((await savedPlan()).queue.length,10);
  await page.locator('#undo').click();
  await openShojin();
  await page.locator('#pivot-search').fill('Adaptive Helm');
  const helmMessage='Adaptive Helm is already queued for Ivern. Also queue it for Ivern?';
  await confirmCopy('AdaptiveHelm',helmMessage,false);
  await confirmCopy('AdaptiveHelm',helmMessage,true);
  assert.deepEqual(await holders('Adaptive Helm'),['For Ivern','For Ivern']);
  assert.equal((await savedPlan()).queue.length,10);
  await checkWidth('.qcard, .queue-champion, .need');

  const augmentOpen=page.getByRole('button',{name:'Augment choices',exact:true});
  const offerSearch=page.locator('#augment-offer-search');
  await augmentOpen.click();
  await page.locator('[data-augment-round="1"]').click();
  await offerSearch.fill('Beast Within');
  assert.deepEqual(await page.locator('#augment-search-results strong').allTextContents(),['Beast Within','Beast Within+']);
  await offerSearch.fill('Tons of Stats!');
  assert.deepEqual(await page.locator('#augment-search-results strong').allTextContents(),['Tons of Stats!']);
  await offerSearch.press('Enter');
  assert.deepEqual(await page.locator('#augment-search-results .augment-rarity').allTextContents(),['Gold','Prismatic']);
  await offerSearch.fill('Deadlier Caps');
  await offerSearch.press('Enter');
  await page.getByText('Wrong round — Academy lists it for 2-1',{exact:true}).waitFor();
  await page.locator('.augment-offer[data-verdict="avoid"]').getByText('Why and effect',{exact:true}).click();
  await page.getByRole('button',{name:'Enter at 2-1',exact:true}).click();
  assert.equal(await page.locator('[data-augment-round="0"]').getAttribute('aria-pressed'),'true');
  assert.equal((await savedPlan()).augmentOffers.ids[0],'DA_DeadlierCaps');
  await page.getByRole('button',{name:'Close augment chooser',exact:true}).click();
  await page.locator('#undo').click();
  await page.locator('#undo').click();
  await page.locator('#undo').click();

  const lotus='DA_JeweledLotus_I';
  for(const keyboard of [false,true]){
    await augmentOpen.click();
    await offerSearch.fill(keyboard?'Jeweled Lotus':'Jeweled Lotus I');
    if(keyboard){
      await offerSearch.press('ArrowDown');
      await offerSearch.press('ArrowUp');
      await offerSearch.press('Enter');
    }else{
      await page.locator('#augment-search-results').getByText('Jeweled Lotus I',{exact:true}).click();
    }
    assert.equal((await savedPlan()).augmentOffers.ids[0],lotus);
    await page.locator('[data-augment-take="0"]').click();
    assert.equal((await savedPlan()).chosenAugments[0],lotus);
    await page.locator('#undo').click();
    await page.locator('#undo').click();
  }

  await page.getByRole('button',{name:'Explore builds',exact:true}).click();
  await noPivot.waitFor();
  await page.locator('#first-augment-trigger').click();
  await page.locator('#first-augment-choices input').fill('Dark Ritual');
  await page.locator(`[data-option-value="${darkRitual}"]`).click();
  assert.deepEqual(await suggestion('Coven Elise').locator('.academy-tier').allTextContents(),['X · Unlocked','B · Patch 18.7']);
  await alternate.getByRole('button',{name:'Pivot to Coven Elise',exact:true}).click();
  assert.equal(await page.locator('#app-title .comp-name').textContent(),'Coven Elise');
  await page.getByRole('button',{name:'Pin Tear of the Goddess',exact:true}).click();
  await page.getByRole('button',{name:'Got one Tear of the Goddess from carousel',exact:true}).click();
  assert.equal(await owned('Tear of the Goddess').textContent(),'1');
  await checkWidth('.pivot-section, .qcard, .queue-champion, .board-panel, .need');
  const readyFixture=fixture;
  let releaseRefresh;
  const delayed=new Promise(resolve=>{releaseRefresh=resolve;});
  fixture=async url=>{await delayed;return readyFixture(url);};
  await page.getByRole('button',{name:'Refresh live data',exact:true}).click();
  assert.equal(await page.locator('#meta-status').innerText(),'MetaTFT supplement · checking…');
  fixture=readyFixture;
  releaseRefresh();
  await page.locator('#meta-status').getByText(/Patch 18\.7/).first().waitFor();

  const hex=azirRammus.finalComp.flatMap(u=>academy.champions.find(c=>c.apiName===u.apiName)?.hexIndex||[]);
  const code='02'+hex.map(h=>h.padStart(3,'0')).join('').padEnd(30,'0')+'TFTSet18';
  const beforePaste = await savedPlan();
  await page.evaluate(code=>{
    const data=new DataTransfer();data.setData('text/plain',code);
    document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  },code);
  await page.locator('#app-title').getByText('Azir Rammus',{exact:true}).waitFor();
  await page.locator('.plan-champions > summary').click();
  assert.equal(await page.getByRole('searchbox',{name:'Add a champion',exact:true}).isVisible(),true);
  assert.deepEqual((await savedPlan()).currentUnits,beforePaste.currentUnits);
  const aluneStars=page.getByRole('button',{name:'Alune 2 stars',exact:true});
  await aluneStars.click();
  await page.getByRole('button',{name:'Explore builds',exact:true}).click();
  assert.equal(await aluneStars.getAttribute('aria-pressed'),'true');

  fixture=liveFixture({metaPatch:'18.7',omitAcademyPatch:true,allowOtherUnits:true,
    guides:emblems.guides.map(guide=>guide.title==='AP Fast 9'
      ? {...guide,augments:[{apiName:'DA_UpwardMobility'}]} : guide)});
  await checkEmblemAiming(page,{checkFallback:true,expectedUnownedRank:9});
  await checkAugmentRerolls(page);
  assert.deepEqual(errors,[]);
  console.log('Fixture replay passed at 390px, including emblem Aim, champion portraits, all four augment colors and both rerolls. Components also passed at 1440px. Zero console errors.');
  await page.close();
}

async function replayAugmentFixtures() {
  const liveOffers = new Map(rankReplay.augments.map(augment=>[augment.apiName,augment]));
  const savedChampions = new Map(academy.champions.map(champion=>[champion.apiName,champion]));
  const fixture = liveFixture({
    academyPatch:'18.7',metaPatch:'18.7',allowOtherUnits:true,guides:[...rankReplay.guides,componentPriorityGuide],
    assets:{
      ...rankReplay,
      augments:academy.augments.map(augment=>liveOffers.get(augment.apiName)||augment),
      champions:rankReplay.champions.map(champion=>({...savedChampions.get(champion.apiName),...champion}))
    }
  });
  for (const width of [390,1440]) {
    const page = await newPage(width);
    await routeFixture(page,fixture,{withYiFlickerblade:true});
    await page.goto(origin);
    await checkStyleAndText(page,width);
    await checkMenuCleanup(page);
    await checkCompactEntries(page,width);
    const alune = await checkEmblemAiming(page,{expectedUnownedRank:8});
    await checkChampionStats(page);
    await checkRecordReceived(page);
    await checkAugmentRerolls(page);
    const karma = await checkKarmaBoardAndOffers(page);
    assert.deepEqual([alune.rank,karma.tearOnly.rank,karma.beforeAim.rank,karma.afterAim.rank],[8,8,19,19]);
    await checkCompFlipAndGrants(page);
    await checkAugmentReferencesAndCarousel(page);
    await checkChampionOptionalPlay(page);
    await checkComponentPriorities(page);
    await checkAugmentReasonsAndAnvils(page,width);
    assert.deepEqual(errors,[]);
    console.log(`${width} × 844 · 18.7 fixture · 2-1 offers, rerolls, comp flip, item grants, Yi Rengar #8/#8/#19, item receipts, augment references, Carousel agreement, champion stats, champion-optional play, paste, anvil, P1.17 component priorities, P1.18 style and copy, P1.19 compact entries, and P1.20 augment reasons and anvils passed · zero console errors`);
    await page.close();
  }
}

async function replayBestHolder() {
  const original = academy.guides.find(g=>g.title==='Ahri Morgana');
  const guide = {...original,finalComp:original.finalComp.map(unit=>unit.apiName==='DA_Taric18'
    ? {...unit,items:['DA_Bloodthirster']} : unit)};
  const roster = guide.finalComp.map(unit=>unit.apiName);
  const fixture = liveFixture({allowOtherUnits:true,guides:[guide]});
  const builds = {
    DA_Taric18:'DA_RedBuff|DA_GuinsoosRageblade|DA_InfinityEdge',
    DA_Karma18:'DA_DeathbladeRadiant|DA_IonicSpark|DA_JeweledGauntlet',
    DA_18_Caitlyn:'DA_RedBuff|DA_Deathblade|DA_InfinityEdge'
  };
  for (const width of [390,1440]) {
    const page = await newPage(width);
    const requested = [];
    let releaseTaric;
    const taricPending = new Promise(resolve=>{releaseTaric=resolve;});
    await routeFixture(page,async url=>{
      const response = await fixture(url);
      if(!url.pathname.endsWith('/unit_detail_items'))return response;
      const unit = url.searchParams.get('unit');
      requested.push(unit);
      if(unit==='DA_Taric18')await taricPending;
      const data = await response.json();
      if(builds[unit])data.builds[0].buildNames=builds[unit];
      if(unit==='DA_Taric18'){
        for (const [buildNames,fourths] of [
          ['DA_IonicSpark|DA_WarmogsArmor|DA_Crownguard',200],
          ['DA_IonicSpark|DA_WarmogsArmor|DA_GargoyleStoneplate',161],
          ['DA_RedBuff|DA_IonicSpark|DA_WarmogsArmor',100],
          ['DA_RedBuff|DA_Quicksilver|DA_WarmogsArmor',75],
          ['DA_RedBuff|DA_IonicSpark|DA_BlueBuff',50],
          ['DA_RedBuff|DA_IonicSpark|DA_BrambleVest',25]
        ]) data.builds.push({buildNames,places:[0,0,0,fourths,200-fourths,0,0,0]});
        data.items.push({places:[0,0,0,200,0,0,0,0]});
      }
      if(unit==='DA_18_Sentry')data.builds=[];
      return {...response,json:async()=>data};
    });
    await page.goto(origin);
    await page.getByText('Live · Patch 18.3b',{exact:false}).waitFor();
    const dialog = page.locator('#meta-reference');
    const result = dialog.locator('#reference-holder-result');
    const openHolder = () => dialog.getByRole('button',{name:'Best holder for this item',exact:true}).click();
    const close = () => dialog.getByRole('button',{name:'Close builds',exact:true}).click();
    const pick = async name => {
      await dialog.locator('#reference-holder-item-trigger').click();
      await dialog.getByRole('searchbox',{name:'Search item',exact:true}).fill(name);
      await dialog.getByRole('button',{name,exact:true}).click();
    };

    // Cache a live match for a champion outside the comp.
    await page.evaluate(()=>window.MetaReference.open('Caitlyn'));
    await dialog.getByText('1 builds · live',{exact:true}).waitFor();
    await openHolder();
    assert.equal(await dialog.getByRole('button',{name:'Item',exact:true}).count(),0);
    assert.equal(await result.innerText(),'No comp selected.');
    await close();

    await page.getByRole('button',{name:'Choose Ahri Morgana',exact:true}).click();
    await page.getByRole('button',{name:'Open Ahri item builds',exact:true}).click();
    await openHolder();
    assert.ok(!requested.includes('DA_Karma18'));
    await pick('Red Buff');
    await result.getByText('Loading MetaTFT builds…',{exact:true}).waitFor();
    releaseTaric();
    await result.getByText('Taric',{exact:true}).first().waitFor();
    await checkTierGroups(result,['S','A','B','C','D']);
    const recommended = result.locator('.holder-build').first();
    for(const item of ['Red Buff',"Guinsoo's Rageblade",'Infinity Edge']) {
      assert.equal(await recommended.getByRole('img',{name:item,exact:true}).locator('img.icon').count(),1);
    }
    await checkItemIcons(result.locator('.holder-build-items .item-icon'));
    assert.match(await recommended.innerText(),/3\.56 avg place/);
    assert.match(await recommended.innerText(),/63 games/);
    assert.deepEqual(requested.toSorted(),['DA_18_Ashe','DA_18_Caitlyn',...roster].sort());

    await pick('Deathblade');
    assert.equal((await result.innerText()).trim(),'No matching build in this comp.');
    await checkItemIcons(result.locator('.item-icon[title="Deathblade"]'));
    assert.equal(await dialog.locator('#reference-results').isVisible(),false);
    assert.equal(requested.length,roster.length+2);
    await dialog.getByRole('button',{name:'Back to champion builds',exact:true}).click();
    assert.equal(await dialog.locator('#reference-results').isVisible(),true);
    await selectReferenceChampion(page,'Taric');
    await checkTierGroups(dialog.locator('#reference-results'),['S','S','S','A','B','C','D']);
    await checkItemIcons(dialog.locator('.reference-items .build-item'));
    await close();

    for (const [item,id,tier] of [['Quicksilver','Quicksilver','B'],['Blue Buff','BlueBuff','C'],['Bramble Vest','BrambleVest','D']]) {
      await page.getByRole('button',{name:'Open Taric item builds',exact:true}).click();
      await dialog.getByRole('button',{name:'Pivot to an item…',exact:true}).click();
      const pivot = page.getByRole('dialog',{name:'Pivot Taric',exact:true});
      await pivot.getByRole('searchbox',{name:'Find a pivot item'}).fill(item);
      const choice = pivot.locator('.decision-row').filter({has:page.getByText(item,{exact:true})});
      assert.equal(await choice.locator('.build-tier').innerText(),tier);
      await choice.getByRole('button',{name:'Plan pivot',exact:true}).click();
      const confirmation = page.getByRole('dialog',{name:'Confirm item pivot',exact:true});
      if(await confirmation.isVisible())await confirmation.getByRole('button',{name:'Confirm',exact:true}).click();
      await pivot.waitFor({state:'hidden'});
      await close();
      const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')));
      assert.deepEqual(saved.pivotIntents.taric,[id]);
      assert.ok(saved.queue.some(row=>row.champion==='Taric'&&row.item===id&&!row.done));
      await page.getByRole('button',{name:/Undo/}).click();
    }
    await page.getByRole('button',{name:'Pivot Bloodthirster for Taric',exact:true}).click();
    await page.locator('#pivot-search').fill('Quicksilver');
    const replacement = page.locator('.pivot-option').filter({has:page.getByRole('heading',{name:'Quicksilver',exact:true})});
    assert.equal(await replacement.locator('.build-tier').innerText(),'B');
    await replacement.getByRole('button',{name:'Plan instead',exact:true}).click();
    await page.getByRole('button',{name:'Mark as built: Quicksilver',exact:true}).click();
    await page.getByRole('button',{name:/^Restore Quicksilver for Taric/}).click();
    assert.ok(await page.getByRole('button',{name:'Mark as built: Quicksilver',exact:true}).isVisible());
    await page.getByRole('button',{name:'Record received item',exact:true}).click();
    const gloves = page.locator('[data-receive-item="ThiefsGloves"]');
    assert.match(await gloves.innerText(),/Add as completed/);
    await gloves.click();
    const unassigned = page.getByRole('group',{name:'Unassigned completed items',exact:true});
    const tile = unassigned.locator('[data-owned-item="ThiefsGloves"]');
    await checkItemIcons(tile);
    assert.equal(await tile.innerText(),'1');
    await page.getByRole('button',{name:/Undo/}).click();
    assert.equal(await unassigned.isVisible(),false);
    await page.close();
    assert.deepEqual(errors,[]);
    console.log(`${width} × 844 · All five tiers, S/A threshold, B–D manual pivots, Red Buff holders, and item tooltips passed · zero console errors`);
  }
}

async function replayManualGoals() {
  const page = await newPage(390);
  const source = academy.guides.find(guide=>guide.title==='Ahri Morgana');
  const guides = ['S','A','B','C','X'].map(tier=>({...source,id:`fixture-${tier}`,title:`${tier} Route`,tier}));
  await routeFixture(page,liveFixture({guides,allowOtherUnits:true}));
  await page.goto(origin);
  await page.locator('#academy-status').getByText(/^Live · Patch /).waitFor();
  const ranked = page.locator('#comp-suggestions');
  await ranked.getByRole('button',{name:'Choose S Route',exact:true}).waitFor();
  const original = await ranked.locator('h3').allTextContents();
  assert.equal(original.includes('C Route'),false);
  assert.equal(await ranked.getByRole('button',{name:'Choose X Route',exact:true}).isEnabled(),false);

  const results = page.locator('#finder-goal-results');
  const search = page.getByRole('searchbox',{name:'Search comps or champions'});
  await search.fill('Morgana');
  for(const tier of ['S','A','B','C','X']){
    const choice=results.locator('.comp-suggestion').filter({has:page.getByRole('heading',{name:`${tier} Route`,exact:true})});
    assert.equal(await choice.locator(`.academy-tier.tier-${tier}`).innerText(),tier);
    assert.equal(await choice.getByRole('button').isEnabled(),true);
  }
  await search.clear();
  assert.deepEqual(await ranked.locator('h3').allTextContents(),original);
  for(const tier of ['B','C','X']){
    await search.fill(`${tier} Route`);
    await results.getByRole('button',{name:`Choose ${tier} Route`,exact:true}).click();
    await page.locator('#app-title .comp-name').getByText(`${tier} Route`,{exact:true}).waitFor();
    await page.getByRole('button',{name:'Explore builds',exact:true}).click();
    assert.equal(await search.inputValue(),'');
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Manual Academy goal search passed for all tiers, with the default ranking and X requirement preserved.');
}

async function replayCompIcons() {
  const styles = ['1-Cost Reroll','2-Cost Reroll','3-Cost Reroll','4-Cost Fast 8','Fast 9','Future style',undefined];
  const stickers = [0,1,2,3,9,10,11,12,-1,4,5,6,7,8,undefined];
  const guides = academy.guides.map((guide,n)=>({
    ...guide,style:styles[n%styles.length],sticker:stickers[n%stickers.length],
    ...(n===0?{
      mainAugment:{apiName:darkRitual,disabled:true},
      mainItem:{apiName:'DA_18_EmblemLunar'}
    }:n===1?{mainAugment:{apiName:darkRitual}}:{}),
    ...(guide.title==='Ahri Morgana'?{
      augmentTypes:['ITEMS','ECON','COMBAT'],
      levelUpUnits:[{apiName:'DA_18_Caitlyn',items:['DA_LastWhisper'],predecessors:['TFT_Flex_Lv9']}],
      maxCap:[{apiName:'DA_18_Morgana',items:[],predecessors:['DA_18_Ahri','DA_18_Caitlyn']}],
      altBuilds:[...guide.altBuilds,{apiName:'DA_18_Morgana',items:['DA_JeweledGauntlet'],predecessors:['TFT_Flex_Lv10']}]
    }:{})
  }));
  const guide = guides.find(g=>g.title==='Ahri Morgana');
  const withoutDescription = guide.augments.filter(augment=>!augment.disabled)[1].apiName;
  const assets = {
    ...academy,
    augments:academy.augments.map(augment=>augment.apiName===withoutDescription
      ?{...augment,description:''}:augment),
    traits:[
      {id:'viov6rr0mjdao6b',apiName:'DA_18_Coven',name:'Coven'},
      {id:'f02xuuo4xpx0urv',apiName:'DA_18_Vanguard',name:'Vanguard'},
      {id:'1yxc01pqlzyji30',apiName:'DA_Emerald18',name:'Emerald Aspect'}
    ]
  };
  for (const width of [390,1440]) {
    const page = await newPage(width);
    await routeFixture(page,liveFixture({guides,assets,allowOtherUnits:true}));
    await page.goto(origin);
    await page.locator('#academy-status').getByText(/^Live · Patch /).waitFor();
    await checkUnselected(page);
    await checkSourceDialogs(page);
    await pasteTeamCode(page,'B.F. Sword, Recurve Bow');
    await checkUnselected(page);
    await checkListedCompIcons(page,guides,academy);
    await page.locator('#explore-unit-search').fill('Caitlyn');
    await page.getByRole('button',{name:'Add Caitlyn',exact:true}).click();
    await page.getByRole('button',{name:'Caitlyn 2 stars',exact:true}).click();
    await page.locator('#owned-item-search').fill('rageblade');
    await page.locator('[data-owned-quick="GuinsoosRageblade"]').click();
    await page.getByRole('button',{name:'Choose Ahri Morgana',exact:true}).click();
    await checkSelectedCompIcon(page,guide,academy);
    await checkAcademyBuildPanel(page,guide,assets);
    const missingIcon = page.getByAltText('Emerald Aspect',{exact:true});
    await missingIcon.dispatchEvent('error');
    assert.ok(await page.locator('.comp-traits').getByText('Emerald Aspect',{exact:true}).isVisible());
    const pivot=await checkPivotCompIcon(page,guides,academy);
    await page.getByRole('button',{name:'Explore builds',exact:true}).click();
    await checkListedCompIcons(page,guides,academy);
    assert.ok(await page.getByRole('region',{name:'Academy build',exact:true}).isVisible());
    await page.getByRole('button',{name:'Back to plan',exact:true}).click();
    await page.route('https://tftacademy.com/api/tierlist/comps',route=>route.fulfill({
      headers:{'Access-Control-Allow-Origin':'*'},json:{guides:[]}
    }));
    await page.getByRole('button',{name:'Refresh live data',exact:true}).click();
    await page.locator('#academy-status').getByText(/^Saved · Patch /).waitFor();
    await checkAcademyBuildPanel(page,pivot,assets);
    await page.close();
    assert.deepEqual(errors,[]);
    console.log(`${width} × 844 · unselected start, item-only paste, source dialogs, build icons, labels and tooltips, Explore and saved build panel passed · zero console errors`);
  }
}

async function checkUnselected(page) {
  assert.equal(await page.locator('#goal-title').textContent(),'No comp selected');
  assert.ok(await page.locator('#comp-suggestions .finder-fit').first().isVisible());
  assert.equal(await page.getByRole('region',{name:'Academy build',exact:true}).count(),0);
}

async function checkSourceDialogs(page) {
  for (const [name,url] of [['TFTAcademy','https://tftacademy.com/tierlist/comps'],['MetaTFT','https://www.metatft.com']]) {
    await page.route(new URL(url).href,route=>route.fulfill({contentType:'text/html',body:'<input aria-label="Search">'}));
    const button=page.getByRole('button',{name,exact:true});
    await button.click();
    const dialog=page.getByRole('dialog',{name,exact:true});
    const frame=dialog.locator('iframe');
    const search=frame.contentFrame().getByRole('textbox',{name:'Search'});
    await search.fill('Guinsoo');
    assert.equal(await search.inputValue(),'Guinsoo');
    assert.equal(await frame.getAttribute('src'),url);
    const {width,height}=await dialog.boundingBox();
    assert.ok(width>=page.viewportSize().width-42 && height>=page.viewportSize().height-22);
    const external=dialog.getByRole('link',{name:/Open in new tab/});
    assert.equal(await external.getAttribute('href'),url);
    assert.equal(await external.getAttribute('target'),'_blank');
    assert.match(await dialog.locator('.frame-note').innerText(),/blocks embedding/);
    await dialog.getByRole('button',{name:`Close ${name} page`}).click();
    assert.equal(await dialog.isVisible(),false);
    assert.ok(await button.evaluate(element=>element===document.activeElement));
  }
}

async function checkAcademyBuildPanel(page, guide, {champions,items,augments,traits=[]}) {
  const panel = page.getByRole('region',{name:'Academy build',exact:true});
  await panel.scrollIntoViewIfNeeded();
  const style = guide.style?.replace(/-Cost/i,'-cost');
  const difficulty = guide.difficulty && guide.difficulty[0]+guide.difficulty.slice(1).toLowerCase();
  const subtitle = [style,difficulty&&`(${difficulty})`].filter(Boolean).join(' ');
  const heading = [guide.title,subtitle].filter(Boolean).join(' · ');
  assert.equal(await panel.locator('h2').innerText(),heading);
  assert.equal(await page.locator('#app-title').innerText(),heading);
  assert.equal(await panel.locator('.academy-comp-icon .academy-tier').innerText(),guide.tier);
  assert.equal(await page.locator('.tips-panel').evaluate(tips=>tips.open),true);
  assert.deepEqual(await page.locator('#academy-tips h3').allTextContents(),['General Tips','Stage 2','Stage 3','Stage 4']);
  const roster = new Set(guide.finalComp.map(unit=>unit.apiName));
  const expectedTraits = traits.map(({id,name})=>[name,champions.filter(unit=>
    roster.has(unit.apiName)&&unit.traits?.includes(id)).length]).filter(([,count])=>count)
    .sort(([name,count],[otherName,otherCount])=>otherCount-count||name.localeCompare(otherName));
  assert.deepEqual(await panel.locator('.comp-traits li').evaluateAll(rows=>rows.map(row=>[
    row.title.split(' · ')[0],Number(row.querySelector('b').textContent)
  ])),expectedTraits);
  const tiles = panel.locator('.academy-build-augments li');
  const augmentsById = new Map(augments.map(augment=>[augment.apiName,augment]));
  const recommended=guide.augments.filter(augment=>!augment.disabled).slice(0,8);
  assert.deepEqual(await tiles.evaluateAll(rows=>rows.map(row=>[
    row.querySelector('.academy-build-label').innerText,row.title
  ])),recommended.map(({apiName})=>{
    const augment=augmentsById.get(apiName);
    const name=augment?.name||apiName;
    const description=augment?.description?.slice(0,2000).trim();
    return [name,description?`${name}\n${description}`:name];
  }));
  assert.equal(await tiles.locator('img.augment-icon').count(),recommended.length);
  if (guide.augmentTypes?.length) {
    assert.equal(await panel.locator('.academy-build-order').innerText(),
      guide.augmentTypes.map(type=>type[0].toUpperCase()+type.slice(1).toLowerCase()).join(' › '));
  }

  const championNames = new Map(champions.map(unit=>[unit.apiName,unit.name]));
  const itemKey = name => name.toLowerCase().replace(/[^a-z0-9]/g,'');
  const coreNames = new Map(core.items.map(item=>[itemKey(item.name),item.name]));
  const itemNames = new Map(items.map(item=>[item.apiName,coreNames.get(itemKey(item.name))||item.name]));
  const sections = [
    ['Final Comp',guide.finalComp],
    ['Early Units',guide.earlyComp],
    ['Flex Units',guide.maxCap||[]],
    ['Alt Builds',guide.altBuilds],
    ['Level-up units',guide.levelUpUnits||[]]
  ];
  const headings = sections.filter(([,units])=>units.length).map(([label])=>label);
  if (await panel.locator('#academy-priority').count()) headings.splice(guide.earlyComp.length?2:1,0,'Item Priority');
  if (recommended.length||guide.augmentTypes?.length) headings.push('Augments');
  assert.deepEqual(await panel.locator('h3').allTextContents(),headings);
  assert.equal(await panel.evaluate(element=>element.closest('details, [role="tabpanel"]')),null);
  for (const [label, units] of sections) {
    const section = panel.getByRole('region',{name:label,exact:true});
    assert.equal(await section.count(),Number(units.length>0));
    assert.deepEqual(await section.locator('li').evaluateAll(rows=>rows.map(row=>[
      row.querySelector(':scope > .academy-build-champion .academy-build-label').innerText,
      [...row.querySelectorAll('.academy-build-predecessors .academy-build-label')].map(label=>label.innerText),
      [...row.querySelectorAll('.item-icon')].map(icon=>icon.title)
    ])),units.map(unit=>{
      const predecessors = ['Flex Units','Level-up units'].includes(label)
        ?(unit.predecessors||[]).filter(id=>!id.startsWith('TFT_Flex_Lv')).map(id=>championNames.get(id))
        :[];
      return [championNames.get(unit.apiName),predecessors,unit.items.map(id=>itemNames.get(id)||id)];
    }));
    assert.equal(await section.locator('li > .academy-build-champion img').count(),units.length);
  }
  await checkItemIcons(panel.locator('.item-icon'));
  assert.equal(await panel.getByRole('button').count(),0);
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.academy-build-augments img, .academy-build-units img')).every(img=>img.naturalWidth>0));
  assert.ok(await panel.evaluate(element=>{
    const order = element.querySelector('.academy-build-order');
    const bounds = element.getBoundingClientRect();
    const labelsFit = [...element.querySelectorAll('.academy-build-label')].every(label=>{
      const icon = label.previousElementSibling.getBoundingClientRect();
      const text = label.getBoundingClientRect();
      const minIconSize = label.closest('.academy-build-predecessors') ? 40 : 50;
      const labelAligned = label.closest('[aria-labelledby="academy-build-final"]')
        ? text.top>=icon.bottom
        : text.left>=icon.right && text.top<icon.bottom && text.bottom>icon.top;
      return icon.width>=minIconSize && icon.height>=minIconSize && labelAligned && text.right<=bounds.right &&
        parseFloat(getComputedStyle(label).fontSize)>=15;
    });
    return labelsFit && (!order||order.offsetHeight<=parseFloat(getComputedStyle(order).lineHeight)+1) &&
      element.scrollWidth<=element.clientWidth && bounds.right<=innerWidth;
  }));
  await page.evaluate(()=>scrollTo(0,0));
  assert.ok(await page.evaluate(()=>{
    const bounds=selector=>document.querySelector(selector).getBoundingClientRect();
    const bench=bounds('.component-rail'),queue=bounds('.build-queue'),carousel=bounds('.shopping');
    const guide=bounds('.academy-build'),board=bounds('.positioning-panel'),tips=bounds('.tips-panel');
    const toolPlacement=innerWidth>=1120
      ? carousel.right<=bench.left&&bench.left===queue.left&&bench.bottom<=queue.top&&queue.top<innerHeight
      : carousel.bottom<=queue.top&&queue.bottom<=guide.top&&bench.bottom<=innerHeight;
    const side=document.querySelector('.academy-build-side');
    const early=document.getElementById('academy-build-early');
    const guidePlacement=!side||!early||innerWidth<=680||side.getBoundingClientRect().left>early.getBoundingClientRect().left;
    return toolPlacement&&guidePlacement&&carousel.bottom<=guide.top&&guide.bottom<=board.top&&
      board.bottom<=tips.top&&document.documentElement.scrollWidth<=innerWidth;
  }));
}

async function checkNextItemBadge(page, plan) {
  assert.equal(await page.locator('#next-build').count(),0);
  const badge = page.locator('.shopping > #next-item-badge:has(+ #shopping)');
  const first = page.locator('#queue .qcard').first();
  const name = await first.locator('h3').innerText();
  const itemIcon = badge.locator('img');
  assert.ok(await badge.isVisible());
  assert.equal(await badge.locator('strong').innerText(),`Next: ${name}`);
  assert.equal(await itemIcon.getAttribute('src'),await first.locator('.queue-item-pivot > img').getAttribute('src'));
  assert.match(await badge.locator('.next-item-status').innerText(),/^(?:\d+ \/ \d+ components|Ready to make|Record when received)$/);
  assert.ok(await badge.evaluate(el=>{
    const {height,right} = el.getBoundingClientRect();
    return height<=24 && right<=innerWidth && getComputedStyle(el).whiteSpace==='nowrap';
  }));

  const pending = plan.queue.filter(item=>!item.done);
  for (const {item} of pending) {
    await page.getByRole('button',{name:'Record received item',exact:true}).click();
    await page.locator(`[data-receive-item="${item}"]`).click();
  }
  assert.equal(await page.locator('#queue .qcard').count(),0);
  assert.ok(await badge.isVisible());
  assert.equal(await badge.innerText(),'Queue complete');
  assert.equal(await badge.locator('img, .next-item-status').count(),0);
  for (let i=0;i<pending.length;i++) await page.locator('#undo').click();
  assert.equal(await badge.locator('strong').innerText(),`Next: ${name}`);
}

const lifeguard = {
  apiName:'DA_Renekton19_HeroAugment', name:'Lifeguard on Duty', stages:['2-1'], tier:2,
  description:'Gain a Renekton. Your strongest Renekton becomes an Attack Fighter.'
};

async function replayAnchorInventory() {
  const active = {...academy.guides.find(g=>g.title==='Ahri Morgana'), mainAugment:lifeguard};
  const rival = {...academy.guides.find(g=>g.title==='Caitlyn Hunters'), tier:'S'};
  const assets = {...academy, augments:[...academy.augments,lifeguard]};
  const completed = [
    ['GuinsoosRageblade','Caitlyn'],['RunaansHurricane','Caitlyn'],['HextechGunblade','Caitlyn'],
    ['InfinityEdge','Sivir'],['LastWhisper','Sivir'],['RapidFireCannon','Sivir']
  ];
  for (const width of [390,1440]) {
    const page = await newPage(width);
    await routeFixture(page,liveFixture({guides:[active,rival], assets, allowOtherUnits:true}));
    await page.addInitScript(plan=>localStorage.setItem('carousel-tracker-v1',JSON.stringify(plan)),
      anchorInventoryState(active,completed,'Ahri',lifeguard,academy.patch));
    await page.goto(origin);
    await checkAnchorLockAndInventory(page,active,rival,lifeguard,'Ahri',['Caitlyn','Sivir','Rakan','Tristana','Sejuani']);
    await page.close();
    assert.deepEqual(errors,[]);
    console.log(`${width} × 844 · Hero augment lock and current inventory fixture passed · zero console errors`);
  }
}

async function replayNoItemHolder() {
  const original=academy.guides.find(guide=>guide.title==='Ahri Morgana');
  const guide={...original,earlyComp:[],finalComp:original.finalComp.map(unit=>
    unit.apiName===original.mainChampion.apiName?unit:{...unit,items:[]})};
  const respond=liveFixture({guides:[guide],allowOtherUnits:true});
  for(const width of [390,1440]){
    const page=await newPage(width);
    await routeFixture(page,async url=>{
      const response=await respond(url);
      if(url.pathname.endsWith('_items')&&url.searchParams.get('unit')==='DA_18_Morgana'){
        const data=await response.json();
        data.builds[0].buildNames='DA_GuinsoosRageblade|DA_HandOfJustice|DA_JeweledGauntlet';
      }
      return response;
    });
    await page.goto(origin);
    await checkNoItemHolder(page,guide);
    await page.close();
    assert.deepEqual(errors,[]);
    console.log(`${width} × 844 · No-item MetaTFT match, carry judgment, and scrollable Assign picker passed · zero console errors`);
  }
}

async function replayHolderAssignment() {
  const original=academy.guides.find(guide=>guide.title==='Ahri Morgana');
  const guide={...original,altBuilds:[],earlyComp:[],finalComp:original.finalComp.map(unit=>unit.apiName==='DA_18_Ahri'
    ?{...unit,items:['DA_BlueBuff','DA_Deathblade','DA_IonicSpark']}:unit)};
  const fixture=liveFixture({guides:[guide],allowOtherUnits:true});
  const lich='Academy_DA_Artifact_LichBane';
  for(const width of [390,1440]){
    const page=await newPage(width);
    await routeFixture(page,async url=>{
      const response=await fixture(url);
      if(!url.pathname.endsWith('/unit_detail_items')||url.searchParams.get('unit')!=='DA_18_Ahri')return response;
      const data=await response.json();
      data.builds[0].buildNames='DA_Artifact_LichBane|DA_BlueBuff|DA_JeweledGauntlet';
      return {...response,json:async()=>data};
    });
    await page.addInitScript(({guide,origin})=>{
      if(location.origin!==origin)return;
      localStorage.setItem('carousel-tracker-v1',JSON.stringify({
        activeComp:{id:guide.id,title:guide.title,guide,patch:'18.3b'},
        queue:[{item:'BlueBuff',champion:'Ahri',done:true},{item:'Deathblade',champion:'Ahri'},
          {item:'IonicSpark',champion:'Ahri'}],owned:{ChainVest:1},pins:[]
      }));
    },{guide,origin});
    await page.goto(origin);
    await page.locator('#academy-status').getByText(/^Live · Patch /).waitFor();
    const getQueue=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')).queue);
    const board=page.locator('#position-board .unit-cell').filter({has:page.getByRole('button',{name:'Open Ahri item builds',exact:true})});
    const chooseAhri=async item=>{
      await page.locator(`#board-extras [title="Assign ${item} to a champion"]`).click();
      const dialog=page.locator('#assign-holder[open]');
      await dialog.getByRole('button',{name:'Item holder',exact:true}).click();
      const options=dialog.locator('.icon-select-option');
      assert.equal(await options.first().getAttribute('data-option-value'),'Ahri');
      await options.first().click();
      return dialog;
    };
    await receiveItem(page,'Lich Bane',lich);
    await page.locator(`[data-holder-item="${lich}"]`).getByRole('heading',{name:/^Ahri can hold/}).waitFor();
    const assignment=await chooseAhri('Lich Bane');
    await assignment.getByText(/Switch to a MetaTFT .* build/).waitFor();
    await assignment.getByRole('button',{name:'Assign item',exact:true}).click();
    const equipped=items=>items.filter(row=>row.done&&row.champion==='Ahri').map(row=>row.item);
    const pending=items=>items.filter(row=>!row.done&&row.champion==='Ahri').map(row=>row.item);
    let queue=await getQueue();
    assert.deepEqual(new Set(equipped(queue)),new Set(['BlueBuff',lich]));
    assert.deepEqual(pending(queue),['JeweledGauntlet']);
    assert.equal(await board.locator('.board-item').count(),3);
    assert.match(await page.locator('#toast').innerText(),/Switched to a MetaTFT/);

    await page.getByRole('button',{name:'Mark as built: Jeweled Gauntlet',exact:true}).click();
    await receiveItem(page,'Quicksilver','Quicksilver');
    await page.locator('[data-holder-item="Quicksilver"]').getByRole('heading',{name:/^Try Ahri/}).waitFor();
    const full=await chooseAhri('Quicksilver');
    await full.getByText(/Lich Bane moves to unassigned items/).waitFor();
    await full.getByRole('button',{name:'Assign item',exact:true}).click();
    queue=await getQueue();
    assert.deepEqual(new Set(equipped(queue)),new Set(['BlueBuff','JeweledGauntlet','Quicksilver']));
    assert.equal(pending(queue).length,0);
    assert.equal(await board.locator('.board-item').count(),3);
    assert.equal(queue.find(row=>row.item===lich).done,true);
    assert.equal(queue.find(row=>row.item===lich).champion,'');
    assert.match(await page.locator('#toast').innerText(),/Lich Bane moved to unassigned items/);
    await page.locator('#undo').click();
    assert.deepEqual(new Set(equipped(await getQueue())),new Set(['BlueBuff','JeweledGauntlet',lich]));
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(`${width} × 844 · suggested holder first, best-fit queue switch, three slots, displacement, and Undo passed`);
  }
}

async function replayAnvilStrength() {
  const page=await newPage(390);
  const {assets,guide,patch,tiers,metadata}=anvilStrength;
  const fixture=liveFixture({academySet:19,academyPatch:patch,metaPatch:patch,
    assets,guides:[guide],guideApiReportsPatch:true,allowOtherUnits:true});
  let publishTiers;
  const pending=new Promise(resolve=>{publishTiers=resolve;});
  await routeFixture(page,async url=>{
    if(url.pathname==='/api/tierlist/items'){
      await pending;
      return {json:async()=>tiers};
    }
    if(url.pathname==='/tierlist/items/__data.json')return {json:async()=>metadata};
    return fixture(url);
  });
  await page.goto(origin);
  await page.locator('#academy-status').getByText(/^Live · Patch 19\.2b/).waitFor();
  await page.getByRole('button',{name:'Choose Renegade Reroll',exact:true}).click();
  await page.getByRole('button',{name:'Anvil choices',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Anvil choices',exact:true});
  await dialog.getByRole('button',{name:'Radiant',exact:true}).click();
  await dialog.getByText('Checking TFT Academy item tiers…',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'My offers',exact:true}).click();
  const search=dialog.getByRole('searchbox',{name:'Find an offered item',exact:true});
  for(const name of ['Radiant Gargoyle Stoneplate','Radiant Jeweled Gauntlet']){
    await search.fill(name);
    await search.press('Enter');
  }
  assert.equal(await dialog.locator('.recommended-offer').count(),0);
  publishTiers();
  const recommended=dialog.locator('.recommended-offer');
  await recommended.getByRole('button',{name:'Recommended: take Radiant Jeweled Gauntlet from anvil',exact:true}).waitFor();
  await recommended.getByText('TFT Academy · S tier',{exact:true}).waitFor();
  await recommended.getByText('Evelynn',{exact:true}).waitFor();
  const rows=dialog.locator('.anvil-row');
  assert.equal(await rows.count(),2);
  await rows.nth(1).getByText('TFT Academy · B tier',{exact:true}).waitFor();
  await rows.nth(1).getByText('Gragas',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Radiant offers reranked after the live Academy tiers arrived, with Evelynn’s Jeweled Gauntlet first.');
}

async function replayLiveCache() {
  const page = await newPage(390);
  const options = {academySet:19,academyPatch:'19.1c',metaPatch:'19.2',omitAcademyPatch:true,
    guideApiReportsPatch:true,guides:set19Openers.guides,assets:set19Openers,allowOtherUnits:true};
  let respond = liveFixture({...options,guides:[]});
  await routeFixture(page,url=>respond(url));
  const emblem = 'DA_Pentakill19_Emblem';
  await page.route('https://api-hc.metatft.com/tft-explorer-api/unit_items?*',route=>{
    const {searchParams} = new URL(route.request().url());
    assert.equal(searchParams.get('patch'),'19.2');
    assert.equal(searchParams.has('b_patch'),false);
    return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{data:[
      {unit_items:`DA_Locke19&${emblem}`,placement_count:[100,0,0,0,0,0,0,0]}
    ]}});
  });
  const warning = page.locator('#live-data-warning'), status = page.locator('#academy-status');
  await page.goto(origin);
  await warning.getByText('Live data is unavailable. Showing saved Patch 18.3b data.',{exact:true}).waitFor();

  respond = liveFixture(options);
  const mixed = 'Academy Patch 19.1c · MetaTFT Patch 19.2';
  await page.locator('#refresh-live-data').click();
  await status.getByText(`Live · ${mixed}`).waitFor();
  assert.equal(await warning.isVisible(),false);
  await page.locator('#emblem-explore').click();
  await page.locator(`[data-explore-emblem="${emblem}"]`).click();
  await page.locator('#emblem-results').getByText(`Live · ${mixed} · ranked by tier`,{exact:true}).waitFor();
  await page.locator('#emblem-meta-results .emblem-holder strong').getByText('Locke',{exact:true}).waitFor();

  const formattedDate = await page.evaluate(key=>{
    const saved = JSON.parse(localStorage.getItem(key));
    saved.fetchedAt = '2026-12-15T15:14:00Z';
    localStorage.setItem(key,JSON.stringify(saved));
    return new Date(saved.fetchedAt).toLocaleString(undefined,{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'});
  },LIVE_CACHE_KEY);
  await page.reload();
  await status.getByText(`Live · ${mixed}`).waitFor();
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).fetchedAt,LIVE_CACHE_KEY),'2026-12-15T15:14:00Z');

  respond = liveFixture({...options,guides:[]});
  await page.reload();
  const savedMessage = `Live data unavailable — showing saved data from ${formattedDate} (${mixed})`;
  await warning.getByText(savedMessage,{exact:true}).waitFor();
  assert.equal(await status.innerText(),`Saved · ${mixed}`);
  assert.equal(await page.locator('#academy-source-guides li').count(),set19Openers.guides.length);
  await Promise.all([
    page.waitForEvent('domcontentloaded'),
    page.getByRole('button',{name:'New game',exact:true}).click()
  ]);
  await warning.getByText(savedMessage,{exact:true}).waitFor();
  await page.close();
  assert.deepEqual(errors,[]);
  console.log('Live cache, timestamped outage banner, New game fallback and mixed-patch emblem explorer passed');
}

async function replayLive() {
  for (const width of [390,1440]) {
    const page = await newPage(width,process.env.TFT_BROWSER_IGNORE_HTTPS_ERRORS==='1');
    const academyResponses = new Map();
    const metaItems = [];
    page.on('response',response=>{
      if (!response.ok()) return;
      const {hostname,pathname,search} = new URL(response.url());
      if (hostname==='tftacademy.com') academyResponses.set(pathname+search,response);
      if (hostname==='api-hc.metatft.com' && pathname.endsWith('/unit_detail_items')) metaItems.push(response);
    });
    await page.goto(liveOrigin);
    const status = page.locator('#academy-status');
    const warning = page.locator('#live-data-warning');
    await status.getByText(/^(Live|Saved) · /).waitFor({timeout:25000});
    const livePatch = /^Live · (?:.* · MetaTFT )?Patch (\S+)/.exec(await status.innerText());
    assert.ok(livePatch,await warning.getAttribute('title'));
    assert.equal(await warning.isVisible(),false);

    const guideResponse = academyResponses.get('/api/tierlist/comps');
    assert.ok(guideResponse,'Missing live Academy comp list');
    const publicGuides = (await guideResponse.json()).guides.filter(g=>g.isPublic && Array.isArray(g.finalComp));
    const set = Math.max(...publicGuides.map(g=>Number(g.set)));
    const guides = publicGuides.filter(g=>Number(g.set)===set);
    const stats = (await Promise.all(metaItems.map(response=>response.json())))
      .find(data=>data.tft_set==='TFTSet'+set && (data.resolved_patch || data.build_games?.length));
    assert.ok(stats,'Missing live MetaTFT patch metadata for Set '+set);
    const version = stats.resolved_patch || stats.build_games[0];
    const patch = version.patch+(version.b_patch_version||'');
    assert.equal(livePatch[1],patch);
    const summary = await page.locator('.academy-reference > summary').innerText();
    assert.ok(summary.startsWith(`Live Academy tier list · Set ${set} · `) && summary.endsWith(`Patch ${patch}`),summary);
    const listed = await page.locator('#academy-source-guides li').evaluateAll(rows=>rows.map(row=>[
      row.querySelector('a').textContent,row.querySelector('a').getAttribute('href'),
      row.querySelector('.academy-tier').textContent
    ]));
    assert.deepEqual(listed.sort(),guides.map(guide=>[
      guide.title,'https://tftacademy.com/tierlist/comps/'+encodeURIComponent(guide.compSlug||''),guide.tier
    ]).sort());
    await checkListedCompIcons(page,guides,academy);

    const championResponse = academyResponses.get(`/api/assets/champions?set=${set}`);
    assert.ok(championResponse,'Missing live Academy champions for Set '+set);
    const {champions} = await championResponse.json();
    const {items} = await academyResponses.get(`/api/assets/items?set=${set}`).json();
    const {augments} = await academyResponses.get(`/api/assets/augments?set=${set}`).json();
    const {traits} = await academyResponses.get(`/api/assets/traits?set=${set}`).json();
    const assets = {champions,items,augments,traits};
    const hexByUnit = new Map(champions.filter(unit=>unit.hexIndex && unit.traits?.length &&
      unit.apiName!=='TFT16_AnnieTibbers').map(unit=>[unit.apiName,unit.hexIndex.toUpperCase().padStart(3,'0').slice(0,3)]));
    const canImport = g => g.finalComp.some(unit=>unit.items?.length) &&
      g.finalComp.filter(unit=>hexByUnit.has(unit.apiName)).length>=2;
    const renekton = guides.find(guide=>guide.title==='Lifeguard on Duty Renekton' && guide.style==='2-Cost Reroll');
    if (set===19) assert.ok(renekton && canImport(renekton),'Missing the live Renekton reroll guide');
    const guide = renekton || guides.find(g=>g.tier!=='X' && canImport(g));
    assert.ok(guide,'Missing a live Academy guide with a team code and items');
    const importGuide = async guide => {
      const hex = guide.finalComp.map(unit=>hexByUnit.get(unit.apiName)).filter(Boolean).slice(0,10);
      const teamCode = '02'+[...hex,...Array(10-hex.length).fill('000')].join('')+'TFTSet'+set;
      await pasteTeamCode(page,teamCode);
      await page.waitForFunction(()=>{
        const feedback = document.getElementById('comp-feedback').textContent;
        return feedback && !feedback.startsWith('Checking');
      },null,{timeout:25000});
      assert.match(await page.locator('#comp-feedback').innerText(),/^[1-9]\d* targets/,
        (await warning.getAttribute('title'))||undefined);
      assert.equal(await page.locator('#team-code-dialog[open]').count(),0);
      assert.equal(await page.locator('#app-title .comp-name').innerText(),guide.title);
      return teamCode;
    };
    const teamCode = await importGuide(guide);
    await checkSelectedCompIcon(page,guide,academy);
    await checkAcademyBuildPanel(page,guide,assets);
    const plan = await page.evaluate(()=>JSON.parse(localStorage.getItem('carousel-tracker-v1')));
    assert.equal(plan.activeComp.code,teamCode);
    assert.equal(plan.activeComp.patch,patch);
    assert.ok(plan.queue.length>0);
    await checkOwnedItemsBoard(page,width);
    console.log(`${width} × 844 · Mark as built, Restore, and owned items board passed with live sources`);
    await checkNextItemBadge(page,plan);
    if (renekton) {
      const pick = await checkBoardTransformVeto(page);
      console.log(`${width} × 844 · Live Renekton reroll offers · Recombobulator and Pandora's Box vetoed · ${pick}`);
    }

    if (set===19 && champions.some(unit=>unit.apiName==='DA_19_Ahri')) {
      await page.locator('#queue [data-champion-builds]').first().click();
      await selectReferenceChampion(page,'Ahri');
      const summary = page.locator('#reference-data-summary');
      await summary.getByText(/^[1-9]\d* builds · live$/).waitFor({timeout:25000});
      const count = Number.parseInt(await summary.innerText(),10);
      const date = await page.locator('#reference-date').textContent();
      assert.ok(date.endsWith(`Patch ${patch}`),date);
      const tiers = await page.locator('#reference-results .build-tier').allTextContents();
      assert.equal(tiers.length,count);
      await checkTierGroups(page.locator('#reference-results'),tiers);
      assert.ok(tiers.includes('B'),'Expected at least one live B-tier Ahri build');
      await checkUnitPageLinks(page,'Ahri','https://www.metatft.com/units/19_Ahri?set=TFTSet19');
      console.log(`${width} × 844 · Ahri · ${count} live builds · Patch ${patch} · MetaTFT link replay passed`);
    }
    const taric = champions.find(unit=>unit.name==='Taric');
    if (set===19 && taric) {
      const taricResponse = response => new URL(response.url()).searchParams.get('unit')===taric.apiName;
      const response = metaItems.find(taricResponse) || page.waitForResponse(response=>{
        const {hostname,pathname}=new URL(response.url());
        return response.ok()&&hostname==='api-hc.metatft.com'&&pathname.endsWith('/unit_detail_items')&&taricResponse(response);
      },{timeout:25000});
      await page.locator('#queue [data-champion-builds]').first().click();
      await selectReferenceChampion(page,'Taric');
      const {builds} = await (await response).json();
      if (!builds.length) await checkTaricEmptyReference(page);
      else await page.locator('#reference-data-summary').getByText(/^\d+ builds · live$/).waitFor({timeout:25000});
      const pageId = taric.apiName==='DA_19_Taric' ? '19_Taric' : 'Taric19';
      await checkUnitPageLinks(page,'Taric',`https://www.metatft.com/units/${pageId}?set=TFTSet19`);
      assert.equal(await page.getByRole('button',{name:'Refresh live data',exact:true}).isEnabled(),true);
      console.log(`${width} × 844 · Taric · ${builds.length} builds returned by MetaTFT · link replay passed · refresh enabled`);
    }
    const champion = champions.find(unit=>unit.cost>0 && hexByUnit.has(unit.apiName) && !['Renekton','Ashe'].includes(unit.name));
    assert.ok(champion,'Missing a playable champion for the New game check');
    await checkNewGame(page,patch,champion);
    if (set===19 && guides.some(guide=>guide.title==='AD Juggs (Vayne)')) await checkLiveHolderAdvice(page,width);

    const heroGuide = guides.find(g=>g.mainAugment?.apiName===lifeguard.apiName);
    const vayne = guides.find(g=>g.title==='Vayne Graves');
    if (heroGuide && vayne) {
      const stoneplate = heroGuide.finalComp.find(unit=>unit.items.includes('DA_GargoyleStoneplate'));
      const holder = champions.find(unit=>unit.apiName===stoneplate?.apiName)?.name;
      assert.ok(holder,'Missing the live Gargoyle Stoneplate holder');
      const completed = [
        ['GuinsoosRageblade','Vayne'],['RunaansHurricane','Vayne'],['LastWhisper','Vayne'],
        ['FrozenHeart','Zac'],['RedBuff','Zac'],
        ['SteraksGage','Graves'],['UnstableConcoction','Graves'],['PowerGauntlet','Graves']
      ];
      await page.evaluate(plan=>localStorage.setItem('carousel-tracker-v1',JSON.stringify(plan)),
        anchorInventoryState(heroGuide,completed,holder,lifeguard,patch));
      await page.reload();
      await checkAnchorLockAndInventory(page,heroGuide,vayne,lifeguard,holder,['Vayne','Graves','Yorick','Gnar','Pyke']);
      console.log(`${width} × 844 · Live Renekton lock over Vayne Graves and current inventory passed`);
    }
    const fullBuild = guides.find(guide=>guide.title==='Beach Beats') || vayne || guides.find(g=>canImport(g) && g.earlyComp?.length &&
      (g.levelUpUnits?.length || g.maxCap?.length) && g.altBuilds?.length);
    assert.ok(fullBuild,'Missing a live guide with early units, flex units, and alt builds');
    await importGuide(fullBuild);
    await checkAcademyBuildPanel(page,fullBuild,assets);
    console.log(`${width} × 844 · ${fullBuild.title} · eight Academy augments in order, augment types, early units, flex units, and alt builds passed`);
    await page.close();
    const luckyKayle=guides.find(guide=>guide.title==='Lucky Kayle');
    if(set===19)assert.ok(luckyKayle,'Missing the live Lucky Kayle guide');
    if(luckyKayle){
      const holderPage=await newPage(width,process.env.TFT_BROWSER_IGNORE_HTTPS_ERRORS==='1');
      await holderPage.goto(liveOrigin);
      await checkLuckyKayleHolder(holderPage,luckyKayle,champions);
      await holderPage.close();
    }
    assert.deepEqual(errors,[]);
    console.log(`${width} × 844 · Live Set ${set} Patch ${patch} · ${guides.length} Academy comps matched · ${guide.title} imported with Ctrl+V · next item, queue complete, menu cleanup, and New game passed · zero console errors`);
  }
}

try {
  await replayLiveCache();
  await replayCompIcons();
  await replayAnchorInventory();
  await replayBestHolder();
  await replayManualGoals();
  await replayNoItemHolder();
  await replayHolderAssignment();
  await replayAnvilStrength();
  if (process.argv.includes('--live')) await replayLive();
  else {
    await replayInlinePivotLink();
    await replayEmptyChampionBuilds();
    await replaySet19Openers();
    await replaySeraphineReminder();
    await replayFixtures();
    await replayAugmentFixtures();
  }
} catch (error) {
  if(errors.length)console.error(errors);
  throw error;
} finally {
  await browser.close();
}
