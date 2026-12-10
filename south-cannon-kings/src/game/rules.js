// Battle rules. Every function here is pure: it takes a battle state and
// returns a new one, so the same state + same action always gives the same result.
import { CREW, CLASSES, ENEMIES, MISSIONS, RULES, rankOf } from './data.js'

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
export function skillFields(role) {
  const k = CLASSES[role] || CLASSES.Muscle
  return { skill: k.skill, skillName: k.skillName, cool: 0, maxCool: k.cool || 0, uses: k.uses ?? null }
}

// Turn a crew member (from the campaign) into a battle unit.
export function crewUnit(member, upgrades = {}) {
  const base = member.leader ? CREW.find(c => c.id === member.id) : CLASSES[member.role]
  const rank = rankOf(member.kills || 0)
  const hp = base.hp + rank + (upgrades.vests ? 2 : 0)
  const ammo = base.ammo + (upgrades.mags ? 1 : 0)
  const g = upgrades.guns ? 1 : 0
  return {
    id: member.id, side: 'crew', name: member.name, role: member.role, pic: member.pic, rank,
    hp, maxHp: hp, aim: base.aim + rank * 4, mob: base.mob, dmg: [base.dmg[0] + g, base.dmg[1] + g],
    ammo, maxAmmo: ammo, armor: 0, ap: RULES.apPerTurn, hidden: false, overwatch: false, steady: false,
    alive: true, kills: 0, ...skillFields(member.role),
  }
}

// squad: crew members from the campaign, in order. They fill the map's
// crew start spots (M, D, Z) from top-left to bottom-right.
export function newBattle(missionIndex, squad, upgrades = {}, seed = Date.now() >>> 0) {
  const m = MISSIONS[missionIndex]
  const units = []
  let spot = 0
  const map = m.map.map((row, y) =>
    [...row].map((ch, x) => {
      if (ch === 'M' || ch === 'D' || ch === 'Z') {
        const member = squad[spot++]
        if (member) units.push({ ...crewUnit(member, upgrades), x, y })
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
export function shotInfo(s, shooter, target, from = shooter, reaction = false) {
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
  if (shooter.steady) hit += RULES.aimBonus
  if (reaction) hit -= RULES.watchPenalty
  const flanked = !cover
  let crit = target.hidden || reaction ? 0 : RULES.baseCrit + (flanked ? RULES.flankCrit : 0) + (shooter.steady ? RULES.aimBonus : 0)
  crit = Math.min(100, crit)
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
  u.ap -= cost; u.hidden = false
  const events = []
  // Walk step by step so crew on overwatch can react.
  let seg = [path[0]]
  for (let i = 1; i < path.length; i++) {
    const p = path[i]
    u.x = p.x; u.y = p.y
    seg.push(p)
    const watcher = u.side === 'enemy' && living(s, 'crew').find(w =>
      w.overwatch && w.ammo > 0 && dist(w, p) <= RULES.watchRange && shotInfo(s, w, u, w, true))
    if (!watcher) continue
    events.push({ type: 'move', id, path: seg })
    seg = [p]
    events.push(resolveShot(s, watcher, u, shotInfo(s, watcher, u, watcher, true), { watch: true }))
    watcher.overwatch = false
    if (!u.alive) { u.ap = 0; checkEnd(s); return { state: s, events } }
  }
  if (seg.length > 1) events.push({ type: 'move', id, path: seg })
  u.x = x; u.y = y
  return { state: s, events }
}

// Roll a shot that has already been checked. Changes s.
function resolveShot(s, u, t, info, extra = {}) {
  if (!u.melee && !extra.free) u.ammo -= 1
  u.steady = false
  const hit = roll(s) * 100 < info.hit
  let dmg = 0, crit = false, killed = false
  if (hit) {
    crit = roll(s) * 100 < info.crit
    dmg = Math.max(1, rollInt(s, info.dmg[0], info.dmg[1]) + (crit ? RULES.critBonus : 0) - (t.armor || 0))
    t.hp = Math.max(0, t.hp - dmg)
    if (t.hp === 0) { t.alive = false; killed = true; u.kills += 1; t.hidden = false; t.overwatch = false }
  }
  s.log.push({ turn: s.turn, from: u.name, to: t.name, hit, dmg, crit, killed })
  return { type: 'shot', id: u.id, targetId: t.id, hit, dmg, crit, killed, melee: !!(u.melee || extra.melee), chance: info.hit, ...extra }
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
  u.hidden = false
  const ev = resolveShot(s, u, t, info)
  checkEnd(s)
  return { state: s, events: [ev] }
}

// Overwatch: end the turn, shoot the first enemy that moves in view.
export function doOverwatch(s0, id) {
  const s = copy(s0)
  const u = find(s, id)
  if (u.ap <= 0 || u.ammo <= 0) return { state: s0, events: [] }
  u.overwatch = true; u.ap = 0; u.hidden = false
  return { state: s, events: [{ type: 'watch', id }] }
}

// ---------- class skills ----------
export function skillReady(u) {
  if (!u.skill || u.ap <= 0) return false
  if (u.skill === 'patch') return u.uses > 0
  return (u.cool || 0) <= 0
}

// Who a Fixer can patch up: themself or anyone next to them who is hurt. Most hurt first.
export function patchTargets(s, u) {
  return living(s, 'crew')
    .filter(c => c.hp < c.maxHp && Math.max(Math.abs(c.x - u.x), Math.abs(c.y - u.y)) <= 1)
    .sort((a, b) => (a.hp - a.maxHp) - (b.hp - b.maxHp))
}

// Enemies a Muscle can charge: a free tile next to them within one move.
export function chargeTargets(s, u) {
  if (!skillReady(u) || u.skill !== 'charge') return []
  const near = reachable(s, u, moveBudget(u, 1))
  const out = []
  for (const t of living(s, 'enemy')) {
    let best = null
    for (const n of near.values()) {
      if (Math.max(Math.abs(n.x - t.x), Math.abs(n.y - t.y)) > 1) continue
      if (!best || n.cost < best.cost) best = n
    }
    if (best) {
      const hit = clamp(RULES.chargeHit - (t.hidden ? RULES.hideBonus : 0))
      out.push({ target: t, tile: best, info: { hit, crit: 0, cover: null, flanked: false, melee: true, dmg: [u.dmg[0] + 1, u.dmg[1] + 1], armor: t.armor } })
    }
  }
  return out
}

export function doSkill(s0, id, targetId) {
  const s = copy(s0)
  const u = find(s, id)
  if (!skillReady(u)) return { state: s0, events: [] }
  if (u.skill === 'aim') {
    u.steady = true; u.ap -= 1; u.cool = u.maxCool
    return { state: s, events: [{ type: 'skill', id, text: 'STEADY' }] }
  }
  if (u.skill === 'sprint') {
    u.ap += 1; u.cool = u.maxCool
    return { state: s, events: [{ type: 'skill', id, text: '+1 ACTION' }] }
  }
  if (u.skill === 'patch') {
    const t = patchTargets(s, u).find(x => !targetId || x.id === targetId)
    if (!t) return { state: s0, events: [] }
    const heal = Math.min(RULES.patchHeal, t.maxHp - t.hp)
    t.hp += heal; u.uses -= 1; u.ap -= 1
    return { state: s, events: [{ type: 'skill', id: t.id, text: `+${heal}`, heal: true }] }
  }
  if (u.skill === 'charge') {
    const c = chargeTargets(s, u).find(x => x.target.id === targetId)
    if (!c) return { state: s0, events: [] }
    const path = pathTo(reachable(s, u, moveBudget(u, 1)), c.tile.x, c.tile.y)
    u.x = c.tile.x; u.y = c.tile.y; u.ap = 0; u.cool = u.maxCool; u.hidden = false
    const t = find(s, targetId)
    const events = path.length > 1 ? [{ type: 'move', id, path }] : []
    events.push(resolveShot(s, u, t, c.info, { melee: true, free: true }))
    checkEnd(s)
    return { state: s, events }
  }
  return { state: s0, events: [] }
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
  for (const u of living(s, 'crew')) {
    u.ap = RULES.apPerTurn; u.hidden = false; u.overwatch = false
    if (u.cool > 0) u.cool -= 1
  }
  return s
}

export const crewDone = s => living(s, 'crew').every(u => u.ap <= 0)
