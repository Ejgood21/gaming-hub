'use strict';

// Minimal Academy fixture for Set 19 with the preceding live patch revision.
const emblem = 'DA_Pentakill19_Emblem';
const stoneplate = 'DA_GargoyleStoneplate';
const kayle = 'DA_Kayle19';
const locke = 'DA_Locke19';
const ziggs = 'DA_Ziggs19';
const nasus = 'DA_Nasus19';
const jhin = 'DA_Jhin19';

module.exports = {
  set: 19,
  patch: '19.1c',
  guides: [
    {id:'xfri2an4yte4yio', title:'PentaKayle', compSlug:'set-19-pentakayle', set:19, tier:'B',
      mainChampion:{apiName:kayle}, finalComp:[{apiName:kayle, items:[]}, {apiName:locke, items:[emblem]}]},
    {id:'kxnz6sutdpfszlz', title:'Hyperpop Reroll', compSlug:'set-19-hyperpop-reroll', set:19, tier:'A',
      mainChampion:{apiName:ziggs}, finalComp:[{apiName:ziggs, items:[]}]},
    {id:'odnhpzjbr01yftw', title:'Jazz Jhin', compSlug:'set-19-jhin-flex', set:19, tier:'A',
      mainChampion:{apiName:jhin}, finalComp:[{apiName:jhin, items:[]}, {apiName:nasus, items:[]}],
      earlyComp:[{apiName:nasus, items:[stoneplate]}]}
  ],
  champions: [
    {apiName:kayle, name:'Kayle', hexIndex:'40D', cost:4, traits:['3lj81q6y6pr1r1n']},
    {apiName:locke, name:'Locke', hexIndex:'414', cost:4, traits:['7zu3pnr90tiazfc']},
    {apiName:ziggs, name:'Ziggs', hexIndex:'444', cost:1, traits:['6z01lj5170zljhw']},
    {apiName:nasus, name:'Nasus', hexIndex:'44A', cost:2, traits:['mhgvuofqslngmpu']},
    {apiName:jhin, name:'Jhin', hexIndex:'408', cost:4, traits:['mhgvuofqslngmpu']}
  ],
  items: [
    {apiName:emblem, name:'Pentakill Emblem', type:'emblems', trait:'DA_Pentakill19',
      composition:['DA_Component_Spatula','DA_Component_BFSword']},
    {apiName:stoneplate, name:'Gargoyle Stoneplate', type:'craftables',
      composition:['DA_Component_ChainVest','DA_Component_NegatronCloak']}
  ],
  augments: [{apiName:'DA_LevelUp', name:'Level Up!', stages:['2-1'], tier:3}]
};
