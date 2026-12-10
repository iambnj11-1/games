import { artPath } from './art.js'
// Rivals. Each enemy cycles through its `moves` in order (starting at a
// random spot unless `fixedStart` is set), so players can learn the patterns.
//
// Move effect types (see src/game/combat.js):
//   { t: 'atk', n, hits }     attack the player
//   { t: 'cov', n }           gain Cover
//   { t: 'buff', s, n }       give itself a status (e.g. rep)
//   { t: 'debuff', s, n }     give the player a status (e.g. exposed, shook, bleed)
//   { t: 'drain', n }         the player gets n less Hustle next turn
//   { t: 'summon', id }       call in backup
//   { t: 'steal', n }         take the player's cash
//   { t: 'heal', n }          heal itself

export const ENEMIES = {
  corner_boy: {
    name: 'Corner Boy',
    hp: [20, 25],
    icon: 'User',
    moves: [
      { name: 'Jab', fx: [{ t: 'atk', n: 5 }] },
      { name: 'Posture Up', fx: [{ t: 'cov', n: 5 }, { t: 'atk', n: 3 }] },
      { name: 'Jab', fx: [{ t: 'atk', n: 5 }] },
    ],
  },
  bat_swinger: {
    name: 'Bat Swinger',
    hp: [28, 33],
    icon: 'Swords',
    moves: [
      { name: 'Wind Up', fx: [{ t: 'buff', s: 'rep', n: 2 }, { t: 'cov', n: 4 }] },
      { name: 'Home Run', fx: [{ t: 'atk', n: 11 }] },
      { name: 'Wild Swing', fx: [{ t: 'atk', n: 5, hits: 2 }] },
    ],
  },
  lookout_kid: {
    name: 'Lookout Kid',
    hp: [14, 18],
    icon: 'Eye',
    moves: [
      { name: 'Whistle', fx: [{ t: 'debuff', s: 'shook', n: 2 }] },
      { name: 'Rock Throw', fx: [{ t: 'atk', n: 5 }] },
      { name: 'Point You Out', fx: [{ t: 'debuff', s: 'exposed', n: 1 }, { t: 'atk', n: 3 }] },
    ],
  },
  pickpocket: {
    name: 'Pickpocket',
    hp: [18, 22],
    icon: 'Wallet',
    moves: [
      { name: 'Lift Wallet', fx: [{ t: 'atk', n: 4 }, { t: 'steal', n: 12 }] },
      { name: 'Slip Away', fx: [{ t: 'cov', n: 8 }] },
      { name: 'Shank', fx: [{ t: 'atk', n: 3 }, { t: 'debuff', s: 'bleed', n: 3 }] },
    ],
  },
  goon: {
    name: 'Crew Goon',
    hp: [36, 42],
    icon: 'UserRound',
    moves: [
      { name: 'One-Two', fx: [{ t: 'atk', n: 6, hits: 2 }] },
      { name: 'Brace', fx: [{ t: 'cov', n: 9 }] },
      { name: 'Haymaker', fx: [{ t: 'atk', n: 12 }] },
    ],
  },

  // Elites
  crooked_cop: {
    name: 'Crooked Cop',
    elite: true,
    hp: [62, 68],
    icon: 'BadgeAlert',
    fixedStart: true,
    moves: [
      { name: 'Frisk', fx: [{ t: 'debuff', s: 'exposed', n: 2 }, { t: 'atk', n: 7 }] },
      { name: 'Nightstick', fx: [{ t: 'atk', n: 14 }] },
      { name: 'Call It In', fx: [{ t: 'cov', n: 12 }, { t: 'buff', s: 'rep', n: 2 }] },
    ],
  },
  chop_shop_brute: {
    name: 'Chop Shop Brute',
    elite: true,
    hp: [72, 78],
    icon: 'Wrench',
    fixedStart: true,
    moves: [
      { name: 'Tire Iron', fx: [{ t: 'atk', n: 14 }, { t: 'junk', id: 'injury', n: 1 }] },
      { name: 'Grease Up', fx: [{ t: 'cov', n: 14 }, { t: 'heal', n: 6 }] },
      { name: 'Wrench Flurry', fx: [{ t: 'atk', n: 6, hits: 3 }] },
    ],
  },
  loan_shark: {
    name: 'Loan Shark',
    elite: true,
    hp: [58, 64],
    icon: 'Banknote',
    fixedStart: true,
    moves: [
      { name: 'Collect', fx: [{ t: 'atk', n: 9 }, { t: 'steal', n: 20 }] },
      { name: 'Interest', fx: [{ t: 'drain', n: 1 }, { t: 'junk', id: 'debt', n: 1 }] },
      { name: 'Break Legs', fx: [{ t: 'atk', n: 8, hits: 2 }] },
    ],
  },

  // Boss and backup
  kingpin: {
    name: 'The Kingpin',
    boss: true,
    hp: [130, 130],
    icon: 'Crown',
    fixedStart: true,
    moves: [
      { name: 'Call the Crew', fx: [{ t: 'summon', id: 'bodyguard' }, { t: 'cov', n: 10 }] },
      { name: 'Squeeze', fx: [{ t: 'drain', n: 1 }, { t: 'atk', n: 10 }] },
      { name: 'Gold Plated', fx: [{ t: 'atk', n: 6, hits: 3 }] },
      { name: 'Empire', fx: [{ t: 'buff', s: 'rep', n: 1 }, { t: 'cov', n: 14 }] },
      { name: 'Final Offer', fx: [{ t: 'atk', n: 20 }] },
    ],
  },
  lieutenant: {
    name: 'The Lieutenant',
    elite: true,
    hp: [86, 92],
    icon: 'UserRound',
    fixedStart: true,
    moves: [
      { name: 'Size You Up', fx: [{ t: 'cov', n: 10 }, { t: 'debuff', s: 'exposed', n: 1 }] },
      { name: 'Two-Piece', fx: [{ t: 'atk', n: 8, hits: 2 }] },
      { name: 'Rally the Block', fx: [{ t: 'buff', s: 'rep', n: 2 }, { t: 'cov', n: 8 }] },
      { name: 'Message From the Top', fx: [{ t: 'atk', n: 17 }] },
    ],
  },
  bodyguard: {
    name: 'Bodyguard',
    hp: [20, 22],
    icon: 'Shield',
    fixedStart: true,
    moves: [
      { name: 'Body Block', fx: [{ t: 'cov', n: 6 }, { t: 'atk', n: 3 }] },
      { name: 'Clothesline', fx: [{ t: 'atk', n: 6 }] },
    ],
  },
}

// ---------------------------------------------------------------- Act 2: The Docks
Object.assign(ENEMIES, {
  dockhand: {
    name: 'Dockhand',
    hp: [44, 48],
    icon: 'Hammer',
    moves: [
      { name: 'Cargo Hook', fx: [{ t: 'atk', n: 12 }] },
      { name: 'Brace', fx: [{ t: 'cov', n: 10 }, { t: 'buff', s: 'rep', n: 1 }] },
      { name: 'Heave', fx: [{ t: 'atk', n: 7, hits: 2 }] },
    ],
  },
  smuggler: {
    name: 'Smuggler',
    hp: [34, 38],
    icon: 'Package',
    moves: [
      { name: 'Grab the Bag', fx: [{ t: 'atk', n: 8 }, { t: 'steal', n: 15 }] },
      { name: 'Duck Behind Crates', fx: [{ t: 'cov', n: 12 }] },
      { name: 'Shiv', fx: [{ t: 'atk', n: 5, hits: 2 }] },
    ],
  },
  guard_dog: {
    name: 'Guard Dog',
    hp: [16, 20],
    icon: 'Skull',
    moves: [
      { name: 'Bite Bite Bite', fx: [{ t: 'atk', n: 3, hits: 3 }] },
      { name: 'Snarl', fx: [{ t: 'debuff', s: 'exposed', n: 1 }, { t: 'atk', n: 4 }] },
    ],
  },
  customs_agent: {
    name: 'Customs Agent',
    hp: [40, 44],
    icon: 'BadgeAlert',
    fixedStart: true,
    moves: [
      { name: 'Inspection', fx: [{ t: 'atk', n: 5 }, { t: 'debuff', s: 'marked', n: 2 }] },
      { name: 'Baton', fx: [{ t: 'atk', n: 11 }] },
      { name: 'Radio for Backup', fx: [{ t: 'summon', id: 'guard_dog' }, { t: 'cov', n: 8 }] },
    ],
  },
  crane_operator: {
    name: 'Crane Operator',
    elite: true,
    hp: [86, 92],
    icon: 'Wrench',
    fixedStart: true,
    moves: [
      { name: 'Line It Up', fx: [{ t: 'cov', n: 12 }, { t: 'debuff', s: 'marked', n: 1 }] },
      { name: 'Swing', fx: [{ t: 'atk', n: 9 }] },
      { name: 'Heavy Load', fx: [{ t: 'atk', n: 24 }] },
    ],
  },
  cartel_sicario: {
    name: 'Cartel Sicario',
    elite: true,
    hp: [74, 80],
    icon: 'Slice',
    fixedStart: true,
    moves: [
      { name: 'Twin Blades', fx: [{ t: 'atk', n: 6, hits: 2 }] },
      { name: 'Close In', fx: [{ t: 'debuff', s: 'bleed', n: 2 }, { t: 'cov', n: 8 }, { t: 'junk', id: 'injury', n: 1 }] },
      { name: 'Finish It', fx: [{ t: 'atk', n: 17 }] },
    ],
  },
  harbormaster: {
    name: 'The Harbormaster',
    boss: true,
    hp: [170, 170],
    icon: 'Crown',
    fixedStart: true,
    moves: [
      { name: 'Sound the Horn', fx: [{ t: 'summon', id: 'guard_dog' }, { t: 'cov', n: 12 }] },
      { name: 'Undertow', fx: [{ t: 'atk', n: 7, hits: 2 }, { t: 'debuff', s: 'marked', n: 1 }] },
      { name: 'Dock Fees', fx: [{ t: 'drain', n: 1 }, { t: 'atk', n: 11 }] },
      { name: 'Contraband', fx: [{ t: 'buff', s: 'rep', n: 1 }, { t: 'cov', n: 15 }] },
      { name: 'Sink the Evidence', fx: [{ t: 'atk', n: 22 }] },
    ],
  },
})

// ---------------------------------------------------------------- Act 3: The Tower
Object.assign(ENEMIES, {
  valet_lookout: {
    name: 'Valet Lookout',
    hp: [30, 34],
    icon: 'Car',
    moves: [
      { name: 'Key Scratch', fx: [{ t: 'atk', n: 6, hits: 2 }] },
      { name: 'Radio Upstairs', fx: [{ t: 'cov', n: 8 }, { t: 'buff', s: 'rep', n: 1 }] },
    ],
  },
  security_guard: {
    name: 'Security Guard',
    hp: [60, 66],
    icon: 'Shield',
    moves: [
      { name: 'Riot Shield', fx: [{ t: 'cov', n: 16 }, { t: 'atk', n: 6 }] },
      { name: 'Stun Baton', fx: [{ t: 'atk', n: 10 }, { t: 'debuff', s: 'shook', n: 1 }] },
      { name: 'Takedown', fx: [{ t: 'atk', n: 15 }] },
    ],
  },
  fixer: {
    name: 'Fixer',
    hp: [44, 48],
    icon: 'Banknote',
    moves: [
      { name: 'Payoff', fx: [{ t: 'atk', n: 9 }, { t: 'steal', n: 20 }] },
      { name: 'Pressure', fx: [{ t: 'debuff', s: 'shook', n: 2 }, { t: 'debuff', s: 'exposed', n: 1 }] },
      { name: 'Quiet Cut', fx: [{ t: 'atk', n: 7, hits: 2 }] },
    ],
  },
  corporate_lawyer: {
    name: 'Corporate Lawyer',
    hp: [42, 46],
    icon: 'FileLock',
    moves: [
      { name: 'Objection', fx: [{ t: 'debuff', s: 'shook', n: 2 }, { t: 'cov', n: 10 }] },
      { name: 'Billable Hours', fx: [{ t: 'drain', n: 1 }, { t: 'atk', n: 8 }] },
      { name: 'Lawsuit', fx: [{ t: 'atk', n: 14 }] },
    ],
  },
  police_commissioner: {
    name: 'Police Commissioner',
    elite: true,
    hp: [110, 116],
    icon: 'BadgeAlert',
    fixedStart: true,
    moves: [
      { name: 'Badge of Office', fx: [{ t: 'atk', n: 8 }, { t: 'junk', id: 'wanted_poster', n: 2 }] },
      { name: 'Call the Squad', fx: [{ t: 'summon', id: 'valet_lookout' }, { t: 'cov', n: 12 }] },
      { name: 'Nightstick', fx: [{ t: 'atk', n: 20 }] },
    ],
  },
  the_twins: {
    name: 'Crane Twin',
    elite: true,
    hp: [52, 56],
    icon: 'Users',
    moves: [
      { name: 'Cover Fire', fx: [{ t: 'atk', n: 6, hits: 2 }] },
      { name: 'Swap Places', fx: [{ t: 'cov', n: 14 }] },
      { name: 'Double Tap', fx: [{ t: 'atk', n: 13 }] },
    ],
  },
  councilman_crane: {
    name: 'Councilman Crane',
    boss: true,
    hp: [200, 200],
    icon: 'Crown',
    fixedStart: true,
    moves: [
      { name: 'Press Conference', fx: [{ t: 'heal', n: 12 }, { t: 'cov', n: 15 }] },
      { name: 'Security!', fx: [{ t: 'summon', id: 'valet_lookout' }, { t: 'cov', n: 10 }] },
      { name: 'Executive Order', fx: [{ t: 'drain', n: 1 }, { t: 'atk', n: 10 }, { t: 'debuff', s: 'shook', n: 1 }] },
      { name: 'Smear Campaign', fx: [{ t: 'atk', n: 8, hits: 2 }] },
    ],
    phase2: {
      text: 'The evidence goes public. Councilman Crane drops the act.',
      moves: [
        { name: 'Cane Sword', fx: [{ t: 'atk', n: 14 }, { t: 'debuff', s: 'bleed', n: 2 }] },
        { name: 'Desperate Lunge', fx: [{ t: 'atk', n: 8, hits: 3 }] },
        { name: 'Last Bribe', fx: [{ t: 'cov', n: 12 }, { t: 'buff', s: 'rep', n: 2 }] },
        { name: 'Fall From Grace', fx: [{ t: 'atk', n: 26 }] },
      ],
    },
  },
})

// Attach pictures from src/data/art.js.
for (const id of Object.keys(ENEMIES)) ENEMIES[id].art = artPath('enemies', id)

// Encounter groups by difficulty. Each is a list of enemy ids fought together.
export const ENCOUNTERS = {
  // Early floors: one rival at a time so new players can learn the ropes.
  easy: [['corner_boy'], ['lookout_kid'], ['pickpocket'], ['bat_swinger']],
  normal: [
    ['goon'],
    ['lookout_kid', 'lookout_kid'],
    ['corner_boy', 'lookout_kid'],
    ['bat_swinger', 'pickpocket'],
    ['corner_boy', 'corner_boy'],
    ['goon', 'lookout_kid'],
  ],
  elite: [['crooked_cop'], ['chop_shop_brute'], ['loan_shark']],
  boss: [['kingpin']],
}

// Act 2 encounter groups.
export const ENCOUNTERS_ACT2 = {
  easy: [['dockhand'], ['smuggler'], ['customs_agent'], ['guard_dog', 'guard_dog']],
  normal: [
    ['dockhand'],
    ['customs_agent'],
    ['smuggler', 'guard_dog'],
    ['dockhand', 'guard_dog'],
    ['smuggler', 'smuggler'],
    ['guard_dog', 'guard_dog', 'guard_dog'],
  ],
  elite: [['crane_operator'], ['cartel_sicario']],
  boss: [['harbormaster']],
}

// Act 3 encounter groups.
export const ENCOUNTERS_ACT3 = {
  easy: [['valet_lookout'], ['fixer'], ['corporate_lawyer']],
  normal: [
    ['security_guard'],
    ['fixer', 'valet_lookout'],
    ['corporate_lawyer', 'valet_lookout'],
    ['valet_lookout', 'valet_lookout', 'valet_lookout'],
    ['security_guard', 'valet_lookout'],
    ['fixer', 'corporate_lawyer'],
  ],
  elite: [['police_commissioner'], ['the_twins', 'the_twins']],
  boss: [['councilman_crane']],
}
