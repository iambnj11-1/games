// Playable characters. Each one has a starter deck and a signature piece of Gear.
import { BASE } from './art.js'

export const CHARACTERS = {
  enforcer: {
    id: 'enforcer',
    name: 'The Enforcer',
    tagline: 'Hits hard. Hits again. Builds Rep until nobody stands up.',
    style: 'Rep and heavy hits',
    hp: 72,
    cash: 99,
    gear: 'brass_knuckles',
    accent: 'crimson',
    icon: 'Swords',
    deck: ['cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'lay_low', 'lay_low', 'lay_low', 'lay_low', 'haymaker'],
  },
  hustler: {
    id: 'hustler',
    name: 'The Hustler',
    tagline: 'Quick hands, sharp blade. Bleeds them out and pockets the change.',
    style: 'Bleed and card draw',
    hp: 74,
    cash: 150,
    gear: 'burner_phone',
    accent: 'amber',
    icon: 'Slice',
    deck: ['cheap_shot', 'cheap_shot', 'cheap_shot', 'cheap_shot', 'lay_low', 'lay_low', 'lay_low', 'lay_low', 'switchblade', 'switchblade'],
  },
  tactician: {
    id: 'tactician',
    name: 'The Tactician',
    tagline: 'Plans three moves ahead. Stacks Cover and leaves rivals Shook.',
    style: 'Cover and debuffs',
    hp: 82,
    cash: 120,
    gear: 'dirty_cop',
    accent: 'emerald',
    icon: 'Binoculars',
    deck: ['cheap_shot', 'cheap_shot', 'cheap_shot', 'ambush', 'lay_low', 'lay_low', 'lay_low', 'ambush', 'smoke_screen', 'smoke_screen'],
  },
}

export const CHARACTER_ORDER = ['enforcer', 'hustler', 'tactician']

// Portraits (public/art/characters/). Missing files fall back to the icon.
for (const id of Object.keys(CHARACTERS)) CHARACTERS[id].art = `${BASE}art/characters/${id}.webp`
