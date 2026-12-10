// Campaign (everything between missions) and browser saves.
import { CREW, MISSIONS, UPGRADES, START_CASH, DAYS_PER_OP } from './data.js'
import { newBattle } from './rules.js'

export const SAVE_KEY = 'sck.campaign.v1'
export const MEMORIAL_KEY = 'sck.memorial.v1'

export function newCampaign() {
  return {
    v: 1, day: 1, cash: START_CASH, mission: 0, upgrades: {},
    crew: CREW.map(c => ({ id: c.id, alive: true, kills: 0, ops: 0 })),
    battle: null, over: null, // over: 'won' | 'lost'
  }
}

export const aliveCrew = c => c.crew.filter(m => m.alive)

export function launch(c) {
  return { ...c, battle: newBattle(c.mission, c.crew, c.upgrades) }
}

// Apply a finished battle to the campaign. Downed crew are gone for good.
// Returns { campaign, fallen: [memorial entries], cash }.
export function finishBattle(c) {
  const b = c.battle
  const m = MISSIONS[c.mission]
  const won = b.phase === 'won'
  const fallen = []
  const crew = c.crew.map(member => {
    const u = b.units.find(x => x.id === member.id)
    if (!u) return member
    const next = { ...member, kills: member.kills + u.kills, ops: member.ops + 1 }
    if (!u.alive) {
      next.alive = false
      const base = CREW.find(x => x.id === member.id)
      fallen.push({ id: member.id, name: base.full, role: base.role, op: m.name, day: c.day, kills: next.kills, ops: next.ops })
    }
    return next
  })
  const cash = won ? m.cash : 0
  let over = null
  if (!crew.some(x => x.alive)) over = 'lost'
  else if (won && c.mission === MISSIONS.length - 1) over = 'won'
  return {
    campaign: {
      ...c, crew, battle: null, over,
      cash: c.cash + cash, day: c.day + DAYS_PER_OP,
      mission: won && !over ? c.mission + 1 : c.mission,
    },
    fallen, cash, won,
  }
}

export function buy(c, id) {
  const up = UPGRADES.find(u => u.id === id)
  if (!up || c.upgrades[id] || c.cash < up.cost) return c
  return { ...c, cash: c.cash - up.cost, upgrades: { ...c.upgrades, [id]: true } }
}

// ---------- saves ----------
const store = typeof localStorage !== 'undefined' ? localStorage : null

export function load() {
  try { const c = JSON.parse(store?.getItem(SAVE_KEY)); return c && c.v === 1 ? c : null } catch { return null }
}
export function save(c) {
  try { c ? store?.setItem(SAVE_KEY, JSON.stringify(c)) : store?.removeItem(SAVE_KEY) } catch { /* storage full or blocked */ }
}
export function loadMemorial() {
  try { return JSON.parse(store?.getItem(MEMORIAL_KEY)) || [] } catch { return [] }
}
export function addToMemorial(entries) {
  if (!entries.length) return
  try { store?.setItem(MEMORIAL_KEY, JSON.stringify([...loadMemorial(), ...entries])) } catch { /* ignore */ }
}
