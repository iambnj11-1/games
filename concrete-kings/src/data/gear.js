import { artPath } from './art.js'
// Gear = passive items (relics) that change the rules for the whole run.
// The `hook` field tells the engine when the gear does its thing.

export const GEAR = {
  // Signature gear (each character starts with one)
  brass_knuckles: {
    name: 'Brass Knuckles',
    icon: 'Hand',
    text: 'Start each fight with 1 Rep (2 Rep at Heat 2 and up).',
    hook: 'combatStart',
    signature: true,
  },
  burner_phone: {
    name: 'Burner Phone',
    icon: 'Smartphone',
    text: 'Draw 2 extra cards on your first turn of each fight.',
    hook: 'combatStart',
    signature: true,
  },
  dirty_cop: {
    name: 'Dirty Cop',
    icon: 'BadgeAlert',
    text: 'Enemies start each fight with 1 Exposed and 1 Shook.',
    hook: 'combatStart',
    signature: true,
  },

  // Gear you can find or buy
  kevlar_vest: { name: 'Kevlar Vest', icon: 'ShieldCheck', text: 'Start each fight with 10 Cover.', hook: 'combatStart', price: 150 },
  energy_drink: { name: 'Energy Drink', icon: 'Zap', text: 'Gain 1 extra Hustle on your first turn of each fight.', hook: 'combatStart', price: 140 },
  rusty_shiv: { name: 'Rusty Shiv', icon: 'Slice', text: 'At the start of each fight, apply 3 Bleed to ALL enemies.', hook: 'combatStart', price: 160 },
  gold_chain: { name: 'Gold Chain', icon: 'Gem', text: 'Earn $15 extra after every fight.', hook: 'reward', price: 130 },
  med_kit: { name: 'Med Kit', icon: 'Cross', text: 'Heal 6 HP after every fight.', hook: 'reward', price: 150 },
  lucky_dice: { name: 'Lucky Dice', icon: 'Dices', text: 'Card rewards offer 4 choices instead of 3.', hook: 'reward', price: 140 },
  fake_id: { name: 'Fake ID', icon: 'IdCard', text: 'Black Market prices are 25% lower.', hook: 'shop', price: 120 },
  steel_toes: { name: 'Steel Toe Boots', icon: 'Footprints', text: 'Your attacks deal 1 extra damage per hit.', hook: 'passive', price: 200 },
  two_way_pager: { name: 'Two-Way Pager', icon: 'Radio', text: 'Draw 1 extra card at the start of every turn.', hook: 'passive', price: 260 },
}

// Attach pictures from src/data/art.js.
for (const id of Object.keys(GEAR)) GEAR[id].art = artPath('gear', id)

export const FINDABLE_GEAR = Object.keys(GEAR).filter((id) => !GEAR[id].signature)
