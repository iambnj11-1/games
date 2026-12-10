// Campaign (everything between missions) and browser saves.
import {
  CREW, CLASSES, MISSIONS, UPGRADES, START_CASH, DAYS_PER_OP, HIRE_COST, MAX_CREW, SQUAD_SIZE,
  RECRUIT_PICS, FIRST_NAMES, NICKNAMES, RANKS, rankOf, DAYS_PER_HP_LOST,
} from './data.js'
import { newBattle, skillFields } from './rules.js'

export const SAVE_KEY = 'sck.campaign.v1'
export const MEMORIAL_KEY = 'sck.memorial.v1'

const leader = c => ({
  id: c.id, name: c.name, full: c.full, role: c.role, pic: c.pic, leader: true,
  alive: true, kills: 0, ops: 0, hurtUntil: 0,
})

export function newCampaign() {
  return {
    v: 2, day: 1, cash: START_CASH, mission: 0, upgrades: {}, hires: 0,
    crew: CREW.map(leader), squad: CREW.map(c => c.id),
    battle: null, over: null, // over: 'won' | 'lost'
  }
}

export const aliveCrew = c => c.crew.filter(m => m.alive)
export const isReady = (c, m) => m.alive && (m.hurtUntil || 0) <= c.day
export const readyCrew = c => c.crew.filter(m => isReady(c, m))
export const daysOut = (c, m) => Math.max(0, (m.hurtUntil || 0) - c.day)
export const rankName = m => RANKS[rankOf(m.kills)].name

// The squad going on the next op: picked members who are ready, topped up with
// other ready crew if there is room.
export function squadFor(c) {
  const ready = readyCrew(c)
  const picked = (c.squad || []).map(id => ready.find(m => m.id === id)).filter(Boolean)
  return picked.slice(0, SQUAD_SIZE)
}

// Keep picked members who are still ready, then fill empty spots with other ready crew.
export function fillSquad(c) {
  const keep = squadFor(c).map(m => m.id)
  for (const m of readyCrew(c)) if (keep.length < SQUAD_SIZE && !keep.includes(m.id)) keep.push(m.id)
  return { ...c, squad: keep }
}

export function toggleSquad(c, id) {
  const cur = squadFor(c).map(m => m.id)
  if (cur.includes(id)) return { ...c, squad: cur.filter(x => x !== id) }
  if (cur.length >= SQUAD_SIZE) return c
  const m = c.crew.find(x => x.id === id)
  if (!m || !isReady(c, m)) return c
  return { ...c, squad: [...cur, id] }
}

export function launch(c) {
  const squad = squadFor(c)
  if (!squad.length) return c
  return { ...c, squad: squad.map(m => m.id), battle: newBattle(c.mission, squad, c.upgrades) }
}

// Hire a recruit of the chosen class.
export function hire(c, role) {
  if (!CLASSES[role] || c.cash < HIRE_COST || aliveCrew(c).length >= MAX_CREW) return c
  const n = c.hires || 0
  const first = FIRST_NAMES[(n * 7 + c.day) % FIRST_NAMES.length]
  const nick = NICKNAMES[(n * 5 + c.day * 3) % NICKNAMES.length]
  const pics = RECRUIT_PICS[role]
  const sameRole = c.crew.filter(m => m.role === role && !m.leader).length
  const m = {
    id: `r${n + 1}`, name: nick, full: `${first} "${nick}"`, role, pic: pics[sameRole % pics.length], leader: false,
    alive: true, kills: 0, ops: 0, hurtUntil: 0,
  }
  const squad = squadFor(c).map(x => x.id)
  return {
    ...c, cash: c.cash - HIRE_COST, hires: n + 1, crew: [...c.crew, m],
    squad: squad.length < SQUAD_SIZE ? [...squad, m.id] : squad,
  }
}

// Let time pass so hurt crew can heal.
export function layLow(c) {
  return fillSquad({ ...c, day: c.day + DAYS_PER_OP })
}

// Apply a finished battle to the campaign. Downed crew are gone for good,
// hurt crew sit out while they heal.
// Returns { campaign, fallen: [memorial entries], hurt: [{name, days}], promoted: [{name, rank}], cash, won }.
export function finishBattle(c) {
  const b = c.battle
  const m = MISSIONS[c.mission]
  const won = b.phase === 'won'
  const day = c.day + DAYS_PER_OP
  const fallen = [], hurt = [], promoted = []
  const crew = c.crew.map(member => {
    const u = b.units.find(x => x.id === member.id && x.side === 'crew')
    if (!u) return member
    const next = { ...member, kills: member.kills + u.kills, ops: member.ops + 1 }
    if (!u.alive) {
      next.alive = false
      fallen.push({ id: member.id, name: member.full, role: member.role, op: m.name, day: c.day, kills: next.kills, ops: next.ops })
      return next
    }
    const lost = u.maxHp - u.hp
    if (lost > 0) {
      const days = Math.ceil(lost * DAYS_PER_HP_LOST)
      next.hurtUntil = day + days
      hurt.push({ name: member.name, days })
    }
    if (rankOf(next.kills) > rankOf(member.kills)) promoted.push({ name: member.name, rank: RANKS[rankOf(next.kills)].name })
    return next
  })
  const cash = won ? m.cash : 0
  const total = c.cash + cash
  let over = null
  if (!crew.some(x => x.alive) && total < HIRE_COST) over = 'lost'
  else if (won && c.mission === MISSIONS.length - 1) over = 'won'
  return {
    campaign: fillSquad({
      ...c, crew, battle: null, over, cash: total, day,
      mission: won && !over ? c.mission + 1 : c.mission,
    }),
    fallen, hurt, promoted, cash, won, fled: b.phase === 'fled',
  }
}

export function buy(c, id) {
  const up = UPGRADES.find(u => u.id === id)
  if (!up || c.upgrades[id] || c.cash < up.cost) return c
  return { ...c, cash: c.cash - up.cost, upgrades: { ...c.upgrades, [id]: true } }
}

// Saves from release 1 only stored ids for the three leaders. Fill in the rest.
export function migrate(c) {
  if (!c || (c.v !== 1 && c.v !== 2)) return null
  if (c.v === 2) return c
  const crew = c.crew.map(old => ({ ...leader(CREW.find(x => x.id === old.id)), ...old, hurtUntil: 0 }))
  let battle = c.battle
  if (battle) {
    battle = {
      ...battle,
      units: battle.units.map(u => (u.side === 'crew' && !u.skill ? { ...u, ...skillFields(u.role), rank: 0, overwatch: false, steady: false } : u)),
    }
  }
  return { ...c, v: 2, hires: 0, crew, squad: crew.filter(m => m.alive).map(m => m.id), battle }
}

// ---------- saves ----------
const store = typeof localStorage !== 'undefined' ? localStorage : null

export function load() {
  try { return migrate(JSON.parse(store?.getItem(SAVE_KEY))) } catch { return null }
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
