'use strict';

// BunnyMuffins Set 19 opener notes from Dec 11, 2026, mapped to Academy IDs.
const vayne = 'DA_Vayne19';
const nasus = 'DA_Nasus19';

module.exports = {
  set: 19,
  patch: '19.1d',
  source: 'https://bunnymuffins.lol/openers/',
  hardForce: [
    {comp: 'set-19-ahri-alune', unit: 'DA_Alune19', text: 'With Alune and an item ready for her, consider committing to Alune AP Flex.'},
    {comp: 'set-19-ad-juggs-vayne', unit: vayne, text: 'With Vayne and an item ready for her, consider committing to Trickshot Vayne.'},
    {comp: 'set-19-vayne-graves', unit: vayne, text: 'With Vayne and an item ready for her, consider committing to Vayne Graves.'}
  ],
  emblems: [
    {emblem: 'DA_Pentakill19_Emblem', comp: 'set-19-pentakayle', text: 'Pentakill Emblem → 7 Pentakill'},
    {emblem: 'DA_Bodyguard19_Emblem', comp: 'set-19-renata-guards', text: 'Bodyguard Emblem → Renata Reroll'}
  ],
  rerolls: [
    {comp: 'set-19-jhin-flex', unit: nasus, stars: 2, item: 'DA_GargoyleStoneplate',
      text: 'Nasus 2 + Gargoyle Stoneplate → Classical Jhin'},
    {comp: 'set-19-gu-feng', unit: 'DA_Xayah19', text: 'If you found Xayah by 3-1, consider Gu Feng.'},
    {comp: 'set-19-hyperpop-reroll', unit: 'DA_Ziggs19', stars: 2, text: 'Ziggs 2 → Hyperpop'},
    {comp: 'set-19-samira-qiyana', unit: 'DA_Qiyana19', text: 'Qiyana → Qiyana Reroll'}
  ],
  augmentRoutes: [],
  apArtifacts: [],
  econAugments: [
    'DA_CapitalGainsI', 'DA_CapitalGainsII', 'DA_MoneyHungry_NotBroken', 'DA_TradeSector',
    'DA_Epoch', 'DA_PatienceIsAVirtue', 'DA_LevelUp', 'DA_SilverSpoon'
  ],
  stageFour: [],
  directional: 'Only consider a lose streak with a 2-1 econ augment.',
  slams: [],
  components: [],
  tempo: 'Play for a win streak and slam useful items early to keep it.',
  itemAugment: 'Favor a 2-1 item augment when your opener can play for tempo.',
  holds: {}
};
