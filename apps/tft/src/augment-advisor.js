'use strict';

module.exports = function createAugmentAdvisor({Academy, CompFinder, Tracker, OfflineTracker, DATA}) {
  const stages = ['2-1', '3-2', '4-2'];
  // Reference only. Riot cycled AFK out in 18.1 and Manaflow I out in 15.1.
  const pastAugments = [
    {apiName:'reference:AFK',name:'A.F.K.',description:'You cannot take actions for three rounds. Then gain 17 gold.'},
    {apiName:'reference:Manaflow1',name:'Manaflow I',description:'Units starting combat in the back row gain 2 extra Mana per attack.'}
  ];
  const {augmentFit} = CompFinder;
  const verdictPrefixes = {take:'Take ', decent:'Decent: ', reroll:'Reroll: ', avoid:'Do not take '};
  const anvilTypes = {
    component:'components', artifact:'ornns', item:'craftables', 'completed item':'craftables',
    radiant:'radiants', 'radiant item':'radiants', emblem:'emblems'
  };
  const completedTypes = new Set(['craftables','radiants','ornns','emblems']);

  function boardTransformReason(guide, plan) {
    const carryId = guide?.mainChampion?.apiName;
    const carry = Academy.snapshot.champions.find(unit => unit.apiName === carryId);
    const name = carry?.name || guide?.mainChampion?.name;
    const unit = name && CompFinder.units(plan).find(unit => unit.apiName === carryId);
    const loss = unit ? `your ${unit.stars}-star ${name} would be gone` :
      name ? `any ${name} on your board would be gone` : 'your current champions would be gone';
    return `Replaces your whole board — ${loss}.`;
  }

  function pluralItemName(name) {
    return name.replace(/(\w+)(?= of |$)/i, '$1s');
  }

  return {
    stages,
    held(plan){return CompFinder.heldAugments(plan);},
    slots(plan){return [plan.firstAugment||plan.chosenAugments?.[0]||'',plan.chosenAugments?.[1]||'',plan.chosenAugments?.[2]||''];},
    newOffers(round){return {round,ids:['','',''],seen:[],awaiting:[false,false,false]};},
    ensure(plan){
      if(!plan.augmentOffers||!Array.isArray(plan.augmentOffers.ids))plan.augmentOffers=this.newOffers(Math.max(0,this.slots(plan).findIndex(id=>!id)));
      return plan.augmentOffers;
    },
    available(plan,offers=this.ensure(plan)){
      const excluded=new Set([...offers.ids,...(offers.seen||[]),...this.held(plan)]);
      return CompFinder.augmentOptions(stages[offers.round]).filter(a=>!a.ids.some(id=>excluded.has(id)));
    },
    replace(plan,slot){
      const offers=this.ensure(plan),id=offers.ids[slot];
      if(!id)return false;
      offers.seen=[...new Set([...(offers.seen||[]),id])].slice(-60);
      offers.ids[slot]='';
      offers.awaiting||=[false,false,false];
      offers.awaiting[slot]=true;
      return true;
    },
    enter(plan,slot,id){
      const offers=this.ensure(plan);
      if(!Number.isInteger(slot)||slot<0||slot>=offers.ids.length||!this.available(plan,offers).some(a=>a.ids.includes(id)))return false;
      offers.ids[slot]=id;
      if(offers.awaiting)offers.awaiting[slot]=false;
      return true;
    },
    eligible(augment,round){return !augment.stages?.length||augment.stages.includes(stages[round]);},
    catalog(plan,round){
      const held=this.held(plan);
      return CompFinder.augmentOptions(stages[round]).filter(a=>this.eligible(a,round)&&!a.ids.some(id=>held.includes(id)));
    },
    roundNotice(augment,round){
      return `${augment.name} is listed by Academy for ${augment.stages.join(' and ')}, not ${stages[round]}.`;
    },
    references(){
      const {augments,items}=Academy.snapshot;
      const names=new Set((augments||[]).map(a=>Academy.normalizeName(a.name)));
      const emblems=items.filter(item=>item.type==='emblems'&&item.description).map(item=>({
        apiName:'reference:'+item.apiName,name:item.name,description:item.description.trim(),item:item.apiName
      }));
      return [...pastAugments,...emblems].filter(entry=>!names.has(Academy.normalizeName(entry.name)));
    },
    referenceVerdict(entry,plan){
      if(!entry.item)return {verdict:'avoid',verdictLine:'Do not take '+entry.name,
        phrase:'Outside the current augment pool'};
      const guide=CompFinder.goalGuide(plan);
      if(!guide)return {verdict:'unavailable',verdictLine:'No live verdict for '+entry.name,
        phrase:'Live goal unavailable'};
      const fits=guide.mainItem?.apiName===entry.item||
        [...guide.finalComp,...(guide.altBuilds||[])].some(unit=>unit.items.includes(entry.item));
      return {verdict:fits?'take':'avoid',verdictLine:(fits?'Take ':'Do not take ')+entry.name,
        phrase:fits?'Emblem fits your comp':'Emblem is outside your plan'};
    },
    searchNotice(query){
      const term=Academy.normalizeName(query);
      if(!term)return 'Type an augment name to search.';
      const matches=(Academy.snapshot.augments||[]).some(a=>Academy.normalizeName(a.name).includes(term));
      return matches?'No remaining matches for this offer.':'Limited evidence · No TFT Academy entry matches this name.';
    },
    context(plan){
      const guide=CompFinder.goalGuide(plan);
      const goalPlan=Academy.requireLive?CompFinder.goalPlan(plan):plan;
      const primary=plan.activeComp?undefined:CompFinder.ranked(plan).find(row=>!row.blocked);
      const fitGuide=guide||primary?.guide;
      const targets=guide
        ? goalPlan.queue.filter(q=>!q.done)
        : primary?.remaining||[];
      const holders=Academy.equipment(goalPlan);
      const names=new Set((guide?.finalComp||[]).map(unit=>Academy.snapshot.champions.find(c=>c.apiName===unit.apiName)?.name));
      const placed=guide?goalPlan.queue.filter(q=>q.done&&names.has(holders.get(q.uid))).map(q=>q.item):
        primary?.placements.map(p=>p.item)||[];
      return {plan,guide:fitGuide,held:this.held(plan),fit:augmentFit.context(plan,fitGuide,targets,placed),
        needs:Tracker.allocate({...goalPlan,queue:targets},DATA.items).needs};
    },
    evaluate(augment,ctx,round){
      const {plan,guide,held,fit,needs}=ctx;
      const invalid=held.includes(augment.apiName);
      const offRound=!this.eligible(augment,round);
      const rounds=offRound?augment.stages.map(stage=>stages.indexOf(stage)).filter(index=>index>=0):[];
      if(augmentFit.transformsBoard(augment)){
        const reason=boardTransformReason(guide||Academy.guide(plan),plan);
        return {augment,veto:true,score:0,invalid,offRound,rounds,reasons:[{text:reason}]};
      }
      if(invalid)return {augment,reasons:[{text:'Already selected'}],invalid:true};
      const mismatch=guide&&augmentFit.damageMismatch(augment,fit);
      if(offRound)return {augment,mismatch,reasons:[{text:this.roundNotice(augment,round)}],offRound,rounds};
      if(mismatch)return {augment,mismatch,score:0,reasons:[{text:mismatch}]};
      if(!guide)return {augment,score:0,reasons:[{text:'Live goal unavailable'}]};

      const {description:text}=augment;
      const match=augmentFit.score(augment,guide,fit);
      const reasons=[{text:match.academy ?
        `Fits ${guide.title}` :
        match.points?`${match.text}${match.detail?' · '+match.detail:''}`:match.text}];
      let score=match.points;
      if(/cannot choose your carousel/i.test(text)&&Object.values(needs).some(n=>n.count>0)){
        score-=3;reasons.push({text:'Gives up choosing the carousel components you need'});
      }
      const prior=held.map(id=>CompFinder.augment(id)?.description||'').join(' ');
      if(/omnivamp/i.test(text)&&/omnivamp/i.test(prior)){
        score-=1;reasons.push({text:'Already have an Omnivamp augment'});
      }
      return {augment,score,academy:match.academy,contextual:!match.academy&&match.points>0,reasons};
    },
    compare(plan,offers=this.ensure(plan)){
      const ctx=this.context(plan),round=offers.round;
      const selected=ctx.guide;
      const rows=offers.ids.flatMap((id,slot)=>{
        const augment=CompFinder.augment(id);
        if(!augment)return [];
        return [{...this.evaluate(augment,ctx,round),slot}];
      });
      const valid=rows.filter(r=>!r.invalid&&!r.offRound&&!r.veto).sort((a,b)=>
        Number(!!b.academy)-Number(!!a.academy)||b.score-a.score||a.slot-b.slot);
      const allEntered=offers.ids.every(Boolean)&&rows.length===offers.ids.length;
      const best=valid.find(row=>!row.mismatch&&(row.academy||row.contextual&&row.score>0)),rerolls=[];
      const noFit='None of these fit your comp.';
      let action='enter',message='Enter your three offers';
      if(!Academy.isCurrent()){
        action='unknown';
        message='Live augment data unavailable. Refresh live data to compare offers.';
      }else if(!selected&&rows.length){
        action='unknown';
        message='Live goal unavailable for these offers.';
      }else if(best?.academy){
        action='take';
      }else if(allEntered){
        const unsupported=valid.filter(r=>!r.mismatch&&!r.contextual);
        if(unsupported.length&&rows.every(r=>!r.invalid&&!r.offRound)){
          const alternatives=this.available(plan,offers).filter(a=>this.eligible(a,round))
            .map(a=>this.evaluate(a,ctx,round)).filter(r=>r.academy);
          for(const row of unsupported){
            const example=alternatives.find(r=>r.augment.tier===row.augment.tier);
            if(example)rerolls.push({slot:row.slot,reason:`Same-rarity option · ${example.augment.name}`});
          }
        }
        if(rerolls.length){
          action='reroll';
          const names=rerolls.map(r=>rows.find(row=>row.slot===r.slot).augment.name);
          message=names.length===1?`Reroll ${names[0]} if available`:'Reroll a marked offer if available';
          if(!best)message=noFit+' '+message;
        }else if(best){
          action='lean';
        }else{
          action='unknown';
          message=noFit+(rows.some(r=>r.offRound)?' Check the round on the marked offer.':' Reroll if available.');
        }
      }else if(rows.length||offers.awaiting?.some(Boolean)){
        action='partial';
        message=offers.awaiting?.some(Boolean)?'Enter the replacement offer':
          rows.some(r=>r.offRound)?'Check the round on the marked offer':'Enter all three offers to compare';
      }
      for(const row of rows){
        const top=row===best&&(action==='take'||action==='lean');
        row.verdict=row.veto||row.invalid||row.offRound||row.mismatch?'avoid':
          !selected?'unavailable':
          top?'take':
          rerolls.some(r=>r.slot===row.slot)?'reroll':
          row.academy||row.contextual?'decent':'avoid';
        row.verdictLine=(verdictPrefixes[row.verdict]||'No live verdict for ')+row.augment.name;
        if(row.veto){
          row.phrase=row.reasons[0].text;
          continue;
        }
        row.phrase=row.mismatch||(row.offRound?`Wrong round — Academy lists it for ${row.augment.stages.join(' and ')}`:
          row.invalid?'Already taken':
          row.verdict==='reroll'?'Reroll this one':'No clear fit');
        if(row.invalid||row.offRound||row.mismatch||row.verdict==='reroll')continue;
        if(!selected)row.phrase='Live goal unavailable';
        else if(row.academy||row.contextual){
          row.fitPrefix=row.academy?'Fits':'Can help';
          row.fitComps=[selected];
          row.phrase=`${row.fitPrefix} ${selected.title}`;
        }else row.phrase=`No clear fit for ${selected.title}`;
      }
      if(action==='take'||action==='lean')message=best.verdictLine;
      return {rows,best,action,message,rerolls,round,goal:selected};
    },
    anvilType(augment){
      for(const sentence of (augment?.description||'').split(/[.!?\n]+/)){
        const text=sentence.trim();
        if(/^(?:after [^,]+, )?(?:immediately )?gain\b/i.test(text)){
          const grant=text.match(/\b(?:an?|\d+) (component|artifact|completed item|radiant item|radiant|emblem|item) anvils?(?: now)?(?=$|,| and\b| when you reach\b)/i);
          if(grant&&!/\bor\b/i.test(text))return anvilTypes[grant[1].toLowerCase()];
        }
        const choice=text.match(/^choose (?:1|one) of \d+ (components|artifacts|completed items|radiant items|emblems)$/i);
        if(choice)return anvilTypes[choice[1].toLowerCase().slice(0,-1)];
      }
      return '';
    },
    itemGrants(augment){
      const catalog=Academy.snapshot.items.filter(item=>completedTypes.has(item.type)&&Academy.itemMap.has(item.apiName));
      return (augment?.description||'').split(/\bgain\s+/i).slice(1).flatMap(clause=>{
        const [rewards]=clause.split(/[.!?](?=\s|$)|[;\n]/,1);
        if(/\bor\b/i.test(rewards))return [];
        return rewards.split(/\s*,\s*|\s+and\s+/i).flatMap(reward=>{
          const grant=/^(?:an?|([1-9]\d?))\s+(.+)$/i.exec(reward.replace(/^and\s+/i,'').trim());
          if(!grant)return [];
          const count=Number(grant[1]||1);
          const name=Academy.normalizeName(grant[2].replace(/(?:\s+item)?(?:\s+now)?$/i,''));
          const item=catalog.find(item=>Academy.normalizeName(item.name)===name||
            count>1&&Academy.normalizeName(pluralItemName(item.name))===name);
          return item?[{id:Academy.itemMap.get(item.apiName),name:item.name,count}]:[];
        });
      });
    },
    record(plan,slot){
      const offers=this.ensure(plan),id=offers.ids[slot],a=CompFinder.augment(id);
      if(!a||this.held(plan).includes(id))return false;
      for(const grant of this.itemGrants(a)){
        for(let copy=0;copy<grant.count;copy++){
          let row=plan.queue.find(q=>!q.done&&q.item===grant.id&&Academy.canEquip(plan,q.champion,grant.id));
          if(!row){
            row={uid:crypto.randomUUID(),item:grant.id,champion:''};
            plan.queue.push(row);
          }
          OfflineTracker.receive(plan,row);
        }
      }
      const selected=this.slots(plan);selected[offers.round]=id;plan.chosenAugments=selected;plan.firstAugment=selected[0];
      plan.augmentOffers=this.newOffers(Math.min(2,offers.round+1));return true;
    }
  };
};
