'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const {runInNewContext} = require('node:vm');
const createModel = require('../src/model');
const academy = require('../data/academy-18.3b.json');
const meta = require('../data/metatft-18.3b.json');
const core = require('../data/core-items.json');
const {apFast9} = require('../test-support/p16-comps');
const rankReplay = require('../test-support/p113-live-rank.json');

const caps = 'DA_DeadlierCaps';
const tears = 'DA_FlowingTears';
const kingslayer = 'DA_Kingslayer';
const mobility = 'DA_UpwardMobility';
const implants = 'DA_CyberneticImplants_Gold';

function setup(ids) {
  const guide = {...apFast9, augments:[{apiName:mobility}]};
  const model = createModel({academy:{...academy, patch:'18.7', guides:[guide]}, meta, core});
  const plan = {queue:[{uid:'blue', item:'BlueBuff'}], owned:{}, pins:[], activeComp:{guide},
    augmentOffers:{...model.AugmentAdvisor.newOffers(0), ids:[...ids]}};
  return {plan, ...model};
}

const verdicts = result => result.rows.map(row=>row.verdict);

function renderedOffers({plan, Academy, AugmentAdvisor, CompFinder}) {
  const node = () => ({dataset:{},addEventListener(){}});
  const children = new Map();
  const get = id => {
    if(!children.has(id))children.set(id,node());
    return children.get(id);
  };
  const dialog = {open:true,setAttribute(){},querySelector:get};
  const document = {
    createElement: tag=>tag==='dialog'?dialog:node(),
    querySelector: ()=>({append(){},after(){},insertAdjacentHTML(){}}),
    body:{append(){}},getElementById:get,addEventListener(){}
  };
  const source = readFileSync(join(__dirname,'../src/ui/augment.js'),'utf8');
  runInNewContext(`${source}\nAugmentUI.refresh();`, {
    document,state:plan,Academy,AugmentAdvisor,CompFinder,render(){},augmentIcon:()=>'',
    IconUI:{compLabel:guide=>`<span>${guide.title}</span>`},
    esc:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
  });
  const banner = get('augment-verdict').textContent;
  const offers = get('augment-offers').innerHTML;
  assert.doesNotMatch(offers, /augment-fit-label|augment-rarity|<details[^>]*\bopen\b/);
  const cards = [...offers.matchAll(/data-verdict="(\w+)"[^>]*>\s*<div class="augment-offer-heading">.*?<strong class="augment-verdict-line">([^<]+)<\/strong><\/div>\s*<p class="augment-phrase">(.*?)<\/p>/g)]
    .map(([,verdict,line,phrase])=>[verdict,line,phrase.replace(/<[^>]+>/g,'')]);
  return {banner,cards};
}

test('the reported 2-1 offers show named verdicts on the cards and a named pick in the banner', () => {
  const model = createModel({academy:{...academy,...rankReplay},meta,core});
  const {AugmentAdvisor,CompFinder} = model;
  const plan = {queue:[{uid:'crownguard',item:'Crownguard',done:true}],owned:{TearOfTheGoddess:1},pins:[],
    augmentOffers:AugmentAdvisor.newOffers(0)};
  CompFinder.choose(plan, rankReplay.guides.find(guide=>guide.title==='Yi Rengar').id);
  for(const [slot,id] of ['DA_BuriedTreasuresIII','DA_JeweledLotus_I','DA_PandorasItemsI'].entries()) {
    assert.equal(AugmentAdvisor.enter(plan,slot,id),true);
  }
  assert.equal(AugmentAdvisor.compare(plan).rows[1].offRound,true);
  assert.deepEqual(renderedOffers({plan,...model}), {
    banner:'Take Buried Treasures III',
    cards:[
      ['take','Take Buried Treasures III','Fits several comps'],
      ['avoid','Do not take Jeweled Lotus I','Wrong round — Academy lists it for 3-2 and 4-2'],
      ['decent',"Decent: Pandora's Items",'Can help Yi Rengar']
    ]
  });
});

test('a same-rarity Academy alternative produces a named blue reroll card', () => {
  assert.deepEqual(renderedOffers(setup([caps,tears,kingslayer])), {
    banner:'Reroll Deadlier Caps if available',
    cards:[
      ['reroll','Reroll: Deadlier Caps','Reroll this one'],
      ['decent','Decent: Flowing Tears','Can help AP Fast 9'],
      ['avoid','Do not take Kingslayer','No clear fit']
    ]
  });
});

test('augment verdicts distinguish the pick, decent fit, eligible rerolls and unsupported offers', () => {
  const {plan, AugmentAdvisor} = setup([caps,tears,kingslayer]);
  const before = AugmentAdvisor.compare(plan);
  assert.deepEqual(verdicts(before), ['reroll','decent','avoid']);
  assert.equal(before.message, 'Reroll Deadlier Caps if available');
  assert.equal(before.rerolls[0].reason,'Same-rarity option · Upward Mobility');

  plan.augmentOffers.ids[0] = mobility;
  const after = AugmentAdvisor.compare(plan);
  assert.deepEqual(verdicts(after), ['take','decent','avoid']);
  assert.equal(after.message, 'Take Upward Mobility');

  plan.augmentOffers.round = 1;
  plan.augmentOffers.ids[0] = caps;
  const invalid = AugmentAdvisor.compare(plan).rows[0];
  assert.equal(invalid.verdict, 'avoid');
  assert.equal(invalid.phrase, 'Wrong round — Academy lists it for 2-1');
});

test('a different selected comp overrides a contextual take for an exclusive Academy offer', () => {
  const {Academy, plan, AugmentAdvisor} = setup([mobility,tears,kingslayer]);
  const [endorsing] = Academy.snapshot.guides;
  const selected = {...endorsing,id:'other',title:'Other Fast 9',augments:[]};
  plan.activeComp = {id:selected.id,guide:selected};
  Academy.useSnapshot({...Academy.snapshot,guides:[endorsing,selected]});

  const comparison = AugmentAdvisor.compare(plan);
  assert.equal(comparison.rows[0].contextual,true);
  assert.equal(comparison.rows[0].phrase,'Only fits AP Fast 9');
  assert.deepEqual(verdicts(comparison),['avoid','take','avoid']);
  assert.equal(comparison.message,'Take Flowing Tears');

  const another = {...endorsing,id:'third',title:'Another Comp'};
  Academy.useSnapshot({...Academy.snapshot,guides:[endorsing,selected,another]});
  assert.deepEqual(verdicts(AugmentAdvisor.compare(plan)),['take','decent','avoid']);
});

test('Cybernetic Implants warns a saved AP Lillia comp even with Academy and component support', () => {
  const {Academy, AugmentAdvisor, CompFinder, plan} = setup(['','','']);
  const guide = {id:'d0xbb8d9x2i5knh',title:'Dancin N Prancin Lillia',set:19,
    mainChampion:{apiName:'DA_Lillia19'},
    finalComp:[{apiName:'DA_Lillia19',items:['DA_Bloodthirster','DA_TitansResolve','DA_ArchangelsStaff']}],
    augments:[{apiName:implants},{apiName:'DA_StandUnited'}]};
  const others = academy.guides.filter(guide=>['Yi Rengar','Ashe Fast 9','Inferno Fast 9'].includes(guide.title.trim()))
    .map(guide=>({...guide,augments:[{apiName:implants}]}));
  assert.equal(others.length,3);
  Academy.useSnapshot({...Academy.snapshot,guides:[guide,...others]});
  plan.activeComp = {id:guide.id,guide,title:guide.title};
  plan.queue = [{item:'Bloodthirster'},{item:'ArchangelsStaff'}];
  assert.equal(AugmentAdvisor.enter(plan,0,implants),true);

  const early = AugmentAdvisor.compare(plan).rows[0];
  assert.equal(early.offRound,true);
  assert.match(early.reasons[0].text,/3-2 and 4-2/);
  assert.deepEqual(renderedOffers({plan,Academy,AugmentAdvisor,CompFinder}).cards,[
    ['avoid','Do not take Cybernetic Implants',"Attack Damage doesn't help this AP comp · Fits several comps"]
  ]);

  plan.augmentOffers.round = 1;
  assert.equal(AugmentAdvisor.enter(plan,1,'DA_StandUnited'),true);
  const result = AugmentAdvisor.compare(plan);
  assert.deepEqual(verdicts(result),['avoid','take']);
  assert.equal(result.message,'Take Stand United');
  assert.equal(result.rows[0].phrase,early.phrase);
});

test('an Ability Power augment cannot be the pick for Yi Rengar even when Academy lists it', () => {
  const {Academy, AugmentAdvisor, plan} = setup([caps,'','']);
  const guide = {...rankReplay.guides.find(guide=>guide.title==='Yi Rengar'),mainAugment:{apiName:caps}};
  plan.activeComp = {id:guide.id,guide};
  Academy.useSnapshot({...Academy.snapshot,guides:[guide]});

  const result = AugmentAdvisor.compare(plan);
  assert.equal(result.rows[0].verdict,'avoid');
  assert.equal(result.rows[0].phrase,"Ability Power doesn't help this AD comp");
  assert.equal(result.best,undefined);
});

test('broader Academy backing follows a reason about the selected comp', () => {
  const {Academy, AugmentAdvisor, plan} = setup([kingslayer,'','']);
  const others = academy.guides.slice(0,3).map(guide=>({...guide,augments:[{apiName:kingslayer}]}));
  Academy.useSnapshot({...Academy.snapshot,guides:[plan.activeComp.guide,...others]});
  const [row] = AugmentAdvisor.compare(plan).rows;
  assert.equal(row.verdict,'avoid');
  assert.equal(row.phrase,'No clear fit for this comp · Fits several comps');
});

test('taking a named grant receives an outstanding target without spending components', () => {
  const {AugmentAdvisor, plan} = setup(['DA_SoloPlate','','']);
  plan.queue = [{uid:'planned',item:'GargoyleStoneplate',champion:'Karma'}];
  plan.owned = {ChainVest:1,NegatronCloak:1};

  assert.equal(AugmentAdvisor.record(plan,0),true);
  assert.deepEqual(plan.queue,[{
    uid:'planned',item:'GargoyleStoneplate',champion:'Karma',done:true,received:true,used:{},usedSources:{}
  }]);
  assert.deepEqual(plan.owned,{ChainVest:1,NegatronCloak:1});
  assert.equal(plan.chosenAugments[0],'DA_SoloPlate');
  assert.equal(AugmentAdvisor.record(plan,0),false);
  assert.equal(plan.queue.length,1);
});

test('named grants recognize artifact and multi-item grants while skipping manual rewards', () => {
  const {AugmentAdvisor,CompFinder} = setup(['','','']);
  const grants = id=>AugmentAdvisor.itemGrants(CompFinder.augment(id)).map(({name,count})=>[name,count]);
  assert.deepEqual(grants('DA_SpeedyDoubleKill'),[["Guinsoo's Rageblade",1]]);
  assert.deepEqual(AugmentAdvisor.itemGrants(CompFinder.augment('DA_ShimmerscaleEssence')).map(({id,count})=>[id,count]),[
    ['Academy_DA_Artifact_MogulsMail',1],['Academy_DA_Artifact_GamblersBlade',1]
  ]);
  assert.deepEqual(grants('DA_TacticiansKitchen'),[["Tactician's Cape",1]]);
  assert.deepEqual(grants('DA_OneBuffTwoBuff'),[['Red Buff',1],['Blue Buff',1]]);
  for (const description of [
    'Gain a random Emblem.',
    'Gain 2 item components.',
    'Gain a Radiant Lucky Item Chest.',
    'Gain a component anvil.',
    'Gain a Tear of the Goddess.',
    'Champions holding Gargoyle Stoneplate gain Armor.'
  ]) assert.deepEqual(AugmentAdvisor.itemGrants({description}),[]);
});

test('anvil grants select the first known category and leave conditional rewards to the player', () => {
  const {AugmentAdvisor, CompFinder} = setup(['','','']);
  assert.equal(AugmentAdvisor.anvilType(CompFinder.augment('DA_PortableForge')),'ornns');
  assert.equal(AugmentAdvisor.anvilType(CompFinder.augment('DA_CaretakersFavor')),'components');
  const descriptions = [
    ['Gain an Artifact Anvil. After you open it, gain a Component Anvil.','ornns'],
    ['After 8 player combats, gain an Artifact anvil.','ornns'],
    ['Gain a random Emblem and a completed item anvil.','craftables'],
    ['Choose 1 of 5 Radiant Items. Gain a Magnetic Remover.','radiants'],
    ['Gain an emblem anvil.','emblems'],
    ['Flip a coin. If tails, gain 2 completed item anvils.',''],
    ['Gain a random Emblem.','']
  ];
  for(const [description,type] of descriptions) assert.equal(AugmentAdvisor.anvilType({description}),type);
});

test('reroll clears only its slot, persists across reload and records the replacement', () => {
  const {plan, AugmentAdvisor, OfflineTracker} = setup([caps,tears,kingslayer]);
  assert.equal(AugmentAdvisor.replace(plan,0), true);
  assert.deepEqual(plan.augmentOffers.ids, ['',tears,kingslayer]);
  assert.deepEqual(plan.augmentOffers.seen, [caps]);
  assert.deepEqual(plan.augmentOffers.awaiting, [true,false,false]);
  assert.equal(AugmentAdvisor.compare(plan).message, 'Enter the replacement offer');

  const saved = OfflineTracker.cleanState(plan);
  assert.deepEqual(saved.augmentOffers, plan.augmentOffers);
  assert.equal(AugmentAdvisor.available(saved).some(a=>a.ids.includes(caps)), false);
  assert.equal(AugmentAdvisor.enter(saved,0,caps), false);
  assert.equal(AugmentAdvisor.enter(saved,0,mobility), true);
  assert.deepEqual(saved.augmentOffers.awaiting, [false,false,false]);
  assert.equal(AugmentAdvisor.compare(saved).best.augment.apiName, mobility);
  assert.equal(AugmentAdvisor.record(saved,0), true);
  assert.equal(saved.chosenAugments[0], mobility);
  assert.deepEqual(saved.augmentOffers, AugmentAdvisor.newOffers(1));
});

test('a worse reroll excludes the old Academy choice from both search and reroll evidence', () => {
  const {plan, Academy, AugmentAdvisor} = setup([mobility,tears,kingslayer]);
  const original = Academy.snapshot.augments.find(a=>a.apiName===mobility);
  const alias = {...original, apiName:mobility+'Alias'};
  Academy.useSnapshot({...Academy.snapshot,augments:[...Academy.snapshot.augments,alias]});
  assert.deepEqual(verdicts(AugmentAdvisor.compare(plan)), ['take','decent','avoid']);

  AugmentAdvisor.replace(plan,0);
  assert.equal(AugmentAdvisor.enter(plan,0,alias.apiName), false);
  assert.equal(AugmentAdvisor.enter(plan,0,caps), true);
  const result = AugmentAdvisor.compare(plan);
  assert.deepEqual(verdicts(result), ['avoid','take','avoid']);
  assert.equal(result.message, 'Take Flowing Tears');
  assert.deepEqual(result.rerolls, []);
  assert.equal(AugmentAdvisor.record(plan,0), true);
  assert.equal(plan.chosenAugments[0], caps);
});
