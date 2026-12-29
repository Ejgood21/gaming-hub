'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const createModel = require('../src/model');
const {fetchAcademyItemTiers} = require('../src/snapshots');
const core = require('../data/core-items.json');
const fixture = require('../test-support/p147-anvils');

function setup(){
  const model=createModel({academy:fixture.assets,core,meta:{units:[]}});
  const plan={queue:[],owned:{},pins:[]};
  model.CompFinder.choose(plan,fixture.guide.id);
  const offers=(ids,tiers)=>model.DecisionPlanner.anvil(plan,'radiants',tiers).filter(row=>ids.includes(row.item.apiName));
  return {...model,offers};
}

function fetchFixture(metadata=fixture.metadata,tiers=fixture.tiers){
  return async url=>{
    const path=new URL(url).pathname;
    assert.ok(['/api/tierlist/items','/tierlist/items/__data.json'].includes(path));
    return {ok:true,json:async()=>path.startsWith('/api/')?tiers:metadata};
  };
}

test('Academy item strength uses the latest published lists for the active set and patch',async()=>{
  const {Academy}=setup();
  const lists=await fetchAcademyItemTiers(Academy,{fetchJSON:fetchFixture()});
  assert.equal(lists.get('radiants').get(fixture.jeweled),'S');
  assert.equal(lists.get('radiants').get(fixture.stoneplate),'B');
  assert.equal(lists.get('ornns').get(fixture.lichBane),'A');
  const wrongPatch={...fixture.metadata,nodes:[{data:[{patch:1},'19.1']},fixture.metadata.nodes[1]]};
  await assert.rejects(fetchAcademyItemTiers(Academy,{fetchJSON:fetchFixture(wrongPatch)}),/different patch/);
  await assert.rejects(fetchAcademyItemTiers(Academy,{fetchJSON:fetchFixture(fixture.metadata,{
    items_tierlists:fixture.tiers.items_tierlists.map(row=>({...row,set:18}))
  })}),/published update/);
});

test('Renegade Reroll prefers the Radiant Jeweled Gauntlet on Evelynn to Stoneplate on Gragas',async()=>{
  const {Academy,offers}=setup();
  const items=[fixture.jeweled,fixture.stoneplate];
  const lists=await fetchAcademyItemTiers(Academy,{fetchJSON:fetchFixture()});
  const rows=offers(items,lists.get('radiants'));
  assert.deepEqual(rows.map(row=>[row.item.apiName,row.champion,row.fitScore,row.tier]),[
    [fixture.jeweled,'Evelynn',55,'S'],
    [fixture.stoneplate,'Gragas',55,'B']
  ]);
  assert.equal(offers(items)[0].item.apiName,fixture.jeweled,'carry importance breaks the same-fit tie without tiers');
});

test('an A-tier exact target beats a D-tier exact target even when the latter is on the main carry',()=>{
  const {offers}=setup();
  const rows=offers([fixture.jeweled,fixture.justice],new Map([[fixture.jeweled,'A'],[fixture.justice,'D']]));
  assert.deepEqual(rows.map(row=>[row.item.apiName,row.champion,row.fitScore]),[
    [fixture.jeweled,'Evelynn',55],
    [fixture.justice,'Qiyana',55]
  ]);
});

test('an exact main-carry target outranks a globally strong item without a holder',()=>{
  const {offers}=setup();
  const rows=offers([fixture.justice,fixture.warmogs],new Map([[fixture.justice,'D'],[fixture.warmogs,'S']]));
  assert.deepEqual(rows.map(row=>[row.item.apiName,row.champion,row.fitScore]),[
    [fixture.justice,'Qiyana',55],
    [fixture.warmogs,'',0]
  ]);
});
