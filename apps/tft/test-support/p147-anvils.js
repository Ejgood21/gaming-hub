'use strict';

const academy = require('../data/academy-18.3b.json');

const patch='19.2b';
const updated='2026-12-28 09:08:45.389Z';
const jeweled='DA_JeweledGauntletRadiant';
const stoneplate='DA_GargoyleStoneplate_Radiant';
const justice='DA_HandOfJusticeRadiant';
const warmogs='DA_WarmogsArmorRadiant';
const lichBane='DA_Artifact_LichBane';

// The itemized carry and tank targets from the live Renegade Reroll guide.
const guide={
  id:'renegade-reroll',title:'Renegade Reroll',compSlug:'set-19-renegade-reroll',set:19,tier:'A',
  mainChampion:{apiName:'DA_Qiyana19'},
  carousel:['DA_HandOfJustice','DA_Component_SparringGloves','DA_Component_BFSword','DA_Component_ChainVest'].map(apiName=>({apiName})),
  finalComp:[
    {apiName:'DA_Gragas19',boardIndex:0,items:['DA_GargoyleStoneplate','DA_SpiritVisage','DA_Crownguard']},
    {apiName:'DA_Qiyana19',boardIndex:1,items:['DA_HandOfJustice','DA_EdgeOfNight','DA_Deathblade']},
    {apiName:'DA_Evelynn19',boardIndex:2,items:['DA_JeweledGauntlet','DA_RabadonsDeathcap','DA_HandOfJustice']}
  ]
};
const assets={
  ...academy,set:19,patch,sourceUpdated:updated,guides:[guide],
  champions:[
    {apiName:'DA_Gragas19',name:'Gragas',cost:2,role:'Magic Tank'},
    {apiName:'DA_Qiyana19',name:'Qiyana',cost:2,role:'Attack Fighter'},
    {apiName:'DA_Evelynn19',name:'Evelynn',cost:3,role:'Magic Fighter'}
  ]
};
const tiers={items_tierlists:[
  {set:19,type:'radiants',updated:'2026-11-21 11:46:12.336Z',tier:{S:[stoneplate],B:[jeweled]}},
  {set:19,type:'radiants',updated,tier:{S:[jeweled,warmogs],A:[justice],B:[stoneplate]}},
  {set:19,type:'ornns',updated,tier:{A:[lichBane]}}
]};
const metadata={nodes:[{data:[{patch:1},patch]},{data:[{lastUpdated:1},updated]}]};

module.exports={assets,guide,patch,tiers,metadata,jeweled,stoneplate,justice,warmogs,lichBane};
