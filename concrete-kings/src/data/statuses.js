// Status effects, shown as little badges and explained in tooltips and the Codex.

export const STATUSES = {
  rep: { name: 'Rep', icon: 'Crown', good: true, text: 'Each Rep adds 1 damage to every attack hit.' },
  grit: { name: 'Grit', icon: 'Mountain', good: true, text: 'Each Grit adds 1 Cover whenever you gain Cover from a card.' },
  exposed: { name: 'Exposed', icon: 'Target', good: false, text: 'Takes 50% more damage from attacks. Goes down by 1 each turn.' },
  shook: { name: 'Shook', icon: 'Frown', good: false, text: 'Deals 25% less attack damage. Goes down by 1 each turn.' },
  marked: { name: 'Marked', icon: 'Crosshair', good: false, text: 'The next attack hit on this target deals 5 extra damage. Each hit uses up 1 Marked.' },
  evidence: { name: 'Evidence', icon: 'FileLock', good: true, text: 'In the Tower you gain 1 Evidence every turn. At 5, your next attack card deals double damage, then Evidence starts over.' },
  bleed: { name: 'Bleed', icon: 'Droplet', good: false, text: 'Loses that much HP at the start of its turn, then Bleed goes down by 1. Ignores Cover.' },
  repPerTurn: { name: 'Seeing Red', icon: 'Skull', good: true, text: 'Gain this much Rep at the start of each turn.' },
  coverPerTurn: { name: 'Lookout', icon: 'Binoculars', good: true, text: 'Gain this much Cover at the start of each turn.' },
  drawPerTurn: { name: 'Wiretap', icon: 'Radio', good: true, text: 'Draw this many extra cards at the start of each turn.' },
  bleedBonus: { name: 'Serrated Edge', icon: 'Sparkles', good: true, text: 'Whenever you apply Bleed, apply this much more.' },
}

export const KEYWORDS = [
  { name: 'Hustle', text: 'Your energy. You get 3 each turn to spend on cards. Unspent Hustle is lost.' },
  { name: 'Cover', text: 'Blocks incoming attack damage. Your Cover resets at the start of your turn.' },
  { name: 'Stash', text: 'This card stays in your hand at the end of your turn instead of being discarded.' },
  { name: 'Burn', text: 'After you play this card, it is removed for the rest of the fight.' },
  { name: 'Unplayable', text: 'This card can\'t be played. It just takes up a spot in your hand.' },
  { name: 'Junk', text: 'Bad cards that clog your deck. Remove them cheaply at the Black Market or clean them out at a Safe House.' },
  { name: 'Intent', text: 'The icon above a rival shows exactly what it will do on its next turn.' },
]

// Every game word, with a plain-English meaning (used by the card details popup and keyword tooltips).
export const GLOSSARY = {
  ...Object.fromEntries(['rep', 'grit', 'exposed', 'shook', 'bleed', 'marked', 'evidence'].map((k) => [STATUSES[k].name, STATUSES[k].text])),
  ...Object.fromEntries(KEYWORDS.map((k) => [k.name, k.text])),
  Power: 'Stays active for the rest of the fight once you play it.',
  'ALL enemies': 'Hits every rival in the fight at once.',
}

// Words that get bold (and a tooltip) in card text. Longest first so "ALL enemies" wins.
export const KEYWORD_RE = /(ALL enemies|Unplayable|Bleed|Exposed|Shook|Marked|Evidence|Stash|Rep|Grit|Cover|Hustle|Burn)/g
