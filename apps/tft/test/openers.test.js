'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const createModel = require('../src/model');
const academy = require('../data/academy-18.3b.json');
const core = require('../data/core-items.json');
const meta = require('../data/metatft-18.3b.json');
const set19 = require('../test-support/p141-openers');

const emblem = 'DA_Pentakill19_Emblem';
const pentakillLine = 'Pentakill Emblem → 7 Pentakill';
const hyperpopLine = 'Ziggs 2 → Hyperpop';
const tempoLine = 'Play for a win streak and slam useful items early to keep it.';
const econLine = 'Only consider a lose streak with a 2-1 econ augment.';

function setup() {
  const model = createModel({academy, core, meta, requireLive:true});
  const {Academy} = model;
  const snapshot = Academy.cleanSnapshot(set19);
  Academy.useSnapshot(snapshot);
  Academy.live = true;
  return {...model, snapshot};
}

test('Set 19 Pentakill guidance fires for a recorded emblem on live 19.1c', () => {
  const {Academy, OpenerGuidance} = setup();
  const entry = {done:false, item:Academy.itemMap.get(emblem)};
  const plan = {queue:[entry], owned:{}};
  assert.equal(OpenerGuidance.label, 'Opener guide Patch 19.1d');
  assert.ok(!OpenerGuidance.forPlan(plan).includes(pentakillLine));
  entry.done = true;
  assert.ok(OpenerGuidance.forPlan(plan).includes(pentakillLine));
});

test('an invalid comp or emblem suppresses only its own Set 19 opener', () => {
  const {Academy, OpenerGuidance, snapshot} = setup();
  const plan = {queue:[{done:true, item:Academy.itemMap.get(emblem)}], owned:{},
    currentUnits:[{apiName:'DA_Ziggs19', stars:2}]};
  const expected = [hyperpopLine, tempoLine];
  assert.deepEqual(OpenerGuidance.forPlan(plan), [pentakillLine, ...expected]);

  const isPenta = guide => guide.compSlug === 'set-19-pentakayle';
  const invalidTier = snapshot.guides.map(guide => isPenta(guide) ? {...guide, tier:'X'} : guide);
  const missingComp = snapshot.guides.filter(guide => !isPenta(guide));
  const missingEmblem = snapshot.items.filter(item => item.apiName !== emblem);
  for (const changes of [{guides:invalidTier}, {guides:missingComp}, {items:missingEmblem}]) {
    Academy.useSnapshot({...snapshot, ...changes});
    assert.deepEqual(OpenerGuidance.forPlan(plan).slice(0, 2), expected);
    assert.ok(!OpenerGuidance.forPlan(plan).includes(pentakillLine));
  }
  Academy.live = false;
  assert.deepEqual(OpenerGuidance.forPlan(plan), []);
});

test('lose-streak guidance requires a current 2-1 econ augment', () => {
  const {Academy, OpenerGuidance, snapshot} = setup();
  const plan = {queue:[], owned:{}, firstAugment:'DA_LevelUp'};
  assert.deepEqual(OpenerGuidance.forPlan(plan), [econLine, tempoLine]);
  Academy.useSnapshot({...snapshot, augments:[]});
  assert.deepEqual(OpenerGuidance.forPlan(plan), [tempoLine]);
  assert.deepEqual(OpenerGuidance.forPlan({...plan, activeComp:{}}), []);
  Academy.useSnapshot(academy);
  assert.deepEqual(OpenerGuidance.forPlan(plan), []);
});

test('Classical Jhin guidance requires Nasus 2 and a live tank slam recipe', () => {
  const {Academy, OpenerGuidance, snapshot} = setup();
  const nasus = {apiName:'DA_Nasus19', stars:1};
  const plan = {queue:[], owned:{ChainVest:1, NegatronCloak:1}, currentUnits:[nasus]};
  const classicalLine = 'Nasus 2 + Gargoyle Stoneplate → Classical Jhin';
  assert.ok(!OpenerGuidance.forPlan(plan).includes(classicalLine));
  nasus.stars = 2;
  assert.ok(OpenerGuidance.forPlan(plan).includes(classicalLine));
  Academy.useSnapshot({...snapshot, items:snapshot.items.filter(item => item.apiName !== 'DA_GargoyleStoneplate')});
  assert.ok(!OpenerGuidance.forPlan(plan).includes(classicalLine));
});
