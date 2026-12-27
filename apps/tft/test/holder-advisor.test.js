'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const createModel = require('../src/model');
const academy = require('../data/academy-18.3b.json');
const core = require('../data/core-items.json');

const ahri='DA_18_Ahri', morgana='DA_18_Morgana', caitlyn='DA_18_Caitlyn', taric='DA_Taric18';
const brawler='DA_18_EmblemBrawler', coven='DA_18_EmblemCoven', placeholder='TFT_Emblem_CHANGEME';
const build=(item,tier='S',games=100,score=.5)=>({
  items:[item,'DA_HandOfJustice','DA_JeweledGauntlet'], tier, avg:3.5, games, score
});
const unit=(apiName,items=[])=>({apiName,items,stars:2});
const guide=(id,tier,finalComp)=>({id,title:id,tier,set:18,finalComp,mainChampion:finalComp[0]});
const goal=guide('Goal','A',[unit(ahri,['DA_Deathblade']),unit(morgana)]);
const high=guide('Higher fit','A',[unit(caitlyn,['DA_InfinityEdge'])]);
const less=guide('Lower fit','A',[unit(taric,['DA_WarmogsArmor'])]);

function setup(goalGuide=goal,others=[high,less]) {
  const {Academy,MetaBuilds,CompFinder,HolderAdvisor}=createModel({
    academy,core,meta:{units:[]},requireLive:true
  });
  const emblem=academy.items.find(i=>i.apiName===brawler);
  Academy.useSnapshot({...academy,guides:[goalGuide,...others],
    champions:academy.champions.filter(c=>[ahri,morgana,caitlyn,taric].includes(c.apiName)),
    items:[...academy.items,{...emblem,apiName:placeholder,name:'Generic Emblem'}]});
  Academy.live=true;
  const cache=(unit,builds,source='live')=>MetaBuilds.cache({
    unit,builds,set:'TFTSet18',patch:academy.patch,updated:Date.now(),fetchedAt:Date.now()
  },source);
  const plan={queue:[],pins:[],owned:{SparringGloves:1}};
  CompFinder.choose(plan,goalGuide.id);
  const request=units=>{assert.ok(units.length);return 'checking';};
  const find=(api,emblem=false,ranked=CompFinder.ranked(plan))=>
    HolderAdvisor.find(Academy.itemMap.get(api),emblem,goalGuide,ranked,request);
  return {Academy,CompFinder,HolderAdvisor,cache,find,plan};
}

test('an emblem consults comp tier and owned-item fit before holder tier and games',()=>{
  const {cache,find}=setup();
  cache(ahri,[build(brawler,'S',900)]);
  cache(morgana,[build(brawler,'S',2000)]);
  cache(caitlyn,[build(brawler,'A',100)]);
  cache(taric,[build(brawler,'S',400)]);
  const rows=[
    {guide:less,itemScore:0,componentScore:1},
    {guide:goal,itemScore:0,componentScore:2},
    {guide:high,itemScore:24,componentScore:0}
  ];
  assert.equal(find(brawler,true,[rows[1]]).match.unit,ahri);
  assert.equal(find(brawler,true,rows).guide.id,high.id);
  rows[0].guide={...less,tier:'S'};
  assert.equal(find(brawler,true,rows).guide.id,less.id);
  rows[0].guide=less;
  rows[0].itemScore=23;
  assert.equal(find(brawler,true,rows).match.unit,taric);
});

test('a holder in a C-tier comp is available as a manual emblem pivot',()=>{
  const lower={...less,tier:'C'};
  const {cache,find,plan,CompFinder}=setup(goal,[high,lower]);
  cache(ahri,[]);
  cache(morgana,[]);
  cache(caitlyn,[]);
  cache(taric,[build(brawler,'B')]);
  assert.ok(CompFinder.ranked(plan).every(row=>row.guide.id!==lower.id));
  const result=find(brawler,true);
  assert.equal(result.guide.id,lower.id);
  assert.equal(result.match.build.tier,'B');
  assert.equal(result.manualOnly,true);
});

test('off-plan holder stats come from guide-itemed units in the goal',()=>{
  const {Academy,HolderAdvisor,cache,find,plan}=setup();
  cache(ahri,[build('DA_RedBuff','A'),build('DA_BlueBuff','B')]);
  cache(morgana,[build('DA_RedBuff','S',1002),build('DA_BlueBuff')]);
  cache(caitlyn,[build('DA_RedBuff'),build('DA_BlueBuff','A')]);
  cache(taric,[build('DA_BlueBuff'),build('DA_Quicksilver','B')]);
  const redBuff=Academy.itemMap.get('DA_RedBuff');
  plan.queue.push({uid:'off-plan',item:redBuff,done:true});
  assert.deepEqual([...HolderAdvisor.items(plan,goal,[])],[[redBuff,false]]);
  assert.equal(find('DA_RedBuff').match.unit,ahri);
  assert.equal(find('DA_BlueBuff').match.unit,ahri);
  assert.equal(find('DA_BlueBuff').match.build.tier,'B');
  assert.deepEqual(find('DA_Quicksilver'),{status:'judgment',guide:goal,unit:ahri});
});

test('a no-item unit’s global build cannot replace the carry judgment or require a lookup',()=>{
  const {cache,find}=setup();
  cache(ahri,[]);
  const judgment={status:'judgment',guide:goal,unit:ahri};
  assert.deepEqual(find('DA_GuinsoosRageblade'),judgment);
  cache(morgana,[build('DA_GuinsoosRageblade','S',1002)]);
  cache(ahri,[build('DA_GuinsoosRageblade')],'saved');
  assert.equal(find('DA_GuinsoosRageblade').status,'checking');
  cache(ahri,[]);
  assert.deepEqual(find('DA_GuinsoosRageblade'),{status:'judgment',guide:goal,unit:ahri});
});

test('an itemed early-board unit is eligible and a missing carry can yield no holder',()=>{
  const earlyGoal={...goal,earlyComp:[unit(caitlyn,['DA_InfinityEdge'])],mainChampion:{apiName:'unknown'}};
  const {cache,find}=setup(earlyGoal);
  cache(ahri,[]);
  cache(caitlyn,[build('DA_GuinsoosRageblade')]);
  assert.equal(find('DA_GuinsoosRageblade').match.unit,caitlyn);
  assert.deepEqual(find('DA_RedBuff'),{status:'no-holder',guide:earlyGoal});
});

test('stale and incomplete scans cannot make a no-use claim, and placeholders never match',()=>{
  const {cache,find}=setup();
  cache(ahri,[build(placeholder)],'saved');
  cache(morgana,[]);
  cache(caitlyn,[build(placeholder)]);
  cache(taric,[]);
  assert.equal(find(coven,true).status,'checking');
  cache(ahri,[{...build(placeholder),items:[placeholder,coven,'DA_HandOfJustice']}]);
  assert.equal(find(coven,true).status,'none');
  cache(caitlyn,[build(coven,'B')]);
  assert.equal(find(coven,true).match.build.tier,'B');
  cache(taric,[build(coven,'A')]);
  assert.equal(find(coven,true).match.unit,taric);
  cache(caitlyn,[{...build(coven,'B'),items:[coven,'unmapped','DA_HandOfJustice']}]);
  assert.equal(find(coven,true).match.unit,taric);
  cache(taric,[]);
  assert.equal(find(coven,true).status,'unavailable');
});

test('saved automatic goals clear while explicit goals and tracked items persist',()=>{
  const {OfflineTracker}=createModel({academy,core,meta:{units:[]}});
  const activeComp={id:goal.id,title:goal.title,guide:goal};
  const saved={activeComp:{...activeComp,automatic:true},owned:{BFSword:1},queue:[{item:'BlueBuff',done:true}]};
  const restored=OfflineTracker.cleanState(saved);
  assert.equal(restored.activeComp,null);
  assert.equal(restored.owned.BFSword,1);
  assert.equal(restored.queue[0].item,'BlueBuff');
  assert.equal(restored.queue[0].done,true);
  assert.equal(OfflineTracker.cleanState({...saved,activeComp}).activeComp.id,goal.id);
});
