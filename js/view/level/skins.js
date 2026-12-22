// Three looks for every theme, so floor after floor is not the same place: other stone, other dressing, water, ash or frost on the ground.
// Only colours and pieces that are there anyway. plan.look (0, 1, 2) says which; floors that follow each other never have the same one.
// pal: colours that differ from the theme. look: changes to the floor recipe (shell.js LOOK). mood: changes to the light (lights.js MOOD).
// flood: [how high the water stands 0..1, deep colour, sheen colour]. Ash, frost and bone dust are 'moss' of another colour (pal.moss, look.moss).
// wall: [[piece, weight], ...] stands against walls, share = how many wall spots get one. foot: small things at the foot of the walls. swap: other pieces for what the plan put there.
export const SKINS = {
  crypt: [
    { name: 'ossuary', pal: { wall: '#7b7468', wall2: '#676056', floor: '#69645b', floor2: '#77705f', trim: '#a0937a', rock: '#5a544c', dirt: '#4a4030', moss: '#4a4a34' }, look: { moss: 0.06 }, mood: { wet: 0.25, key: '#d6d6de' }, wall: [['bones', 5], ['banner', 1]], share: 0.2, foot: [['skulls', 5], ['candles', 3], ['rubble', 1]], feet: 0.16, swap: { rubble: 'skulls' } },
    { name: 'flooded', pal: { wall: '#5c6a6c', wall2: '#4c585a', floor: '#566264', floor2: '#5e6658', trim: '#7c8476', rock: '#445052', dirt: '#2c3632', moss: '#3a5a3a', cloth: '#2c4648' }, look: { moss: 0.75 }, mood: { wet: 1, key: '#b8d4e2' }, flood: [0.62, '#0a1a1c', '#5a8890'], wall: [['chains', 2], ['banner', 1]], share: 0.07, foot: [['rubble', 3], ['skulls', 1]], feet: 0.1, swap: { candles: 'rubble' } },
    { name: 'roots', pal: { wall: '#675f52', wall2: '#564e42', floor: '#5f5a50', floor2: '#665a48', trim: '#857a62', rock: '#51483c', dirt: '#4a3826', moss: '#53642c', cloth: '#4c4422' }, look: { moss: 0.95, crack: 0.3 }, mood: { wet: 0.5, shaft: '#cfe0b4', key: '#d2dcd4' }, wall: [['roots', 1]], share: 0.24, foot: [['rubble', 4], ['shrooms', 1]], feet: 0.18, swap: { banner: 'roots', statue: 'tree', skulls: 'rubble' } },
  ],
  hell: [
    { name: 'foundry', pal: { wall: '#6a5248', wall2: '#58443c', floor: '#625854', floor2: '#665650', trim: '#806050', rock: '#503c34', metal: '#50505a', rust: '#8a4626' }, wall: [['chains', 3], ['banner', 1]], share: 0.16, foot: [['skulls', 1], ['rubble', 1]], feet: 0.06 },
    { name: 'ash', pal: { wall: '#625c5a', wall2: '#524c4a', floor: '#565250', floor2: '#5e5852', trim: '#7a7068', rock: '#4c4644', dirt: '#5a5450', moss: '#8c867e' }, look: { crack: 0.35, moss: 0.8 }, mood: { ember: null, wet: 0, key: '#dedcdc' }, wall: [['chains', 1], ['bones', 2]], share: 0.09, foot: [['skulls', 4], ['rubble', 3]], feet: 0.16, swap: { cage: 'spike' } },
    { name: 'obsidian', pal: { wall: '#3e3c44', wall2: '#32303a', floor: '#46444b', floor2: '#4e4748', trim: '#5e5450', rock: '#46444d', dirt: '#241c1c', cap: '#1e1c22' }, look: { moss: 0, tilt: 0.02 }, mood: { wet: 1.3, key: '#d8d6de', emberK: 0.6 }, wall: [['chains', 1]], share: 0.05, foot: [['shards', 4], ['rubble', 1]], feet: 0.16, swap: { rubble: 'shards', skulls: 'shards' } },
  ],
  abyss: [
    { name: 'court', pal: { wall: '#77727a', wall2: '#625e68', floor: '#6c6970', floor2: '#7a726a', trim: '#9a8d78', cloth: '#4a2468' }, look: { moss: 0.08, crack: 0.1 }, mood: { wet: 0.8 }, wall: [['banner', 3]], share: 0.14, foot: [['candles', 2], ['rubble', 2]], feet: 0.1, swap: { shards: 'candles', crystal: 'statue' } },
    { name: 'crystal', pal: { wall: '#565068', wall2: '#464058', floor: '#565266', floor2: '#5e5668', trim: '#80749a', rock: '#443e56', dirt: '#342e48', moss: '#5a3c8c' }, look: { moss: 0.6, crack: 0.3 }, mood: { wet: 0.9 }, foot: [['shards', 6], ['rubble', 1]], feet: 0.26, swap: { statue: 'crystal', banner: 'chains' } },
    { name: 'frost', pal: { wall: '#5a6a78', wall2: '#4a5866', floor: '#4e5a64', floor2: '#58626c', trim: '#8c9aa4', rock: '#44525e', dirt: '#5c6c78', moss: '#8ba0ae', cloth: '#22406a' }, look: { moss: 0.5 }, mood: { wet: 0.6, key: '#d2e2f0' }, wall: [['banner', 1], ['chains', 1]], share: 0.06, foot: [['rubble', 4], ['shards', 1]], feet: 0.14 },
  ],
  blight: [
    { name: 'fungus', wall: [['roots', 1]], share: 0.06, foot: [['shrooms', 1]], feet: 0.2 },
    { name: 'bog', pal: { wall: '#565c50', wall2: '#484e42', floor: '#565a4c', floor2: '#5a5440', rock: '#4a5044', dirt: '#30301e', moss: '#3e5a24' }, look: { moss: 1 }, mood: { wet: 1, key: '#d4e2c8' }, flood: [0.6, '#10160a', '#7c8c3c'], wall: [['roots', 1]], share: 0.12, foot: [['roots', 1], ['rubble', 2]], feet: 0.06, swap: { capshroom: 'tree', shrooms: 'rubble' } },
    { name: 'withered', pal: { wall: '#70604c', wall2: '#5c4e3e', floor: '#6a5e4c', floor2: '#746248', trim: '#8c7654', rock: '#62523e', dirt: '#5c4228', moss: '#8a6a24', wood: '#6a5038' }, look: { moss: 0.7 }, mood: { wet: 0.15, key: '#ecdcc4', shaft: '#f0d8a0' }, wall: [['roots', 1]], share: 0.26, foot: [['roots', 1], ['rubble', 2]], feet: 0.1, swap: { shrooms: 'roots', sac: 'tree', capshroom: 'tree' } },
  ],
  dread: [
    { name: 'chapel', pal: { trim: '#a08c6c' }, wall: [['banner', 3]], share: 0.16, foot: [['candles', 5]], feet: 0.13 },
    { name: 'bloodwell', pal: { wall: '#54484e', wall2: '#463a40', floor: '#564c50', floor2: '#5e5050', rock: '#46383c', dirt: '#2c1418', moss: '#5e1420' }, look: { moss: 0.8 }, mood: { wet: 1 }, flood: [0.5, '#1a0206', '#7a1c22'], wall: [['chains', 1]], share: 0.14, foot: [['skulls', 1]], feet: 0.06, swap: { candles: 'skulls' } },
    { name: 'pale', pal: { wall: '#74707a', wall2: '#605c66', floor: '#6c6a72', floor2: '#787078', trim: '#a8a098', rock: '#5c5862', dirt: '#5c585c', moss: '#7c767e' }, look: { moss: 0.65 }, mood: { wet: 0.2, key: '#d4d8e4' }, wall: [['bones', 3], ['chains', 1]], share: 0.14, foot: [['skulls', 4], ['candles', 1]], feet: 0.14 },
  ],
};
/** The look of a plan: its entry above, or an empty one (town). */
export const skinOf = (plan) => SKINS[plan.theme]?.[plan.look | 0] || {};
/** Name under which colours and coloured pieces of this look are kept: 'crypt~1'. */
export const skinId = (plan) => (SKINS[plan.theme] ? `${plan.theme}~${plan.look | 0}` : plan.theme);
export const baseOf = (id) => id.split('~')[0];
