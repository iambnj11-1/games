// Heat = difficulty levels. Beat the Kingpin to unlock the next one.
// Each level includes everything from the levels below it.

export const HEAT_LEVELS = [
  { level: 0, name: 'Cold', text: 'The standard run. You catch your breath and heal 8 HP after every fight.' },
  { level: 1, name: 'Warm', text: 'Rivals have 10% more HP. No free heal after fights.' },
  { level: 2, name: 'Hot', text: 'Rivals deal 10% more damage.' },
  { level: 3, name: 'Wanted', text: 'Elites and the Kingpin start fights with 1 Rep. You start with a Wanted Poster (junk) in your deck.' },
  { level: 4, name: 'Most Wanted', text: 'Safe Houses heal 25% instead of 35%.' },
  { level: 5, name: 'Kingpin Level', text: 'You start runs with 10% less max HP. Rivals have 20% more HP.' },
]

export const MAX_HEAT = HEAT_LEVELS.length - 1

export function heatMods(heat) {
  return {
    hpMult: 1 + (heat >= 1 ? 0.1 : 0) + (heat >= 5 ? 0.1 : 0),
    dmgMult: heat >= 2 ? 1.1 : 1,
    eliteRep: heat >= 3 ? 1 : 0,
    restPct: heat >= 4 ? 0.25 : 0.35,
    fightHeal: heat >= 1 ? 0 : 8,
    maxHpMult: heat >= 5 ? 0.9 : 1,
  }
}
