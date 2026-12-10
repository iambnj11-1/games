import { artPath } from './art.js'
// Random Street Events. Each choice runs a list of `ops` on the run
// (see applyOps in src/game/run.js).
//
//   { op: 'cash', n }              gain (or lose, if negative) cash
//   { op: 'hp', n }                heal (or take damage, if negative; never below 1)
//   { op: 'maxHp', n }             change max HP
//   { op: 'upgradeRandom', n }     upgrade n random cards
//   { op: 'gear' }                 gain a random piece of Gear
//   { op: 'card', rarity }         add a random card of that rarity
//   { op: 'remove' }               choose a card to remove
//   { op: 'junk', id }             add a junk card (see Junk in cards.js)
//   { op: 'fight', tier }          start a fight ('normal' or 'elite')
//   { op: 'gamble', chance, win, lose }   coin flip between two op lists

export const EVENTS = [
  {
    id: 'dice',
    title: 'Back-Alley Dice',
    icon: 'Dices',
    text: 'Three guys crouched behind the laundromat, a stack of bills between them. "You rollin\' or you watchin\'?"',
    choices: [
      {
        label: 'Roll for $50',
        detail: '50% chance to win $70. Otherwise lose your $50.',
        require: { cash: 50 },
        ops: [{ op: 'gamble', chance: 0.5, win: [{ op: 'cash', n: 70 }], lose: [{ op: 'cash', n: -50 }] }],
        win: 'Snake eyes for them, sevens for you. You walk off $70 up.',
        lose: 'The dice hate you tonight. $50 gone.',
      },
      { label: 'Walk away', detail: 'Nothing happens.', ops: [], result: 'Not tonight. You keep moving.' },
    ],
  },
  {
    id: 'doc',
    title: 'Underground Doc',
    icon: 'Stethoscope',
    text: 'A former surgeon runs a clinic out of a basement. Cash only, no questions.',
    choices: [
      {
        label: 'Full patch-up ($60)',
        detail: 'Pay $60. Heal to full HP.',
        require: { cash: 60 },
        ops: [{ op: 'cash', n: -60 }, { op: 'hp', n: 999 }],
        result: 'Stitched up clean. You feel brand new.',
      },
      {
        label: 'Experimental shot',
        detail: 'Lose 6 HP. Gain 6 max HP.',
        ops: [{ op: 'hp', n: -6 }, { op: 'maxHp', n: 6 }],
        result: 'It burns going in. Then it makes you stronger.',
      },
      { label: 'Leave', detail: 'Nothing happens.', ops: [], result: 'You don\'t trust needles from strangers.' },
    ],
  },
  {
    id: 'old_head',
    title: 'Old Head on the Stoop',
    icon: 'Armchair',
    text: 'An old man who ran these blocks back in the day waves you over. "Sit down, youngblood. Let me tell you how it really works."',
    choices: [
      {
        label: 'Listen',
        detail: 'Upgrade 2 random cards.',
        ops: [{ op: 'upgradeRandom', n: 2 }],
        result: 'Two hours of stories. Somewhere in there, real game.',
      },
      {
        label: 'Ask for a loan',
        detail: 'Gain $100. Add a Debt (junk) to your deck.',
        ops: [{ op: 'cash', n: 100 }, { op: 'junk', id: 'debt' }],
        result: '"Pay me back when you\'re king." He means it.',
      },
    ],
  },
  {
    id: 'stash',
    title: 'Rival Crew\'s Stash',
    icon: 'Package',
    text: 'A duffel bag stuffed behind a dumpster. Somebody will come back for this, and soon.',
    choices: [
      {
        label: 'Grab it and run',
        detail: 'Gain a random piece of Gear. Lose 10 HP.',
        ops: [{ op: 'gear' }, { op: 'hp', n: -10 }],
        result: 'You catch a bottle to the back on the way out, but the bag is yours.',
      },
      {
        label: 'Wait for the owner',
        detail: 'Fight a Crew Goon pack. Win and keep the bag.',
        ops: [{ op: 'fight', tier: 'normal', bonus: 'gear' }],
        result: 'Footsteps. Here they come.',
      },
      { label: 'Leave it', detail: 'Nothing happens.', ops: [], result: 'Not worth the heat.' },
    ],
  },
  {
    id: 'tattoo',
    title: 'Tattoo Parlor',
    icon: 'PenTool',
    text: 'Neon sign buzzing. The artist cracks her knuckles. "Covering something up?"',
    choices: [
      {
        label: 'Cover-up ($30)',
        detail: 'Pay $30. Remove a card from your deck.',
        require: { cash: 30 },
        ops: [{ op: 'cash', n: -30 }, { op: 'remove' }],
        result: 'Old mistakes, gone under fresh ink.',
      },
      {
        label: 'Get a crown inked',
        detail: 'Lose 4 HP. Add a random rare card to your deck.',
        ops: [{ op: 'hp', n: -4 }, { op: 'card', rarity: 'rare' }],
        result: 'It stings. It also looks incredible.',
      },
      { label: 'Leave', detail: 'Nothing happens.', ops: [], result: 'Maybe next time.' },
    ],
  },
  {
    id: 'checkpoint',
    title: 'Police Checkpoint',
    icon: 'Siren',
    text: 'Blue lights ahead. A cop waves a flashlight at you. No way around.',
    choices: [
      {
        label: 'Bribe ($40)',
        detail: 'Pay $40. Pass without trouble.',
        require: { cash: 40 },
        ops: [{ op: 'cash', n: -40 }],
        result: 'He pockets it without a word.',
      },
      {
        label: 'Run for it',
        detail: '60% chance to get away clean. Otherwise lose 6 HP and get a Wanted Poster (junk).',
        ops: [{ op: 'gamble', chance: 0.6, win: [], lose: [{ op: 'hp', n: -6 }, { op: 'junk', id: 'wanted_poster' }] }],
        win: 'Over the fence, through the yard, gone.',
        lose: 'They catch you at the corner. By morning your face is on every pole.',
      },
    ],
  },
  {
    id: 'corner_store',
    title: 'Corner Store Owner',
    icon: 'Store',
    text: 'Mr. Kim is sweeping glass. Somebody smashed his window again. "You. You look like you can handle yourself."',
    choices: [
      {
        label: 'Watch the store tonight',
        detail: 'Fight a street crew. Win and gain $60 extra.',
        ops: [{ op: 'fight', tier: 'normal', bonus: 'cash' }],
        result: 'Sure enough, they come back.',
      },
      {
        label: 'Help clean up',
        detail: 'Heal 10 HP. He insists you take a sandwich.',
        ops: [{ op: 'hp', n: 10 }],
        result: 'Best sandwich in the city.',
      },
    ],
  },
]

EVENTS.push({
  id: 'informant',
  title: 'The Informant',
  icon: 'Ear',
  text: 'A jumpy kid in a hoodie falls into step beside you. "I know where the Kingpin keeps his good stuff. I just need somebody to look out for me."',
  choices: [
    { label: 'Take him on', detail: 'Add a random rare card. Add a Snitch (junk).', ops: [{ op: 'card', rarity: 'rare' }, { op: 'junk', id: 'snitch' }], result: 'The tip is good. The kid, less so. He talks to everybody.' },
    { label: 'Pay for the tip ($40)', detail: 'Pay $40. Add a random uncommon card.', require: { cash: 40 }, ops: [{ op: 'cash', n: -40 }, { op: 'card', rarity: 'uncommon' }], result: 'Cash for info. Clean, no strings.' },
    { label: 'Send him home', detail: 'Nothing happens.', ops: [], result: '"Go home, kid." He looks almost relieved.' },
  ],
})

// Attach pictures from src/data/art.js.
for (const e of EVENTS) e.art = artPath('events', e.id)

// ---------------------------------------------------------------- Act 2 and 3 events
EVENTS.push(
  {
    id: 'open_container',
    act: 2,
    title: 'Open Container',
    icon: 'Package',
    text: 'A shipping container sits with its door cracked open. Your flashlight finds crates stamped with somebody else\'s name.',
    choices: [
      { label: 'Pry open a crate', detail: 'Gain a random piece of Gear. Lose 8 HP.', ops: [{ op: 'gear' }, { op: 'hp', n: -8 }], result: 'A nail catches your arm, but the crate was worth it.' },
      { label: 'Haul out everything', detail: 'Gain a random piece of Gear and $60. Add Dead Weight (junk).', ops: [{ op: 'gear' }, { op: 'cash', n: 60 }, { op: 'junk', id: 'dead_weight' }], result: 'Your back will never forgive you. Your wallet will.' },
      { label: 'Take the cash box', detail: 'Gain $60.', ops: [{ op: 'cash', n: 60 }], result: 'Quick and quiet. $60 richer.' },
      { label: 'Close it up', detail: 'Nothing happens.', ops: [], result: 'Some boxes are better left shut.' },
    ],
  },
  {
    id: 'night_ferry',
    act: 2,
    title: 'Night Ferry',
    icon: 'Anchor',
    text: 'An empty ferry deck in the fog. A man at the rail holds a briefcase and does not look at you. "Long ride. Want to make it worth your while?"',
    choices: [
      { label: 'Take the briefcase job', detail: 'Fight an elite. Win and gain Gear.', ops: [{ op: 'fight', tier: 'elite', bonus: 'gear' }], result: 'He nods at the deck. Somebody\'s waiting for you down there.' },
      { label: 'Rest on the ride', detail: 'Heal 20 HP.', ops: [{ op: 'hp', n: 20 }], result: 'The engine hums. You sleep for the first time in days.' },
      { label: 'Carry cargo for the crew', detail: 'Gain $100. Add an Injury (junk).', ops: [{ op: 'cash', n: 100 }, { op: 'junk', id: 'injury' }], result: 'Two hundred pounds of something. Your shoulder pops on the last crate.' },
    ],
  },
  {
    id: 'fish_market',
    act: 2,
    title: 'Fish Market at Dawn',
    icon: 'Store',
    text: 'Hanging lamps, ice and shouting. An old fishmonger leans in close. "I hear things. Pay me and I\'ll tell you which crews are soft."',
    choices: [
      { label: 'Pay for the tip ($40)', detail: 'Pay $40. Upgrade 2 random cards.', require: { cash: 40 }, ops: [{ op: 'cash', n: -40 }, { op: 'upgradeRandom', n: 2 }], result: 'Good info. You know exactly where to hit.' },
      { label: 'Grab breakfast', detail: 'Heal 10 HP.', ops: [{ op: 'hp', n: 10 }], result: 'Best fried fish in the city.' },
      { label: 'Cut a card from your deck', detail: 'Remove a card.', ops: [{ op: 'remove' }], result: 'You leave something behind in the market.' },
    ],
  },
  {
    id: 'the_elevator',
    act: 3,
    title: 'The Elevator',
    icon: 'DoorClosed',
    text: 'Mirrored walls, one button glowing red. A stranger in a trench coat steps in and holds out a manila envelope. "Crane\'s books. Don\'t ask how I got them."',
    choices: [
      { label: 'Take the envelope', detail: 'Add a rare card. Lose 6 HP.', ops: [{ op: 'card', rarity: 'rare' }, { op: 'hp', n: -6 }], result: 'The elevator lurches. Somebody upstairs knows you have it.' },
      { label: 'Ride in silence', detail: 'Heal 15 HP.', ops: [{ op: 'hp', n: 15 }], result: 'Thirty floors of quiet. You catch your breath.' },
    ],
  },
  {
    id: 'fundraiser',
    act: 3,
    title: 'Campaign Fundraiser',
    icon: 'Banknote',
    text: 'A ballroom full of donors in black tie. Nobody checks invitations if you look like money.',
    choices: [
      { label: 'Work the room ($80)', detail: 'Pay $80. Gain a random piece of Gear.', require: { cash: 80 }, ops: [{ op: 'cash', n: -80 }, { op: 'gear' }], result: 'A handshake, a favor, a gift. Politics.' },
      { label: 'Lift a wallet', detail: '60% chance: gain $70. Otherwise lose 10 HP.', ops: [{ op: 'gamble', chance: 0.6, win: [{ op: 'cash', n: 70 }], lose: [{ op: 'hp', n: -10 }] }], win: 'Fat wallet, nobody noticed.', lose: 'Security noticed. You get out bruised.' },
      { label: 'Flip a donor', detail: 'Add a rare card and a Snitch (junk).', ops: [{ op: 'card', rarity: 'rare' }, { op: 'junk', id: 'snitch' }], result: 'He talks. He also keeps talking, to everybody.' },
      { label: 'Leave', detail: 'Nothing happens.', ops: [], result: 'Not your crowd.' },
    ],
  },
  {
    id: 'shredder_room',
    act: 3,
    title: 'The Shredder Room',
    icon: 'Scissors',
    text: 'A records room humming with shredders. Somebody left in a hurry and the files are half destroyed.',
    choices: [
      { label: 'Study the files', detail: 'Upgrade 2 random cards.', ops: [{ op: 'upgradeRandom', n: 2 }], result: 'You learn how Crane thinks.' },
      { label: 'Feed the shredder', detail: 'Remove a card.', ops: [{ op: 'remove' }], result: 'Gone for good.' },
    ],
  },
)
for (const e of EVENTS) e.art = artPath('events', e.id)
