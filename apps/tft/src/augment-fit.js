'use strict';

module.exports = function createAugmentFit({Academy, DATA, byId}) {
  const manaItems = new Set(['BlueBuff', 'SpearOfShojin', 'AdaptiveHelm', 'NashorsTooth', 'ProtectorsVow']);
  const leveling = /fast\s*(8|9|10)\b/i;
  const attack = {type:'AD', stat:'Attack Damage', effect:/\battack damage\b/i, role:/^Attack\b/i, item:/^(?:DA_)?Deathblade$/};
  const magic = {type:'AP', stat:'Ability Power', effect:/\bability power\b/i, role:/^Magic\b/i, item:/^(?:DA_)?(?:RabadonsDeathcap|ArchangelsStaff)$/};
  const damageProfiles = [attack, magic];
  const board = String.raw`(?:your\s+(?:(?:whole|entire)\s+)?board|(?:champions|units|(?:each|every)\s+(?:champion|unit))\s+(?:currently\s+)?on\s+(?:your|the)\s+board|(?:fielded|deployed)\s+(?:champions|units)|all\s+(?:of\s+)?your\s+(?:champions|units))`;
  const change = String.raw`(?:transform(?:s|ed)?|replace[sd]?|turn(?:s|ed)?|convert(?:s|ed)?)`;
  const modifiers = String.raw`(?:(?:are|is|will|be|all|permanently|immediately|now)\s+)*`;
  const destination = String.raw`(?:\s+${modifiers}(?:into|with|by|to)\b|(?=,|$))`;
  const boardChange = new RegExp(String.raw`\b(?:${board}\s+${modifiers}${change}|${change}\s+${modifiers}(?:your\s+)?${board})${destination}`, 'i');
  const temporary = /\btemporar(?:y|ily)\b|\b(?:during |until (?:the end of )?|for (?:the rest of )?)(?:(?:this|the|one|1|next) )?combat\b|\bfor \d+ (?:seconds?|rounds?)\b/i;
  const isDamageDealer = (unit, profile) => profile.role.test(unit.role) && !/\bTank\b/i.test(unit.role);
  const recommendation = (guide, id) => guide?.mainAugment?.apiName === id ? 'featured' :
    guide?.augments?.some(a => a.apiName === id) ? 'listed' : '';

  function transformsBoard(augment) {
    return (augment.description || '').split(/[.!?;\n]+/).some(clause => {
      const text = clause.trim();
      return boardChange.test(text) && (/\bpermanently\b/i.test(text) || !temporary.test(text));
    });
  }

  function context(plan, guide, targets, placedItems) {
    const needed = {};
    for (const {item} of targets) {
      for (const part of byId[item]?.recipe || []) needed[part] = (needed[part] || 0) + 1;
    }
    for (const part of Object.keys(needed)) needed[part] = Math.max(0, needed[part] - (plan.owned[part] || 0));
    const champions = new Map(Academy.snapshot.champions.map(unit => [unit.apiName, unit]));
    // Evaluate what the candidate comp can use after you build it.
    const plannedCarriers = (guide?.finalComp || []).flatMap(unit => {
      const champion = champions.get(unit.apiName);
      return champion&&(unit.items.length||unit.apiName===guide.mainChampion?.apiName) ?
        [{...champion,boardIndex:unit.boardIndex}] : [];
    });
    const planItems = [...new Set([...targets.map(t => t.item), ...placedItems])];
    const mainId = guide?.mainChampion?.apiName;
    const mainRole = champions.get(mainId)?.role || guide?.mainChampion?.role;
    const mainItems = guide?.finalComp?.find(unit => unit.apiName === mainId)?.items || [];
    const mainDamage = damageProfiles.find(profile => profile.role.test(mainRole));
    // Older saved guides can outlast the champion catalog for their set.
    const itemDamage = damageProfiles.filter(profile => mainItems.some(item => profile.item.test(item)));
    const carrierDamage = damageProfiles.filter(profile => plannedCarriers.some(unit => isDamageDealer(unit, profile)));
    const damage = mainDamage || (itemDamage.length === 1 ? itemDamage[0] :
      carrierDamage.length === 1 ? carrierDamage[0] : undefined);
    return {needed, plannedCarriers, planItems, damage, style: `${guide?.style || ''} ${guide?.title || ''}`};
  }

  function damageMismatch(augment, {damage}) {
    if (!damage) return '';
    // Read granted stats. A stat mentioned as a requirement is not a grant.
    const grants = (augment.description || '').split(/\b(?:gains?|grants?|gives?|gets?|receives?)\s+/i).slice(1)
      .map(clause => clause.split(/[!?;\n]|\.(?=\s|$)|\b(?:if|when(?:ever)?|unless|while)\b/i, 1)[0]).join(' ');
    const benefits = damageProfiles.filter(profile => profile.effect.test(grants));
    return benefits.length === 1 && benefits[0] !== damage ?
      `${benefits[0].stat} doesn't help this ${damage.type} comp` : '';
  }

  function rule(augment, {needed, plannedCarriers, planItems, style}) {
    const text = augment.description || '';
    const normalized = Academy.normalizeName(text);
    const component = DATA.components.find(part => needed[part.id] && normalized.includes(Academy.normalizeName(part.name)));
    const item = planItems.map(id => byId[id]).find(item => item?.name.length > 5 && normalized.includes(Academy.normalizeName(item.name)));
    const grants = /\b(?:gain|grants?|choose|receive)\b/i.test(text);
    const casters = plannedCarriers.filter(unit => /Caster/i.test(unit.role));
    const level = Number(style.match(leveling)?.[1]);

    if (component && grants) return {points: 4, text: 'Offers a component your current targets need', detail: component.name};
    if (item && /gain|grant|holders|give|receive|choose|works/i.test(text)) {
      return {points: 5, text: 'Supports an item in your build', detail: item.name};
    }
    if (/\b(?:random (?:item )?components?|component anvils?|gain \d+ (?:item )?components?|choose \d+ of \d+ components?)\b/i.test(text) && grants) {
      const breadth = Object.values(needed).filter(Boolean).length;
      if (!breadth) return;
      if (/\bmana spent\b/i.test(text) && casters.length && planItems.some(id => manaItems.has(id))) {
        return {points: Math.min(8, 3 + casters.length + Math.floor(breadth / 3)), text: 'Component generation feeds your item plan and rewards Mana spent by the comp’s casters'};
      }
      return {points: Math.min(4, Math.ceil(breadth / 2)), text: 'Random components can fill your remaining recipes'};
    }
    if (level && /\b(?:buying|buy) XP\b|\bXP costs?\b/i.test(text)) {
      return {points: 7, text: `More efficient XP purchases help you reach level ${level}`};
    }
    if (level && /\bxp\b|\blevel up\b/i.test(text)) {
      return {points: 7, text: 'Extra XP helps reach the levels your comp needs'};
    }
    if (/\bshop rerolls?\b|\bshop refresh(?:es)?\b|\bfree rerolls?\b|duplicator/i.test(text) && /reroll/i.test(style)) {
      return {points: 5, text: 'Shop rerolls or extra copies help find your upgrades'};
    }
    if (/\bgain \d+ gold\b/i.test(text) && level && !/item|component|champion|combat/i.test(text)) {
      const payoffLevel = Number(text.match(/reach level (\d+)/i)?.[1]);
      if (payoffLevel > level) return;
      return payoffLevel ? {points: 4, text: `Gold at level ${payoffLevel} rewards your leveling route`} :
        {points: 4, text: 'Extra gold helps fund leveling'};
    }
    if (/\b(?:their holders|holders of|will always give your champions ideal items)\b/i.test(text)) return;
    if (!/\b(?:gains?|gaining|grants?|gets?|deal|have|receive|increase)\b/i.test(text)) return;
    const cost = Number(text.match(/(?:your|allied) (\d)-cost champions/i)?.[1]);
    const backRow = /back row/i.test(text);
    const eligible = plannedCarriers.filter(unit => (!cost||unit.cost===cost)&&(!backRow||unit.boardIndex>=21));
    const benefits = [
      [/\b(?:starting mana|mana regen|restore mana|gain \d+ mana)\b/i, unit => /Caster/i.test(unit.role), 'Mana helps the comp’s casters use their abilities'],
      [magic.effect, unit => isDamageDealer(unit, magic), 'Ability Power supports the comp’s magic damage dealers'],
      [attack.effect, unit => isDamageDealer(unit, attack), 'Attack Damage supports the comp’s physical damage dealers'],
      [/\battack speed\b/i, unit => /Marksman/i.test(unit.role), 'Attack Speed supports the comp’s marksmen'],
      [/\b(?:damage amp|critical strike)\b/i, unit => !/Tank/i.test(unit.role), 'Combat stats support the comp’s damage dealers'],
      [/\b(?:armor|magic resist|durability|max health)\b/i, unit => /Tank/i.test(unit.role), 'Defensive stats support the comp’s tanks']
    ];
    const benefit = benefits.find(([effect, role]) => effect.test(text) && eligible.some(role));
    if (benefit) return {points: 4, text: benefit[2], detail: [...new Set(eligible.filter(benefit[1]).map(unit => unit.name))].join(', ')};
  }

  return {
    context,
    damageMismatch,
    transformsBoard,
    recommendation,
    hasRecommendations: guide => !!(guide?.mainAugment?.apiName || guide?.augments?.length),
    score(augment, guide, fitContext) {
      if (transformsBoard(augment)) return {points: 0, text: 'Replaces your whole board'};
      const academy = recommendation(guide, augment.apiName);
      if (academy === 'featured') return {points: 18, text: 'Academy featured augment', academy};
      if (academy === 'listed') return {points: 14, text: 'Academy recommends this augment', academy};
      const match = rule(augment, fitContext);
      return match ? {...match, recommended: match.points >= 3} : {points: 0, text: 'No specific item, economy or combat match'};
    }
  };
};
