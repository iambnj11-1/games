// All the numbers and content for South Cannon Kings live here.
// Change a number, save, and the game uses it. Rules are in rules.js.

const art = p => `${import.meta.env?.BASE_URL ?? '/'}art/${p}`

// The three leaders. aim = base hit chance, mob = tiles per move,
// dmg = damage range, ammo = shots before a reload.
export const CREW = [
  { id: 'mack', name: 'Mack', full: 'Marcus "Mack" Vance', role: 'Muscle', color: '#4a9bf0',
    hp: 10, aim: 65, mob: 5, dmg: [3, 5], ammo: 3, pic: art('crew/mack.webp'),
    blurb: 'Mechanic. Takes a beating, hits hard.' },
  { id: 'dlo', name: 'D-Lo', full: 'Devon "D-Lo" Brooks', role: 'Fixer', color: '#4a9bf0',
    hp: 8, aim: 75, mob: 5, dmg: [3, 4], ammo: 4, pic: art('crew/dlo.webp'),
    blurb: 'Steady hands. Best shot on the crew.' },
  { id: 'zay', name: 'Zay', full: 'Isaiah "Zay" Carter', role: 'Runner', color: '#4a9bf0',
    hp: 7, aim: 68, mob: 7, dmg: [2, 4], ammo: 3, pic: art('crew/zay.webp'),
    blurb: 'Fast. Gets around cover to flank.' },
]

// Enemy types. melee = can only hit next to you, but ignores cover.
export const ENEMIES = {
  k: { kind: 'lookout', name: 'Corner Boy', hp: 5, aim: 58, mob: 6, dmg: [2, 3], ammo: 2, pic: art('enemies/corner_boy.webp'),
       tip: 'Weak but quick. Runs for cover.' },
  g: { kind: 'goon', name: 'Goon', hp: 7, aim: 62, mob: 5, dmg: [2, 4], ammo: 3, pic: art('enemies/goon.webp'),
       tip: 'Tougher. Holds cover and shoots.' },
  x: { kind: 'bat', name: 'Bat Swinger', hp: 8, aim: 85, mob: 6, dmg: [3, 5], ammo: 0, melee: true, pic: art('enemies/bat_swinger.webp'),
       tip: 'Rushes you. Only hits up close, but cover will not help.' },
  B: { kind: 'boss', name: 'Big Wrench', hp: 18, aim: 68, mob: 4, dmg: [3, 5], ammo: 4, armor: 1, boss: true, pic: art('enemies/chop_shop_brute.webp'),
       tip: 'Boss. Armor: takes 1 less damage from every hit.' },
}

// Map legend: . ground   # wall (full cover)   C car (full)   d dumpster (full)
//             h crates (half cover)   b low wall (half)
//             M D Z = where Mack, D-Lo, Zay start;   k g x B = enemies (see ENEMIES)
export const MISSIONS = [
  {
    id: 'corner', name: 'Corner Clean-up', place: 'Eastside corner', pic: art('ops/corner.webp'),
    brief: 'A Locos crew moved onto our corner. Push them off.', cash: 400, risk: 1,
    map: [
      '##..g..##',
      '#g.bbb..#',
      '.k.....k.',
      '...h...h.',
      '.........',
      '..CC..dd.',
      '.........',
      '.h..b..h.',
      '.........',
      '..b.....b',
      '..M.D.Z..',
    ],
  },
  {
    id: 'chop', name: 'Cold Parts', place: 'Riverside chop lot', pic: art('ops/chop.webp'),
    brief: 'They are stripping cars that belong to us. Clear the lot.', cash: 600, risk: 2,
    map: [
      '#CC...CC#',
      '.g..x..g.',
      '..h...h..',
      '.dd...b..',
      '....k....',
      '..CC..CC.',
      '.........',
      '.b..h..b.',
      '.........',
      'h.......h',
      '...MDZ...',
    ],
  },
  {
    id: 'fence', name: 'Fence Night', place: 'Fence compound', pic: art('ops/fence.webp'),
    brief: 'The fence sold us out. His yard is full of hired help.', cash: 800, risk: 2,
    map: [
      '####.####',
      '#g..x..g#',
      '#.bb.bb.#',
      '....g....',
      '.k.....k.',
      '.h.CCC.h.',
      '.........',
      '..d...d..',
      '.h.....h.',
      '.........',
      '..M.D.Z..',
    ],
  },
  {
    id: 'boss', name: 'The Chop Shop', place: "Big Wrench's garage", pic: art('ops/boss.webp'), boss: true,
    brief: 'Big Wrench runs the whole Eastside chop game. Take him down and the block is ours.', cash: 1200, risk: 3,
    map: [
      '##.....##',
      '#.g.B.g.#',
      '#.bbbbb.#',
      '#.......#',
      '..x...k..',
      '.CC...CC.',
      '.........',
      '..h.d.h..',
      '.........',
      '.b.....b.',
      '...MDZ...',
    ],
  },
]

// Armory upgrades bought at HQ. They apply to the whole crew.
export const UPGRADES = [
  { id: 'guns', name: 'Better pieces', text: '+1 damage on every shot', cost: 500 },
  { id: 'vests', name: 'Vests', text: '+2 max health', cost: 400 },
  { id: 'mags', name: 'Bigger mags', text: '+1 shot before reloading', cost: 300 },
]

export const START_CASH = 300
export const DAYS_PER_OP = 3

// Rules numbers.
export const RULES = {
  apPerTurn: 2,
  cover: { half: 20, full: 40 },
  hideBonus: 20,          // extra defense while hiding
  closeRange: 2,          // tiles; bonus to hit when this close
  closeBonus: 15,
  longRange: 7,           // tiles; past this, -4% per tile
  longPenalty: 4,
  baseCrit: 10,
  flankCrit: 40,          // extra crit chance when the target has no cover
  critBonus: 2,           // extra damage on a crit
  minHit: 5,
  maxHit: 95,
}
