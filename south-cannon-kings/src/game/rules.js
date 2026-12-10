// Battle rules. Every function here is pure: it takes a battle state and
// returns a new one, so the same state + same action always gives the same result.
import { CREW, ENEMIES, MISSIONS, RULES } from './data.js'

// ---------- random numbers (seeded, so reloading a save can't re-roll a miss) ----------
export function roll(state) {
  let t = (state.seed = (state.seed + 0x6d2b79f5) >>> 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const rollInt = (state, a, b) => a + Math.floor(roll(state) * (b - a + 1))

// ---------- map ----------
const FULL = new Set(['#', 'C', 'd'])
const HALF = new Set(['h', 'b'])
export const tileAt = (s, x, y) => (x < 0 || y < 0 || x >= s.w || y >= s.h ? '#' : s.map[y][x])
export const isFull = t => FULL.has(t)
export const isHalf = t => HALF.has(t)
export const isBlocked = t => FULL.has(t) || HALF.has(t)
export const unitAt = (s, x, y) => s.units.find(u => u.alive && u.x === x && u.y === y)
export const living = (s, side) => s.units.filter(u => u.alive && u.side === side)
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

// ---------- set up a battle ----------
export function newBattle(missionIndex, crew, upgrades = {}, seed = Date.now() >>> 0) {
  const m = MISSIONS[missionIndex]
  const units = []
  const map = m.map.map((row, y) =>
    [...row].map((ch, x) => {
      const leader = { M: 'mack', D: 'dlo', Z: 'zay' }[ch]
      if (leader) {
        const c = crew.find(c => c.id === leader && c.alive)
        if (c) {
          const base = CREW.find(b => b.id === leader)
          const hp = base.hp + (upgrades.vests ? 2 : 0)
          units.push({
            id: leader, side: 'crew', name: base.name, role: base.role, pic: base.pic, x, y,
            hp, maxHp: hp, aim: base.aim, mob: base.mob,
            dmg: [base.dmg[0] + (upgrades.guns ? 1 : 0), base.dmg[1] + (upgrades.guns ? 1 : 0)],
            ammo: base.ammo + (upgrades.mags ? 1 : 0), maxAmmo: base.ammo + (upgrades.mags ? 1 : 0),
            armor: 0, ap: RULES.apPerTurn, hidden: false, alive: true, kills: 0,
          })
        }
        return '.'
      }
      const e = ENEMIES[ch]
      if (e) {
        const n = units.filter(u => u.kind === e.kind).length + 1
        units.push({
          id: `${e.kind}${n}`, side: 'enemy', kind: e.kind, name: e.name, pic: e.pic, x, y,
          hp: e.hp, maxHp: e.hp, aim: e.aim, mob: e.mob, dmg: [...e.dmg], ammo: e.ammo, maxAmmo: e.ammo,
          armor: e.armor || 0, melee: !!e.melee, boss: !!e.boss, ap: RULES.apPerTurn, hidden: false, alive: true, kills: 0,
        })
        return '.'
      }
      return ch
    }).join('')
  )
  return { missionIndex, map, w: map[0].length, h: map.length, units, turn: 1, phase: 'crew', seed, log: [] }
}

// ---------- movement ----------
// Moving straight costs 2 "steps", diagonal costs 3, a unit gets mob*2 steps per move action.
// No cutting corners past walls or cover. Returns Map "x,y" -> { cost, prev }.
export function reachable(s, unit, budget) {
  const key = (x, y) => `${x},${y}`
  const out = new Map([[key(unit.x, unit.y), { cost: 0, prev: null, x: unit.x, y: unit.y }]])
  const open = [{ x: unit.x, y: unit.y, cost: 0 }]
  const free = (x, y) => !isBlocked(tileAt(s, x, y)) && !unitAt(s, x, y)
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost)
    const cur = open.shift()
    if (cur.cost > out.get(key(cur.x, cur.y)).cost) continue
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue
      const nx = cur.x + dx, ny = cur.y + dy
      if (!free(nx, ny)) continue
      if (dx && dy && (!free(cur.x + dx, cur.y) || !free(cur.x, cur.y + dy))) continue
      const cost = cur.cost + (dx && dy ? 3 : 2)
      if (cost > budget) continue
      const k = key(nx, ny)
      if (out.has(k) && out.get(k).cost <= cost) continue
      out.set(k, { cost, prev: key(cur.x, cur.y), x: nx, y: ny })
      open.push({ x: nx, y: ny, cost })
    }
  }
  return out
}

export const moveBudget = (unit, aps) => unit.mob * 2 * aps

// Tiles the unit can reach with 1 action (near) and with 2 actions (far).
export function moveOptions(s, unit) {
  if (unit.ap <= 0) return { near: new Map(), far: new Map() }
  const near = reachable(s, unit, moveBudget(unit, 1))
  const far = unit.ap >= 2 ? reachable(s, unit, moveBudget(unit, 2)) : new Map()
  near.delete(`${unit.x},${unit.y}`)
  far.delete(`${unit.x},${unit.y}`)
  for (const k of near.keys()) far.delete(k)
  return { near, far }
}

export function pathTo(map, x, y) {
  const path = []
  let k = `${x},${y}`
  while (k) {
    const n = map.get(k)
    if (!n) break
    path.unshift({ x: n.x, y: n.y })
    k = n.prev
  }
  return path
}

// ---------- line of sight & cover ----------
// A wall or car blocks a shot, unless it is right next to the shooter (they lean
// out) or right next to the target (that is the target's cover, handled by hit %).
export function hasLOS(s, from, to) {
  const d = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))
  const strict = d <= 2
  const steps = Math.ceil(dist(from, to) * 6)
  for (let i = 1; i < steps; i++) {
    const fx = from.x + 0.5 + ((to.x - from.x) * i) / steps
    const fy = from.y + 0.5 + ((to.y - from.y) * i) / steps
    const tx = Math.floor(fx), ty = Math.floor(fy)
    if ((tx === from.x && ty === from.y) || (tx === to.x && ty === to.y)) continue
    if (!isFull(tileAt(s, tx, ty))) continue
    if (strict) return false
    const nearFrom = Math.max(Math.abs(tx - from.x), Math.abs(ty - from.y)) <= 1
    const nearTo = Math.max(Math.abs(tx - to.x), Math.abs(ty - to.y)) <= 1
    if (!nearFrom && !nearTo) return false
  }
  return true
}

// Cover the target has against a shooter at `from`: 'full', 'half' or null (flanked).
export function coverAgainst(s, target, from) {
  const dx = from.x - target.x, dy = from.y - target.y
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 1) return null
  let best = null
  const check = (x, y) => {
    const t = tileAt(s, x, y)
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) return
    if (isFull(t)) best = 'full'
    else if (isHalf(t) && best !== 'full') best = 'half'
  }
  if (dx && Math.abs(dx) * 2 >= Math.abs(dy)) check(target.x + Math.sign(dx), target.y)
  if (dy && Math.abs(dy) * 2 >= Math.abs(dx)) check(target.x, target.y + Math.sign(dy))
  return best
}

// What cover a tile gives in each direction (for the little shields on the map).
export function coverAround(s, x, y) {
  const out = []
  for (const [dx, dy, side] of [[0, -1, 'n'], [1, 0, 'e'], [0, 1, 's'], [-1, 0, 'w']]) {
    const t = tileAt(s, x + dx, y + dy)
    if (x + dx < 0 || y + dy < 0 || x + dx >= s.w || y + dy >= s.h) continue
    if (isFull(t)) out.push({ side, kind: 'full' })
    else if (isHalf(t)) out.push({ side, kind: 'half' })
  }
  return out
}

// ---------- shooting ----------
// Everything that goes into a shot, so the game can show it before you fire.
// `from` lets the AI ask "what if I stood over there?".
export function shotInfo(s, shooter, target, from = shooter) {
  if (!target.alive || target.side === shooter.side) return null
  if (shooter.melee) {
    const adj = Math.max(Math.abs(from.x - target.x), Math.abs(from.y - target.y)) <= 1
    if (!adj) return null
    const hit = clamp(shooter.aim - (target.hidden ? RULES.hideBonus : 0))
    return { hit, crit: 0, cover: null, flanked: false, melee: true, dmg: shooter.dmg, armor: target.armor }
  }
  if (!hasLOS(s, from, target)) return null
  const cover = coverAgainst(s, target, from)
  const d = dist(from, target)
  let hit = shooter.aim
  if (cover) hit -= RULES.cover[cover]
  if (target.hidden) hit -= RULES.hideBonus
  if (d <= RULES.closeRange) hit += RULES.closeBonus
  else if (d > RULES.longRange) hit -= Math.round((d - RULES.longRange) * RULES.longPenalty)
  const flanked = !cover
  const crit = target.hidden ? 0 : RULES.baseCrit + (flanked ? RULES.flankCrit : 0)
  return { hit: clamp(hit), crit, cover, flanked, melee: false, dmg: shooter.dmg, armor: target.armor }
}
const clamp = v => Math.max(RULES.minHit, Math.min(RULES.maxHit, Math.round(v)))

export function targetsFor(s, unit) {
  if (unit.ap <= 0 || (!unit.melee && unit.ammo <= 0)) return []
  return s.units
    .filter(t => t.alive && t.side !== unit.side)
    .map(t => ({ target: t, info: shotInfo(s, unit, t) }))
    .filter(o => o.info)
}

// ---------- actions (each returns { state, events }) ----------
const copy = s => structuredClone(s)
const find = (s, id) => s.units.find(u => u.id === id)

export function doMove(s0, id, x, y) {
  const s = copy(s0)
  const u = find(s, id)
  const { near, far } = moveOptions(s, u)
  const k = `${x},${y}`
  const cost = near.has(k) ? 1 : far.has(k) ? 2 : 0
  if (!cost) return { state: s0, events: [] }
  const path = pathTo(near.has(k) ? near : far, x, y)
  u.x = x; u.y = y; u.ap -= cost; u.hidden = false
  return { state: s, events: [{ type: 'move', id, path }] }
}

export function doReload(s0, id) {
  const s = copy(s0)
  const u = find(s, id)
  if (u.ap <= 0 || u.melee || u.ammo >= u.maxAmmo) return { state: s0, events: [] }
  u.ammo = u.maxAmmo; u.ap -= 1
  return { state: s, events: [{ type: 'reload', id }] }
}

export function doHide(s0, id) {
  const s = copy(s0)
  const u = find(s, id)
  if (u.ap <= 0) return { state: s0, events: [] }
  u.hidden = true; u.ap = 0
  return { state: s, events: [{ type: 'hide', id }] }
}

// Shooting (or a melee swing) ends that unit's turn.
export function doShoot(s0, id, targetId) {
  const s = copy(s0)
  const u = find(s, id), t = find(s, targetId)
  if (u.ap <= 0 || (!u.melee && u.ammo <= 0)) return { state: s0, events: [] }
  const info = shotInfo(s, u, t)
  if (!info) return { state: s0, events: [] }
  u.ap = 0
  if (!u.melee) u.ammo -= 1
  u.hidden = false
  const hit = roll(s) * 100 < info.hit
  let dmg = 0, crit = false, killed = false
  if (hit) {
    crit = roll(s) * 100 < info.crit
    dmg = Math.max(1, rollInt(s, info.dmg[0], info.dmg[1]) + (crit ? RULES.critBonus : 0) - (t.armor || 0))
    t.hp = Math.max(0, t.hp - dmg)
    if (t.hp === 0) { t.alive = false; killed = true; u.kills += 1; t.hidden = false }
  }
  s.log.push({ turn: s.turn, from: u.name, to: t.name, hit, dmg, crit, killed })
  checkEnd(s)
  return { state: s, events: [{ type: 'shot', id, targetId, hit, dmg, crit, killed, melee: u.melee, chance: info.hit }] }
}

function checkEnd(s) {
  if (!living(s, 'enemy').length) s.phase = 'won'
  else if (!living(s, 'crew').length) s.phase = 'lost'
}

// Player is done: enemies get their turn.
export function endCrewTurn(s0) {
  const s = copy(s0)
  if (s.phase !== 'crew') return s0
  s.phase = 'enemy'
  for (const u of living(s, 'enemy')) { u.ap = RULES.apPerTurn; u.hidden = false }
  return s
}

export function startCrewTurn(s0) {
  const s = copy(s0)
  if (s.phase !== 'enemy') return s0
  s.phase = 'crew'
  s.turn += 1
  for (const u of living(s, 'crew')) { u.ap = RULES.apPerTurn; u.hidden = false }
  return s
}

export const crewDone = s => living(s, 'crew').every(u => u.ap <= 0)
