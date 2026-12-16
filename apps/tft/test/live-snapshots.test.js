'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const createModel = require('../src/model');
const {LIVE_CACHE_KEY, refreshLiveData, restoreLiveCache, snapshotPatchLabel, fetchMetaEmblem} = require('../src/snapshots');
const academy = require('../data/academy-18.3b.json');
const meta = require('../data/metatft-18.3b.json');
const core = require('../data/core-items.json');
const liveFixture = require('../test-support/live-fixture');
const set19 = require('../test-support/p141-openers');

const setup = (bundled = academy) => createModel({academy:bundled, meta, core, requireLive:true});
const set19Options = {academySet:19, academyPatch:'19.1c', metaPatch:'19.2',
  guides:set19.guides, assets:set19, allowOtherUnits:true};
const refresh = (model, storage, options) => refreshLiveData(model, {storage, fetchJSON:liveFixture(options)});

function browserStorage(value = null) {
  return {
    value, writes:0, full:false,
    getItem(key) { assert.equal(key,LIVE_CACHE_KEY); return this.value; },
    setItem(key, saved) {
      assert.equal(key,LIVE_CACHE_KEY);
      if (this.full) throw new DOMException('Storage is full', 'QuotaExceededError');
      this.writes++;
      this.value = saved;
    }
  };
}

test('refresh saves changed normalized Academy data and MetaTFT stats and skips an identical reload', async () => {
  const storage = browserStorage();
  assert.equal((await refresh(setup(),storage)).updated,true);
  const {schemaVersion,fetchedAt,snapshot,stats} = JSON.parse(storage.value);
  assert.equal(schemaVersion,1);
  assert.ok(Number.isFinite(Date.parse(fetchedAt)));
  assert.ok(snapshot.guides.length && snapshot.champions.length && snapshot.items.length && snapshot.augments.length);
  assert.ok(stats.builds.length);
  assert.equal(stats.patch,snapshot.patch);
  assert.equal((await refresh(setup(),storage)).updated,true);
  assert.equal(storage.writes,1);
  assert.equal(JSON.parse(storage.value).fetchedAt,fetchedAt);
  const buildsOnly = async url => {
    const response = await liveFixture()(url);
    const data = await response.json();
    if (data.builds) data.updated--;
    return Response.json(data);
  };
  assert.equal((await refreshLiveData(setup(),{storage,fetchJSON:buildsOnly})).updated,true);
  assert.equal(storage.writes,2);
  assert.equal(JSON.parse(storage.value).stats.updated,stats.updated-1);
  const guides = academy.guides.map((guide,index) => index === 0 ? {...guide,title:'Updated guide'} : guide);
  assert.equal((await refresh(setup(),storage,{guides})).updated,true);
  assert.equal(storage.writes,3);
  assert.equal(JSON.parse(storage.value).snapshot.guides[0].title,'Updated guide');
});

test('failed refresh restores the saved tier list, timestamp, item catalog and labeled reference stats', async () => {
  const storage = browserStorage();
  await refresh(setup(),storage);
  const saved = {...JSON.parse(storage.value), fetchedAt:'2026-10-01T12:00:00.000Z'};
  const model = setup();
  const result = await refresh(model,browserStorage(JSON.stringify(saved)),{fail:true});
  assert.equal(result.updated,false);
  assert.equal(model.Academy.live,false);
  assert.equal(model.Academy.savedLiveAt,saved.fetchedAt);
  assert.deepEqual(model.Academy.snapshot,saved.snapshot);
  assert.ok(model.Academy.itemMap.has('DA_HandOfJustice'));
  assert.equal(model.MetaBuilds.find('Ashe',true).source,'saved snapshot');
  assert.deepEqual(model.MetaBuilds.find('Ashe',true).entry.builds,saved.stats.builds);
  assert.equal(model.MetaBuilds.dataFor({champion:'Ashe'}),undefined);
});

test('unavailable, corrupt, outdated schema and older-set caches select the bundled snapshot', async () => {
  const storage = browserStorage();
  await refresh(setup(),storage);
  const saved = JSON.parse(storage.value);
  const invalid = [null,'{',JSON.stringify({...saved,schemaVersion:0}),
    JSON.stringify({...saved,snapshot:{...saved.snapshot,guides:[null]}}),
    JSON.stringify({...saved,stats:{...saved.stats,patch:'18.2'}})];
  for (const value of invalid) {
    const model = setup();
    assert.equal((await refresh(model,browserStorage(value),{fail:true})).updated,false);
    assert.equal(model.Academy.snapshot,academy);
    assert.equal(model.Academy.savedLiveAt,undefined);
  }
  const newer = {...academy,set:19};
  const model = setup(newer);
  restoreLiveCache(model,storage);
  assert.equal(model.Academy.snapshot,newer);
  await refresh(model,storage,{fail:true});
  assert.equal(model.Academy.snapshot,newer);
  assert.equal(model.Academy.savedLiveAt,undefined);
});

test('quota errors keep the previous saved snapshot while the new data renders live', async () => {
  const model = setup();
  const storage = browserStorage();
  await refresh(model,storage);
  const previous = storage.value;
  storage.full = true;
  const result = await refresh(model,storage,set19Options);
  assert.equal(result.updated,true);
  assert.equal(model.Academy.live,true);
  assert.equal(model.Academy.snapshot.patch,'19.2');
  assert.equal(storage.value,previous);
  await refresh(model,storage,{fail:true});
  assert.equal(model.Academy.live,false);
  assert.equal(model.Academy.snapshot.patch,'18.3b');
});

test('an Academy patch one numeric release behind is labeled and retains MetaTFT compatibility', async () => {
  const model = setup();
  const storage = browserStorage();
  const result = await refresh(model,storage,{...set19Options,emptyUnits:['DA_Kayle19']});
  assert.equal(result.updated,true,result.notice);
  const {Academy, EmblemExplorer, MetaBuilds, OpenerGuidance} = model;
  assert.equal(Academy.snapshot.patch,'19.2');
  assert.equal(snapshotPatchLabel(Academy.snapshot),'Academy Patch 19.1c · MetaTFT Patch 19.2');
  assert.equal(MetaBuilds.dataFor({champion:'Kayle'}).noBuildsRecorded,true);
  assert.equal(MetaBuilds.unitPage('Kayle'),'https://www.metatft.com/units/Kayle19?set=TFTSet19');
  const emblem = 'DA_Pentakill19_Emblem';
  const plan = {queue:[{item:Academy.itemMap.get(emblem),done:true}],owned:{}};
  assert.ok(OpenerGuidance.forPlan(plan).includes('Pentakill Emblem → 7 Pentakill'));
  const data = await fetchMetaEmblem(emblem,Academy.snapshot.patch,{fetchJSON:async rawUrl => {
    const {searchParams} = new URL(rawUrl);
    assert.equal(searchParams.get('patch'),'19.2');
    assert.equal(searchParams.has('b_patch'),false);
    return Response.json({data:[{unit_items:`DA_Locke19&${emblem}`,placement_count:[100,0,0,0,0,0,0,0]}]});
  }});
  assert.equal(EmblemExplorer.metaHolders(emblem,data)[0].name,'Locke');
  assert.deepEqual(EmblemExplorer.metaHolders(emblem,{...data,patch:'19.1c'}),[]);
  await refresh(model,storage,{fail:true});
  assert.equal(snapshotPatchLabel(Academy.snapshot),'Academy Patch 19.1c · MetaTFT Patch 19.2');
  assert.deepEqual(OpenerGuidance.forPlan(plan),[]);
});

test('mismatched sets, reversed and two-patch gaps fall back while matching revisions keep the old label', async () => {
  for (const options of [{metaSet:18},{metaPatch:'19.3'},{academyPatch:'19.3'}]) {
    const model = setup();
    assert.equal((await refresh(model,browserStorage(),{...set19Options,...options})).updated,false);
    assert.equal(model.Academy.snapshot,academy);
  }
  const model = setup();
  assert.equal((await refresh(model,browserStorage(),{...set19Options,academyPatch:'19.2',metaPatch:'19.2b'})).updated,true);
  assert.equal(snapshotPatchLabel(model.Academy.snapshot),'Patch 19.2b');
});

test('a browser can verify the rollout with overlapping MetaTFT patch days and recent Academy updates', async () => {
  const options = {...set19Options,omitAcademyPatch:true,resolvedMetaPatch:true,
    extraNewestDayPatch:['19.1','c'],guideUpdated:'2026-10-01T10:00:00Z'};
  const model = setup();
  assert.equal((await refresh(model,browserStorage(),options)).updated,true);
  assert.equal(snapshotPatchLabel(model.Academy.snapshot),'Academy patch unreported (overlap with 19.1c) · MetaTFT Patch 19.2');
  const thin = liveFixture({...options,emptyUnits:['DA_Kayle19']});
  const noItemPatch = async url => {
    const data = await (await thin(url)).json();
    if (url.includes('/unit_detail_items')) delete data.resolved_patch;
    return Response.json(data);
  };
  const thinResult = await refreshLiveData(setup(),{fetchJSON:async url =>
    url.endsWith('__data.json') ? thin(url) : noItemPatch(url)});
  assert.equal(thinResult.updated,true,thinResult.notice);
  assert.equal(thinResult.stats.noBuildsRecorded,true);
  for (const overrides of [{staleGuideDates:true},{resolvedMetaPatch:false},{extraNewestDayPatch:['18.3','b']}]) {
    const result = await refresh(model,browserStorage(),{...options,...overrides});
    assert.equal(result.updated,false);
    assert.equal(model.Academy.snapshot,academy);
  }
});
