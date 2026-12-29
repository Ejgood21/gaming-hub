'use strict';

const LIVE_CACHE_KEY = 'carousel-live-snapshot';
const LIVE_CACHE_SCHEMA = 1;
const files = [
  ['academy', 'data/academy-18.3b.json'],
  ['meta', 'data/metatft-18.3b.json'],
  ['core', 'data/core-items.json'],
  ['secondaryTiers', 'data/academy-secondary-tiers-18.7.json']
];
const academySource = 'TFT Academy';

function validAcademy(snapshot) {
  return snapshot && typeof snapshot.patch === 'string' && snapshot.patch.trim() &&
    Number.isInteger(snapshot.set) && snapshot.set > 0 &&
    Array.isArray(snapshot.guides) && snapshot.guides.length > 0 && snapshot.guides.length <= 500 &&
    Array.isArray(snapshot.champions) && snapshot.champions.length > 0 &&
    Array.isArray(snapshot.items) && snapshot.items.length > 0 && snapshot.items.length <= 1000;
}

function validMetaEntry(entry) {
  return typeof entry?.unit === 'string' && typeof entry.set === 'string' && typeof entry.patch === 'string' &&
    Number.isFinite(entry.updated) && Array.isArray(entry.builds) && entry.builds.every(build =>
      Array.isArray(build?.items) && build.items.length === 3 && build.items.every(item => typeof item === 'string') &&
      Number.isFinite(build.score) && Number.isFinite(build.avg) && Number.isFinite(build.games) && /^[SABCD]$/.test(build.tier));
}

function validCachedSnapshot(snapshot) {
  const string = value => typeof value === 'string';
  const list = (values, valid) => Array.isArray(values) && values.every(valid);
  const named = asset => string(asset?.apiName) && string(asset.name);
  const unit = value => string(value?.apiName) && list(value.items, string);
  return validAcademy(snapshot) && patchId(snapshot.patch) === snapshot.patch &&
    (snapshot.academyPatch === undefined || immediatelyBefore(snapshot.academyPatch, snapshot.patch)) &&
    list(snapshot.champions, champion => named(champion) && list(champion.traits, string) && list(champion.traitKeys, string)) &&
    list(snapshot.items, item => named(item) && string(item.type) && list(item.composition, string)) &&
    list(snapshot.augments, augment => named(augment) && list(augment.stages, string)) &&
    list(snapshot.traits, trait => string(trait?.id) && string(trait.name)) &&
    list(snapshot.guides, guide => string(guide?.id) && string(guide.title) && guide.set === snapshot.set &&
      string(guide.tier) && string(guide.style) && string(guide.difficulty) && string(guide.compSlug) &&
      string(guide.mainChampion?.apiName) && list(guide.finalComp, unit) && list(guide.altBuilds, unit) &&
      list(guide.earlyComp, unit) && list(guide.levelUpUnits, unit) && list(guide.maxCap, unit) &&
      list(guide.carousel, choice => string(choice?.apiName)) && list(guide.augments, augment => string(augment?.apiName)) &&
      list(guide.augmentTypes, string) && list(guide.tips, tip => string(tip?.stage) && string(tip.tip)));
}

function readLiveCache(storage, minimumSet) {
  try {
    const saved = JSON.parse(storage.getItem(LIVE_CACHE_KEY));
    const {schemaVersion, fetchedAt, snapshot, stats} = saved || {};
    if (schemaVersion === LIVE_CACHE_SCHEMA && typeof fetchedAt === 'string' && Number.isFinite(Date.parse(fetchedAt)) &&
        validCachedSnapshot(snapshot) && snapshot.set >= minimumSet && validMetaEntry(stats) &&
        stats.set === 'TFTSet' + snapshot.set && stats.patch === snapshot.patch &&
        snapshot.champions.some(champion => champion.apiName === stats.unit)) return saved;
  } catch {
    // Storage can be unavailable, or contain an incomplete or invalid entry.
  }
  return null;
}

function restoreLiveCache({Academy, MetaBuilds, ACADEMY_BUNDLED}, storage) {
  const saved = readLiveCache(storage, ACADEMY_BUNDLED.set);
  const snapshot = saved?.snapshot || ACADEMY_BUNDLED;
  if (Academy.snapshot !== snapshot) Academy.useSnapshot(snapshot);
  Academy.savedLiveAt = saved?.fetchedAt;
  Academy.liveMetaUnit = saved?.stats.unit || '';
  if (saved) MetaBuilds.cache({...saved.stats, fetchedAt: Date.parse(saved.fetchedAt)}, 'saved snapshot');
}

function saveLiveCache(storage, {snapshot, stats}, fetchedAt) {
  try {
    const prior = readLiveCache(storage, snapshot.set);
    if (prior && JSON.stringify(prior.snapshot) === JSON.stringify(snapshot) &&
        JSON.stringify(prior.stats) === JSON.stringify(stats)) return;
    storage.setItem(LIVE_CACHE_KEY, JSON.stringify({schemaVersion: LIVE_CACHE_SCHEMA, fetchedAt, snapshot, stats}));
  } catch {
    // A failed write leaves the previous value and the current live render intact.
  }
}

function decodeMetaSnapshot(snapshot) {
  if (!snapshot.itemIds) return snapshot;
  const {itemIds, buildColumns, ...metadata} = snapshot;
  return {
    ...metadata,
    units: snapshot.units.map(unit => ({
      ...unit,
      builds: unit.builds.map(([indices,games,avg,score,tier]) => ({
        items: indices.map(index => itemIds[index]), games, avg, score, tier
      }))
    }))
  };
}

async function loadSnapshots(fallback, pageURL, fetchJSON) {
  if (new URL(pageURL).protocol === 'file:') return fallback;
  const signal = AbortSignal.timeout(5000);
  const loaded = await Promise.all(files.map(async ([key, path]) => {
    try {
      const response = await fetchJSON(new URL(path, pageURL), {signal, credentials: 'omit'});
      if (!response.ok) return fallback[key];
      const snapshot = await response.json();
      const valid = key === 'academy' ? validAcademy(snapshot) :
        key === 'meta' ? Array.isArray(snapshot.units) :
        key === 'secondaryTiers' ? snapshot.tiers && Object.values(snapshot.tiers).every(tier => /^[ABC]$/.test(tier)) :
        Array.isArray(snapshot.items) && Array.isArray(snapshot.components);
      if (valid && snapshot.schemaVersion === fallback[key].schemaVersion &&
          snapshot.set === fallback[key].set && snapshot.patch === fallback[key].patch) {
        return key === 'meta' ? decodeMetaSnapshot(snapshot) : snapshot;
      }
    } catch {
      // The build contains the last known good snapshot for standalone use.
    }
    return fallback[key];
  }));
  return Object.fromEntries(files.map(([key], index) => [key, loaded[index]]));
}


const liveTimeout = 15000;
const dayMs = 24 * 60 * 60 * 1000;
const assetKinds = ['champions', 'items', 'augments'];
const academyHost = 'https://tftacademy.com';
const metaHost = 'https://api-hc.metatft.com';
const metaRankedFilters = '&queue=1100&days=3&rank=CHALLENGER,DIAMOND,EMERALD,GRANDMASTER,MASTER,PLATINUM';

async function getJSON(fetchJSON, url, signal, mode = 'cors') {
  const response = await fetchJSON(url, {signal, credentials: 'omit', cache: 'no-store', mode});
  if (response.type === 'opaque') return null;
  if (!response.ok) throw new Error(new URL(url).host + ' returned HTTP ' + response.status);
  return response.json();
}

function patchId(patch, revision = '') {
  const value = String(patch || '') + String(revision || '');
  return /^\d+\.\d+[a-z]?$/i.test(value) ? value.toLowerCase() : '';
}

function numericPatch(patch) {
  return patch.replace(/[a-z]$/, '');
}

function immediatelyBefore(previous, current) {
  if (!previous || patchId(previous) !== previous) return false;
  const [previousMajor, previousMinor] = numericPatch(previous).split('.').map(Number);
  const [currentMajor, currentMinor] = numericPatch(current).split('.').map(Number);
  return previousMajor === currentMajor && previousMinor + 1 === currentMinor;
}

function gamePatch(row) {
  return Array.isArray(row.patch) ? patchId(...row.patch) : patchId(row.patch);
}

function patchDays(overall) {
  return (overall.games || []).filter(row => row.count > 0 && Number.isInteger(row.day) && row.day > 0);
}

function metaPatch(overall, items) {
  const days = patchDays(overall);
  const newest = Math.min(...days.map(row => row.day));
  const latest = days.filter(row => row.day === newest).map(gamePatch).sort();
  const builds = new Set((items.build_games || []).map(row => patchId(row.patch, row.b_patch_version)));
  const emptyWithoutBuildPatch = Array.isArray(items.builds) && items.builds.length === 0 && builds.size === 0;
  let patch = latest.at(-1) || '';
  if (latest.some(id => numericPatch(id) !== numericPatch(patch))) {
    // During a numeric rollout the daily counts overlap. Verify the API's
    // resolved patch against the latest games and the actual build rows.
    const overallResolved = overall.resolved_patch;
    const version = items.resolved_patch || (emptyWithoutBuildPatch ? overallResolved : undefined);
    const resolved = patchId(version?.patch, version?.b_patch_version);
    const resolvedBase = numericPatch(resolved);
    if (!latest.includes(resolved) || !resolved ||
        (overallResolved && patchId(overallResolved.patch, overallResolved.b_patch_version) !== resolved) ||
        latest.some(id => numericPatch(id) === resolvedBase ? id > resolved : !immediatelyBefore(id, resolved))) {
      throw new Error('MetaTFT returned inconsistent current patch data');
    }
    patch = resolved;
  }
  if (!patch || (!emptyWithoutBuildPatch && (builds.size !== 1 || !builds.has(patch)))) {
    throw new Error('MetaTFT returned inconsistent current patch data');
  }
  return patch;
}

async function fetchMetaTFT(unit, {fetchJSON, signal = AbortSignal.timeout(liveTimeout)}) {
  const params = '?unit=' + encodeURIComponent(unit) + '&patch=current' + metaRankedFilters + '&permit_filter_adjustment=false';
  const unitDetail = metaHost + '/tft-stat-api/unit_detail_';
  const [overall, items] = await Promise.all([
    getJSON(fetchJSON, unitDetail + 'overall' + params, signal),
    getJSON(fetchJSON, unitDetail + 'items' + params + '&num_items=3', signal)
  ]);
  if (overall?.unit !== unit || items?.unit !== unit || overall.tft_set !== items.tft_set) {
    throw new Error('MetaTFT returned a different champion or set');
  }
  if (overall.filter_adjustment?.override_applied || items.filter_adjustment?.override_applied) {
    throw new Error('MetaTFT changed the requested rank filter');
  }
  return {overall, items, patch: metaPatch(overall, items)};
}

async function fetchMetaEmblem(emblem, patch, {fetchJSON, signal = AbortSignal.timeout(liveTimeout)}) {
  const version = patchId(patch);
  if (!version) throw new Error('MetaTFT patch unavailable');
  const base = numericPatch(version);
  const revision = version.slice(base.length);
  const query = '?item=' + encodeURIComponent(emblem) + '&patch=' + base +
    (revision ? '&b_patch=' + revision : '') + metaRankedFilters + '&formatnoarray=true&compact=true';
  const result = await getJSON(fetchJSON, metaHost + '/tft-explorer-api/unit_items' + query, signal);
  if (!Array.isArray(result?.data)) throw new Error('Unrecognized MetaTFT emblem data');
  return {patch, fetchedAt: Date.now(), rows: result.data};
}

async function fetchAcademyItemTiers(academy, {fetchJSON, signal = AbortSignal.timeout(liveTimeout)}) {
  const {set,patch,academyPatch}=academy.snapshot;
  const expected=patchId(academyPatch||patch);
  if(!expected)throw Error('Academy item tiers need a verified patch');
  // The public API returns historical lists with dates and sets. The item
  // tier-list page publishes the patch and the last update of its current lists.
  const [response,page]=await Promise.all([
    getJSON(fetchJSON,academyHost+'/api/tierlist/items',signal),
    getJSON(fetchJSON,academyHost+'/tierlist/items/__data.json',signal)
  ]);
  const nodes=academy.unpack(page);
  const published=patchId(nodes.find(node=>node?.patch)?.patch);
  if(!published||published!==expected&&published!==numericPatch(expected))throw Error('Academy item tiers have a different patch');
  if(!Array.isArray(response?.items_tierlists))throw Error('Academy item tiers unavailable');
  const latest=new Map();
  const timestamp=value=>Date.parse(String(value||'').replace(' ','T'));
  for(const list of response.items_tierlists){
    if(Number(list?.set)!==set||!['radiants','ornns','craftables','emblems'].includes(list.type))continue;
    const updated=timestamp(list.updated);
    if(Number.isFinite(updated)&&updated>(latest.get(list.type)?.updated??-Infinity))latest.set(list.type,{tier:list.tier,updated});
  }
  const lastUpdated=timestamp(nodes.find(node=>node?.lastUpdated)?.lastUpdated);
  if(!Number.isFinite(lastUpdated)||Math.max(...[...latest.values()].map(list=>list.updated))!==lastUpdated){
    throw Error('Academy item lists do not match the published update');
  }
  return new Map([...latest].map(([type,{tier}])=>[type,new Map(
    Object.entries(tier||{}).flatMap(([grade,items])=>
      /^[SABCD]$/.test(grade)&&Array.isArray(items)?items.filter(id=>typeof id==='string').map(id=>[id,grade]):[])
  )]));
}

// Academy's current guide API omits the patch ID. Require an Academy update
// inside a full day of MetaTFT's current numeric patch window in that case.
function guideUpdateWithinDays(updated, overall, days) {
  const today = Math.floor(Number(overall.updated) / dayMs) * dayMs;
  return days >= 1 && updated >= today - (days - 1) * dayMs && updated <= Number(overall.updated);
}

function guideUpdateMatchesPatch(updated, overall, patch) {
  const days = patchDays(overall);
  const base = numericPatch(patch);
  const latestOther = Math.min(...days.filter(row => numericPatch(gamePatch(row)) !== base).map(row => row.day));
  const oldestCurrent = Math.max(...days.filter(row => numericPatch(gamePatch(row)) === base).map(row => row.day));
  const firstFullDay = Math.min(latestOther - 1, oldestCurrent);
  return guideUpdateWithinDays(updated, overall, firstFullDay);
}

function guideUpdateDuringRollout(updated, overall, patch) {
  // With an opaque Academy page response, require an update on an observed
  // overlap day of this rollout and keep the Academy patch explicitly unknown.
  const days = patchDays(overall);
  const newest = Math.min(...days.map(row => row.day));
  const base = numericPatch(patch);
  const previousRows = days.filter(row => immediatelyBefore(gamePatch(row), patch));
  const previous = previousRows.filter(row => row.day === newest).map(gamePatch).sort().at(-1);
  if (!previous || !days.some(row => row.day === newest && numericPatch(gamePatch(row)) === base)) return;
  const currentDays = new Set(days.filter(row => numericPatch(gamePatch(row)) === base).map(row => row.day));
  const mixedDays = new Set(previousRows.filter(row => currentDays.has(row.day)).map(row => row.day));
  const today = Math.floor(Number(overall.updated) / dayMs) * dayMs;
  const guideDay = 1 + Math.floor((today - Math.floor(updated / dayMs) * dayMs) / dayMs);
  if (updated <= Number(overall.updated) && mixedDays.has(guideDay)) return previous;
}

function verificationUnit(guides, champions) {
  const playable = new Set(champions.filter(unit => unit.cost > 0).map(unit => unit.apiName));
  return guides.find(guide => playable.has(guide.mainChampion?.apiName))?.mainChampion.apiName ||
    playable.values().next().value;
}

async function refreshAcademy(academy, {fetchJSON, set, compactMeta, signal = AbortSignal.timeout(liveTimeout)}) {
  try {
    const get = (path, mode) => getJSON(fetchJSON, academyHost + path, signal, mode);
    const readAssets = gameSet => Promise.all([
      ...assetKinds.map(kind => get(`/api/assets/${kind}?set=${gameSet}`)),
      getJSON(fetchJSON, `${academyHost}/api/assets/traits?set=${gameSet}`,
        AbortSignal.any([signal, AbortSignal.timeout(3000)])).catch(() => null)
    ]);
    const previous = academy.snapshot;
    const previousUnit = verificationUnit(previous.guides, previous.champions);
    const initialAssets = readAssets(previous.set).catch(error => error);
    const initialMeta = fetchMetaTFT(previousUnit, {fetchJSON, signal}).catch(error => error);
    // The legacy route no longer allows CORS. A browser can still request it
    // without a CORS error, and same-origin clients can read its patch field.
    const legacy = await get('/tierlist/comps/__data.json', 'no-cors');
    const nodes = legacy ? academy.unpack(legacy) : [];
    let guideData = nodes.find(node => Array.isArray(node?.guides));
    if (!guideData) guideData = await get('/api/tierlist/comps');
    const guides = guideData?.guides?.filter(guide => guide.isPublic && Array.isArray(guide.finalComp)) || [];
    const guideSet = Math.max(...guides.map(guide => Number(guide.set) || 0));
    if (!Number.isInteger(guideSet) || guideSet <= 0 || set && guideSet !== set) {
      throw new Error('TFT Academy returned a different or empty set');
    }
    const currentGuides = guides.filter(guide => Number(guide.set) === guideSet);
    const assets = guideSet === previous.set ? await initialAssets : await readAssets(guideSet);
    if (assets instanceof Error) throw assets;
    const [champions, items, augments, traitData] = assets;
    for (const [kind, assets] of Object.entries({champions, items, augments})) {
      if (!Array.isArray(assets?.[kind]) || !assets[kind].length ||
          assets[kind].some(asset => asset.set != null && Number(asset.set) !== guideSet)) {
        throw new Error('TFT Academy returned missing or mismatched ' + kind);
      }
    }
    const previousUnitIsCurrent = guideSet === previous.set &&
      champions.champions.some(unit => unit.apiName === previousUnit && unit.cost > 0);
    const unit = previousUnitIsCurrent ? previousUnit : verificationUnit(currentGuides, champions.champions);
    if (!unit) throw new Error('No current champion to verify against MetaTFT');
    const meta = previousUnitIsCurrent ? await initialMeta : await fetchMetaTFT(unit, {fetchJSON, signal});
    if (meta instanceof Error) throw meta;
    if (meta.overall.tft_set !== 'TFTSet' + guideSet) throw new Error('Academy and MetaTFT sets differ');
    const reportedPatch = nodes.find(node => node?.patch)?.patch || guideData.patch;
    const academyPatch = patchId(reportedPatch);
    const guideUpdated = currentGuides.map(guide => String(guide.updated || '').replace(' ', 'T'))
      .filter(date => Number.isFinite(Date.parse(date))).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1);
    const sourceUpdated = guideData.lastUpdated || nodes.find(node => node?.lastUpdated)?.lastUpdated || guideUpdated;
    const guideTimestamp = Date.parse(String(sourceUpdated).replace(' ', 'T'));
    const patchesMatch = reportedPatch ? academyPatch === meta.patch || academyPatch === numericPatch(meta.patch)
      : guideUpdateMatchesPatch(guideTimestamp, meta.overall, meta.patch);
    const mixedPatch = immediatelyBefore(academyPatch, meta.patch) ? academyPatch : undefined;
    const rolloutPatch = !reportedPatch && !patchesMatch
      ? guideUpdateDuringRollout(guideTimestamp, meta.overall, meta.patch) : undefined;
    if (!patchesMatch && !mixedPatch && !rolloutPatch) throw new Error('Academy and MetaTFT patches could not be matched');
    const traits = Array.isArray(traitData?.traits) && traitData.traits.length
      ? traitData.traits : guideSet === previous.set ? previous.traits : [];
    const snapshot = academy.normalize([{guides: currentGuides, patch: meta.patch, lastUpdated: sourceUpdated}],
      champions, items, augments, traits);
    if (mixedPatch || rolloutPatch) snapshot.academyPatch = mixedPatch || rolloutPatch;
    if (rolloutPatch) snapshot.academyPatchInferred = true;
    const stats = compactMeta(meta.overall, meta.items, meta.patch);
    signal.throwIfAborted();
    return {updated: true, snapshot, stats};
  } catch (error) {
    return {updated: false, notice: error.name === 'TimeoutError' ? 'Live data refresh timed out' : error.message};
  }
}

function snapshotPatchLabel({patch, academyPatch, academyPatchInferred}) {
  if (!academyPatch) return `Patch ${patch}`;
  const academy = academyPatchInferred ? `Academy patch unreported (overlap with ${academyPatch})` : `Academy Patch ${academyPatch}`;
  return `${academy} · MetaTFT Patch ${patch}`;
}

async function refreshLiveData(model, {storage, ...options}) {
  const {Academy, MetaBuilds} = model;
  const revision = ++Academy.revision;
  Academy.live = false;
  const result = await refreshAcademy(Academy, {...options, compactMeta: MetaBuilds.compact});
  if (revision !== Academy.revision) return {updated: false, superseded: true};
  if (result.updated) {
    const fetchedAt = new Date();
    Academy.useSnapshot(result.snapshot);
    MetaBuilds.cache({...result.stats, fetchedAt: fetchedAt.getTime()}, 'live');
    Academy.liveMetaUnit = result.stats.unit;
    Academy.savedLiveAt = undefined;
    Academy.live = true;
    if (storage) saveLiveCache(storage, result, fetchedAt.toISOString());
  } else if (storage) restoreLiveCache(model, storage);
  return result;
}

module.exports = {LIVE_CACHE_KEY, files, academySource, validAcademy, validMetaEntry, restoreLiveCache, snapshotPatchLabel,
  decodeMetaSnapshot, loadSnapshots, refreshLiveData, fetchMetaTFT, fetchMetaEmblem, fetchAcademyItemTiers};
