'use strict';

module.exports = function createHolderAdvisor({Academy, CompFinder, MetaBuilds}) {
  const playable=new Set();
  let snapshot;
  function playableUnits(){
    if(snapshot!==Academy.snapshot){
      snapshot=Academy.snapshot;
      playable.clear();
      for(const unit of CompFinder.champions())playable.add(unit.apiName);
    }
    return playable;
  }
  function roster(guide){
    const known=playableUnits();
    return [...new Set(guide.finalComp.map(u=>u.apiName))].filter(unit=>known.has(unit));
  }
  const recommended=result=>result.match&&MetaBuilds.isRecommendedTier(result.match.build.tier);
  function scan(units,item,request,compare){
    const missing=units.filter(unit=>!MetaBuilds.dataFor({champion:unit}));
    if(missing.length)return {status:request(missing)};
    const match=MetaBuilds.bestHolder(units,item,compare);
    if(recommended({match}))return {status:'checked',match};
    if(MetaBuilds.hasUnmappedHolderBuild(units,item,{recommendedOnly:true}))return {status:'unavailable'};
    return {status:'checked',match,unmapped:!match&&MetaBuilds.hasUnmappedHolderBuild(units,item)};
  }
  const unitsIn=rows=>[...new Set(rows.flatMap(row=>roster(row.guide)))];
  return {
    items(plan,goal,ranked){
      const emblems=new Set(Academy.snapshot.items.filter(i=>i.type==='emblems').map(i=>i.apiName));
      const planned=goal?Academy.build(goal).entries:[];
      const tracked=CompFinder.goalPlan(plan).queue.filter(q=>!q.done||
        q.sourceComp===goal?.title&&!q.unlinked);
      for(const q of tracked){
        const at=planned.findIndex(e=>e.champion===q.champion&&e.item===(q.academyItem||q.item));
        if(at>=0)planned.splice(at,1);
      }
      planned.push(...tracked);
      const items=new Map();
      for(const q of plan.queue.filter(q=>q.done)){
        const apiName=Academy.itemInfo(q.item)?.apiName;
        const emblem=emblems.has(apiName);
        if(emblem&&!ranked.some(({guide})=>Academy.emblemHolders(guide,apiName,emblems).length)){
          items.set(q.item,true);
          continue;
        }
        // Consume one planned copy per receipt, including radiant upgrades.
        let at=planned.findIndex(e=>e.uid===q.uid);
        if(at<0)at=planned.findIndex(e=>Academy.itemMatches(e.item,q.item));
        if(at>=0)planned.splice(at,1);
        else if(goal)items.set(q.item,false);
      }
      return items;
    },
    find(item,emblem,goal,ranked,request){
      const candidates=ranked.filter(row=>!row.blocked&&row.guide.id!==goal?.id);
      if(!emblem){
        if(!goal)return {status:'unavailable'};
        const own={...scan(roster(goal),item,request),guide:goal};
        if(own.status!=='checked'||recommended(own))return own;
        const fallback=scan(unitsIn(candidates),item,request);
        if(fallback.status!=='checked')return fallback;
        if(own.match&&!recommended(fallback))return own;
        if(!fallback.match)return {status:own.unmapped||fallback.unmapped?'unavailable':'none'};
        return {...fallback,guide:candidates.find(row=>roster(row.guide).includes(fallback.match.unit)).guide};
      }

      // A pivot must be actionable. Compare comp tier and owned item fit
      // before allowing MetaTFT holder tier and sample size to break a tie.
      if(goal){
        const selected=ranked.find(row=>row.guide.id===goal.id);
        if(selected&&!selected.blocked)candidates.push(selected);
      }
      const tier=row=>CompFinder.tierRank(row.guide.tier);
      const fit=row=>Math.min(96,row.itemScore)+Math.min(36,row.componentScore);
      const compareFit=(a,b)=>tier(a)-tier(b)||fit(b)-fit(a);
      candidates.sort((a,b)=>compareFit(a,b)||Number(b.guide.id===goal?.id)-Number(a.guide.id===goal?.id));
      const compareBuild=MetaBuilds.compareEmblemHolders;
      let reference,unmapped=false;
      for(let start=0;start<candidates.length;){
        let end=start+1;
        while(end<candidates.length&&compareFit(candidates[start],candidates[end])===0)end++;
        const group=candidates.slice(start,end);
        const result=scan(unitsIn(group),item,request,compareBuild);
        if(result.status!=='checked')return result;
        unmapped ||= result.unmapped;
        if(result.match){
          const match={...result,guide:group.find(row=>roster(row.guide).includes(result.match.unit)).guide};
          if(recommended(match))return match;
          reference ||= match;
        }
        start=end;
      }
      if(reference)return reference;
      // A global no-use claim requires checking playable units outside the
      // actionable comps too, including units exclusive to gated comps.
      const checked=new Set(unitsIn(candidates));
      const outside=scan([...playableUnits()].filter(unit=>!checked.has(unit)),item,request,compareBuild);
      if(outside.status!=='checked')return outside;
      return {status:outside.match?'outside':outside.unmapped||unmapped?'unavailable':'none'};
    }
  };
};
