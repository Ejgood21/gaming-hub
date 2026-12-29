'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const createModel = require('../src/model');
const academy = require('../data/academy-18.3b.json');
const core = require('../data/core-items.json');

const ahri='DA_18_Ahri', morgana='DA_18_Morgana', caitlyn='DA_18_Caitlyn';
const lich='Academy_DA_Artifact_LichBane', lichApi='DA_Artifact_LichBane';
const unit=(apiName,items)=>({apiName,items});
const row=(item,champion='',done=true)=>({uid:item,item,champion,done,used:{}});
const stats=(tier,items)=>({tier,items,games:300,score:.3,avg:4.1});

function setup(altBuilds=[]) {
  const model=createModel({academy,core,meta:{units:[]}});
  const guide={
    id:'assignment-fixture',title:'Holder fixture',set:18,tier:'A',
    mainChampion:{apiName:ahri},
    finalComp:[
      unit(morgana,['DA_WarmogsArmor']),
      unit(caitlyn,['DA_Deathblade']),
      unit(ahri,['DA_BlueBuff','DA_IonicSpark','DA_JeweledGauntlet'])
    ],
    altBuilds
  };
  model.Academy.useSnapshot({...academy,guides:[guide]});
  const cache=(unit,builds)=>model.MetaBuilds.cache({
    unit,builds,set:'TFTSet18',patch:academy.patch,updated:Date.now()
  },'test');
  const plan={activeComp:{id:guide.id,title:guide.title,guide,patch:academy.patch},
    owned:{ChainVest:1},pins:[],queue:[]};
  return {...model,plan,guide,cache};
}

test('the banner’s suggested wearer leads the assignment list, followed by the current comp',()=>{
  const {HolderAdvisor,CompFinder,plan,guide,cache}=setup();
  cache(ahri,[stats('A',[lichApi,'DA_BlueBuff','DA_IonicSpark'])]);
  cache(morgana,[stats('C',[lichApi,'DA_Deathblade','DA_WarmogsArmor'])]);
  cache(caitlyn,[]);
  const received=row(lich);
  plan.queue=[received,row('Bloodthirster','Sett')];
  const advice=HolderAdvisor.find(lich,false,guide,CompFinder.ranked(plan),()=> 'checking');
  assert.equal(advice.match.unit,ahri);
  const choices=HolderAdvisor.assignments(plan,received,advice);
  assert.deepEqual(choices.slice(0,3).map(({champion})=>champion),['Ahri','Morgana','Caitlyn']);
  assert.ok(choices.slice(3).some(({champion})=>champion==='Sett'));
  assert.equal(choices[0].suggested,true);
});

test('an off-plan receipt switches to a MetaTFT build and keeps both completed items',()=>{
  const {Academy,PlanAdvisor,plan,cache}=setup();
  cache(ahri,[stats('S',[lichApi,'DA_BlueBuff','DA_IonicSpark'])]);
  const received=row(lich), other=row('WarmogsArmor','Morgana',false);
  plan.queue=[row('BlueBuff','Ahri'),row('IonicSpark','Ahri'),row('JeweledGauntlet','Ahri',false),other,received];
  const assigned=PlanAdvisor.assignment(plan,received,'Ahri');
  assert.equal(assigned.source,'meta');
  assert.equal(assigned.tier,'S');
  assert.deepEqual(assigned.displaced,[]);
  assert.deepEqual(assigned.remaining,[]);
  PlanAdvisor.applyAssignment(plan,assigned);
  assert.deepEqual(plan.queue.filter(item=>!item.done),[other]);
  assert.equal(Academy.equipment(plan).get(received.uid),'Ahri');
  assert.deepEqual(PlanAdvisor.equipped(plan,'Ahri').map(item=>item.item),['BlueBuff','IonicSpark',lich]);
  assert.deepEqual(plan.owned,{ChainVest:1});
});

test('a compatible Academy alternate replaces the queue and recognizes a radiant upgrade',()=>{
  const {Academy,PlanAdvisor,plan}=setup([unit(ahri,[lichApi,'DA_BlueBuff','DA_SpearOfShojin'])]);
  const radiant=Academy.itemMap.get('DA_BlueBuffRadiant');
  const received=row(lich);
  const target=Academy.itemMap.get('DA_SpearOfShojin');
  plan.queue=[row(radiant,'Ahri'),row('IonicSpark','Ahri',false),row('JeweledGauntlet','Ahri',false),received];
  const assigned=PlanAdvisor.assignment(plan,received,'Ahri');
  assert.equal(assigned.source,'academy');
  assert.deepEqual(assigned.remaining,[target]);
  PlanAdvisor.applyAssignment(plan,assigned);
  assert.deepEqual(plan.queue.filter(item=>!item.done).map(item=>[item.item,item.champion]),[[target,'Ahri']]);
  assert.deepEqual(PlanAdvisor.equipped(plan,'Ahri').map(item=>item.item),[radiant,lich]);
});

test('without a compatible build the weakest item is displaced and stays owned across reload',()=>{
  const {Academy,OfflineTracker,PlanAdvisor,plan,cache}=setup();
  cache(ahri,[stats('S',[lichApi,'DA_GuinsoosRageblade','DA_WarmogsArmor'])]);
  const received=row(lich),displaced=row('Deathblade','Ahri');
  displaced.used={BFSword:2};
  plan.queue=[displaced,row('BlueBuff','Ahri'),row('IonicSpark','Ahri'),received];
  const assigned=PlanAdvisor.assignment(plan,received,'Ahri');
  assert.equal(assigned.source,'manual');
  assert.deepEqual(assigned.displaced,[displaced]);
  PlanAdvisor.applyAssignment(plan,assigned);
  const reloaded=OfflineTracker.cleanState(plan);
  const copy=reloaded.queue.find(item=>item.item===displaced.item);
  assert.equal(Academy.equipment(reloaded).get(copy.uid),'');
  assert.equal(copy.done,true);
  assert.equal(copy.used.BFSword,2);
  assert.equal(PlanAdvisor.equipped(reloaded,'Ahri').length,3);
});

test('a build uses an available owned copy before re-queuing its recipe',()=>{
  const {PlanAdvisor,plan}=setup([unit(ahri,[lichApi,'DA_BlueBuff','DA_SpearOfShojin'])]);
  const received=row(lich),spare=row('SpearOfShojin');
  plan.queue=[row('BlueBuff','Ahri'),spare,row('IonicSpark','Ahri',false),received];
  const assigned=PlanAdvisor.assignment(plan,received,'Ahri');
  assert.deepEqual(assigned.adopted,[spare]);
  assert.deepEqual(assigned.remaining,[]);
  PlanAdvisor.applyAssignment(plan,assigned);
  assert.equal(spare.champion,'Ahri');
  assert.equal(plan.queue.some(row=>!row.done),false);
});

test('Thief’s Gloves use all three slots in the assignment planner',()=>{
  const {Academy,PlanAdvisor,plan}=setup();
  const received=row('ThiefsGloves');
  plan.queue=[row('BlueBuff','Ahri'),row('JeweledGauntlet','Ahri',false),received];
  const assigned=PlanAdvisor.assignment(plan,received,'Ahri');
  assert.deepEqual(assigned.displaced.map(row=>row.item),['BlueBuff']);
  PlanAdvisor.applyAssignment(plan,assigned);
  assert.deepEqual(PlanAdvisor.equipped(plan,'Ahri').map(row=>Academy.slotCost(row.item)),[3]);
  assert.equal(plan.queue.some(row=>!row.done),false);
});
