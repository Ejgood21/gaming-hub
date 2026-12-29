'use strict';

module.exports = function createPlanAdvisor(model) {
  const {Academy, MetaBuilds, QuickImport, byId} = model;
  const matches=(target,item)=>target===item||Academy.itemMatches(target,item);
  function take(items,item,match){
    const at=items.findIndex(target=>match(target,item));
    if(at<0)return false;
    items.splice(at,1);
    return true;
  }
  function legal(items,unit){
    if(items.reduce((slots,item)=>slots+Academy.slotCost(item),0)>3)return false;
    const occupied=new Map();
    return items.every(item=>{
      const info=Academy.itemInfo(item);
      const base=Academy.baseItem(item);
      if(occupied.has(base)&&(info?.unique||occupied.get(base)))return false;
      if(info?.type==='emblems'&&unit?.traitKeys?.includes(info.trait))return false;
      occupied.set(base,!!info?.unique);
      return true;
    });
  }
  function variants(guide,unit){
    if(!unit)return [];
    const academyVariants=(rows,priority)=>(rows||[]).filter(row=>row.apiName===unit.apiName).map(row=>({
      source:'academy',priority,items:row.items.map(id=>Academy.itemMap.get(id))
    }));
    const live=MetaBuilds.dataFor({champion:unit.apiName});
    return [
      ...academyVariants(guide?.finalComp,1),
      ...academyVariants([...(guide?.altBuilds||[]),...(guide?.earlyComp||[]),
        ...(guide?.levelUpUnits||[]),...(guide?.maxCap||[])],3),
      ...(live?MetaBuilds.referenceBuilds(unit.apiName,live):[]).map(build=>({
        ...build,source:'meta',priority:{S:2,A:4,B:5,C:6,D:7}[build.tier],items:build.ids
      }))
    ].filter(build=>build.items.length&&build.items.every(id=>byId[id])&&legal(build.items,unit));
  }
  const equal=(a,b)=>a===b;
  /* Academy defines the plan. MetaTFT can propose an explicit, reversible
     adjustment around items the player has actually equipped. */
  return {
    same(a,b){return Academy.normalizeName(a)===Academy.normalizeName(b);},
    equipped(plan,name){const holders=Academy.equipment(plan);return plan.queue.filter(q=>q.done&&this.same(holders.get(q.uid)||'',name));},
    assignment(plan,received,champion){
      const {CompFinder,DecisionPlanner}=model;
      if(!champion)return {received,champion,kept:[],adopted:[],displaced:[]};
      const unit=MetaBuilds.champion(champion);
      if(!legal([received.item],unit))return null;
      const guide=CompFinder.goalGuide(plan)||Academy.guide(plan);
      const pending=DecisionPlanner.pending(plan,champion).map(row=>row.item);
      const holders=Academy.equipment(plan);
      const equipped=plan.queue.filter(row=>row.done&&this.same(holders.get(row.uid)||'',champion));
      const owned=equipped.filter(row=>row.uid!==received.uid);
      const available=plan.queue.filter(row=>row.done&&row.uid!==received.uid&&
        !row.manualHolder&&!row.champion&&!holders.get(row.uid));
      const known=variants(guide,unit);
      const strength=row=>Math.min(8,...known.filter(build=>build.items.some(item=>matches(item,row.item))).map(build=>build.priority));
      const strongest=owned.map(row=>({row,strength:strength(row)}))
        .sort((a,b)=>a.strength-b.strength||(a.row.recommendedOrder??Infinity)-(b.row.recommendedOrder??Infinity)).map(({row})=>row);

      // Keep the most established equipped items when the full set cannot fit.
      const fallback={source:'manual',priority:8,kept:[],adopted:[],displaced:[],remaining:[],retained:0,missing:0};
      const fallbackItems=[received.item];
      for(const row of strongest){
        if(legal([...fallbackItems,row.item],unit)){
          fallbackItems.push(row.item);
          fallback.kept.push(row);
        }else fallback.displaced.push(row);
      }
      const targets=[...pending];
      if(!take(targets,received.item,equal))take(targets,received.item,matches);
      for(const item of targets){
        if(!legal([...fallbackItems,item],unit))continue;
        fallbackItems.push(item);
        fallback.remaining.push(item);
      }
      function adopt(remaining,completed){
        const adopted=[];
        for(const row of available){
          const targets=[...remaining];
          if(!take(targets,row.item,equal)&&!take(targets,row.item,matches))continue;
          if(!legal([...completed,...adopted.map(row=>row.item),row.item,...targets],unit))continue;
          remaining.splice(0,remaining.length,...targets);
          adopted.push(row);
        }
        return adopted;
      }
      fallback.adopted=adopt(fallback.remaining,[received.item,...fallback.kept.map(row=>row.item)]);

      const current={source:'current',priority:0,items:[...equipped.map(row=>row.item),...pending]};
      const fitted=[];
      for(const build of [current,...known]){
        const remaining=[...build.items];
        if(!take(remaining,received.item,equal)&&!take(remaining,received.item,matches))continue;
        const kept=[],unmatched=[];
        for(const row of strongest)(take(remaining,row.item,equal)?kept:unmatched).push(row);
        const displaced=[];
        for(const row of unmatched)(take(remaining,row.item,matches)?kept:displaced).push(row);
        const completed=[received.item,...kept.map(row=>row.item)];
        if(kept.length<fallback.kept.length||!legal([...completed,...remaining],unit))continue;
        const adopted=adopt(remaining,completed);
        const prior=[...pending];
        const retained=remaining.filter(item=>take(prior,item,equal)).length;
        fitted.push({...build,kept,adopted,displaced,remaining,retained,missing:DecisionPlanner.missing(remaining,plan.owned)});
      }
      fitted.push(fallback);
      fitted.sort((a,b)=>b.kept.length-a.kept.length||b.adopted.length-a.adopted.length||a.priority-b.priority||
        b.retained-a.retained||a.missing-b.missing||(b.score||0)-(a.score||0)||(b.games||0)-(a.games||0));
      const choice=fitted[0];
      const queueChanged=pending.length!==choice.remaining.length||!MetaBuilds.fits(pending,choice.remaining);
      return {...choice,received,champion,queueChanged};
    },
    applyAssignment(plan,choice){
      const {DecisionPlanner}=model;
      const {received,champion,kept,adopted,displaced,remaining,queueChanged}=choice;
      const guide=Academy.guide(plan);
      for(const row of [received,...kept,...adopted]){
        row.champion=champion;
        row.manualHolder=true;
      }
      for(const row of [received,...adopted])row.sourceComp=champion?guide?.title||'':'';
      if(champion)received.unlinked=false;
      for(const row of displaced){
        row.champion='';
        row.manualHolder=true;
        row.sourceComp='';
      }
      if(queueChanged){
        const source=choice.source==='current'?'manual':choice.source;
        DecisionPlanner.applyBuild(plan,{champion,source,remaining});
      }
    },
    suggest(plan,name){
      const {DecisionPlanner, CompFinder}=model;
      const guide=Academy.currentGuide(plan),equipped=DecisionPlanner.equipped(plan,name),targets=DecisionPlanner.pending(plan,name);
      if(!guide||!equipped.length||!targets.length)return null;
      if(equipped.reduce((n,id)=>n+CompFinder.slotCost(id),0)>=3)return {champion:name,equipped,remaining:[],kind:'full'};
      const baseline=Academy.build(guide).entries.filter(q=>DecisionPlanner.same(q.champion,name)).map(q=>q.item);
      if(DecisionPlanner.subtract(baseline,equipped)!==null)return null;
      const options=DecisionPlanner.builds(plan,name),best=options[0];if(!best)return null;
      const ids=targets.map(q=>q.item),current=options.find(b=>b.remaining.length===ids.length&&MetaBuilds.fits(b.remaining,ids));
      if(current&&(current===best||best.missing>=current.missing-2))return null;
      return best;
    },
    apply(plan,choice){model.DecisionPlanner.applyBuild(plan,choice);return true;},
    restoreAcademy(plan){
      const guide=Academy.currentGuide(plan);if(!guide)return;
      QuickImport.replace(plan,{guide,entries:Academy.build(guide).entries,priorities:Academy.priorities(guide)},plan.activeComp.code);
    }
  };
};
