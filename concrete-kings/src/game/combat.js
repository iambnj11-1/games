// The combat engine. Pure functions: each takes a combat state and returns
// a NEW state (the old one is never changed). The UI just calls these and
// draws whatever comes back, which keeps game rules easy to test.
//
// Each returned state carries `fx`: a list of things that just happened
// (hits, blocks, heals...) so the UI can show numbers and play sounds.

import { CARDS, cardInfo, makeCard } from '../data/cards.js'
import { ENEMIES } from '../data/enemies.js'
import { heatMods } from '../data/heat.js'
import { randInt, random, shuffle } from './rng.js'

export const HAND_SIZE = 5
export const MAX_HAND = 10
export const BASE_HUSTLE = 3
const MAX_ENEMIES = 4

const clone = (s) => structuredClone(s)
let enemyUid = 0

// ---------------------------------------------------------------- setup

export function createEnemy(id, heat = 0) {
  const def = ENEMIES[id]
  const mods = heatMods(heat)
  const hp = Math.round(randInt(def.hp[0], def.hp[1]) * mods.hpMult)
  enemyUid += 1
  const moveIdx = def.fixedStart ? 0 : Math.floor(random() * def.moves.length)
  const st = {}
  if ((def.elite || def.boss) && mods.eliteRep) st.rep = mods.eliteRep
  return {
    uid: `e${enemyUid}`,
    id,
    name: def.name,
    icon: def.icon,
    art: def.art,
    elite: !!def.elite,
    boss: !!def.boss,
    hp,
    maxHp: hp,
    cover: 0,
    st,
    moveIdx,
    dmgMult: mods.dmgMult,
    intent: def.moves[moveIdx],
  }
}

/**
 * Start a fight.
 * @param {object} run   the current run (deck, hp, gear, cash, heat)
 * @param {string[]} enemyIds
 */
export function createCombat(run, enemyIds, kind = 'normal') {
  const gear = run.gear || []
  const heat = run.heat || 0
  let s = {
    kind,
    act: run.act || 1,
    turn: 0,
    phase: 'player',
    heat,
    gear,
    cashAvailable: run.cash,
    cashDelta: 0,
    fxSeq: 0,
    fx: [],
    log: [],
    player: { hp: run.hp, maxHp: run.maxHp, cover: 0, hustle: 0, maxHustle: BASE_HUSTLE, st: {}, drain: 0 },
    enemies: enemyIds.map((id) => createEnemy(id, heat)),
    draw: shuffle(run.deck.map((c) => ({ ...c }))),
    hand: [],
    discard: [],
    exhaust: [],
    cardsPlayed: 0,
  }

  // Gear that kicks in when the fight starts
  if (gear.includes('brass_knuckles')) addStatus(s, 'player', 'rep', heat >= 2 ? 2 : 1) // hits harder at Heat 2+
  for (const e of s.enemies) {
    if (gear.includes('dirty_cop')) {
      addStatus(s, e.uid, 'exposed', 1)
      addStatus(s, e.uid, 'shook', 1)
    }
    if (gear.includes('rusty_shiv')) addStatus(s, e.uid, 'bleed', 3)
  }
  s.fx = []
  s = startPlayerTurn(s, true)
  if (gear.includes('kevlar_vest')) gainCover(s, 10, false)
  log(s, `A fight breaks out with ${s.enemies.map((e) => e.name).join(', ')}.`)
  return s
}

// ---------------------------------------------------------------- helpers

function pushFx(s, fx) {
  s.fxSeq += 1
  s.fx.push({ id: s.fxSeq, ...fx })
}

function log(s, text) {
  s.log = [...s.log.slice(-29), text]
}

function getUnit(s, who) {
  return who === 'player' ? s.player : s.enemies.find((e) => e.uid === who)
}

export function livingEnemies(s) {
  return s.enemies.filter((e) => e.hp > 0)
}

function addStatus(s, who, status, n) {
  const unit = getUnit(s, who)
  if (!unit || n === 0) return
  unit.st[status] = (unit.st[status] || 0) + n
  pushFx(s, { who, kind: 'status', status, amount: n })
}

function gainCover(s, n, fromCard = true) {
  const amount = n + (fromCard ? s.player.st.grit || 0 : 0)
  s.player.cover += amount
  pushFx(s, { who: 'player', kind: 'cover', amount })
}

/** Final damage of one attack hit after Rep, Shook and Exposed. */
export function attackDamage(base, attacker, defender, flat = 0) {
  let d = base + (attacker.st.rep || 0) + flat
  if (attacker.st.shook > 0) d = Math.floor(d * 0.75)
  if (attacker.st.evidence >= 5) d *= 2
  if (defender.st.exposed > 0) d = Math.floor(d * 1.5)
  if (defender.st.marked > 0) d += 5
  return Math.max(0, d)
}

function enemyBase(enemy, n) {
  return Math.round(n * (enemy.dmgMult || 1))
}

/** Apply damage to a unit, using Cover first. Returns HP lost. */
function hurt(s, who, amount, { ignoreCover = false, kind = 'dmg' } = {}) {
  const unit = getUnit(s, who)
  if (!unit || unit.hp <= 0) return 0
  let blocked = 0
  if (!ignoreCover && unit.cover > 0) {
    blocked = Math.min(unit.cover, amount)
    unit.cover -= blocked
  }
  const lost = Math.min(unit.hp, amount - blocked)
  unit.hp -= lost
  pushFx(s, { who, kind, amount: lost, blocked, big: amount >= 12 })
  // Two-phase bosses switch moves at half HP
  const def = ENEMIES[unit.id]
  if (unit.hp > 0 && def?.phase2 && !unit.phase2 && unit.hp <= unit.maxHp / 2) {
    unit.phase2 = true
    unit.cover = 0
    unit.moveIdx = 0
    unit.intent = def.phase2.moves[0]
    pushFx(s, { who, kind: 'phase' })
    log(s, def.phase2.text)
  }
  if (unit.hp <= 0 && who !== 'player') {
    pushFx(s, { who, kind: 'death' })
    log(s, `${unit.name} is down.`)
    // If the boss goes down, the backup scatters.
    if (unit.boss) {
      for (const e of s.enemies) if (e.hp > 0) e.hp = 0
    }
    s.enemies = s.enemies.filter((e) => e.hp > 0)
  }
  checkEnd(s)
  return lost
}

function checkEnd(s) {
  if (s.player.hp <= 0) {
    s.phase = 'lost'
  } else if (s.enemies.length === 0) {
    s.phase = 'won'
  }
}

function drawCards(s, n) {
  for (let i = 0; i < n; i++) {
    if (s.hand.length >= MAX_HAND) break
    if (s.draw.length === 0) {
      if (s.discard.length === 0) break
      s.draw = shuffle(s.discard)
      s.discard = []
      pushFx(s, { who: 'player', kind: 'shuffle' })
    }
    s.hand.push(s.draw.pop())
  }
}

// ---------------------------------------------------------------- player turn

export function startPlayerTurn(state, first = false) {
  const s = first ? state : clone(state)
  if (!first) s.fx = []
  const p = s.player
  s.turn += 1
  s.phase = 'player'
  p.cover = 0

  // Bleed ticks at the start of your own turn
  if (p.st.bleed > 0) {
    hurt(s, 'player', p.st.bleed, { ignoreCover: true, kind: 'bleed' })
    p.st.bleed -= 1
    if (s.phase === 'lost') return s
  }

  const bonusHustle = first && s.gear.includes('energy_drink') ? 1 : 0
  p.hustle = Math.max(0, p.maxHustle - p.drain) + bonusHustle
  if (p.drain > 0) pushFx(s, { who: 'player', kind: 'drain', amount: p.drain })
  p.drain = 0

  // Act 3: you build Evidence every turn
  if (s.act === 3) addStatus(s, 'player', 'evidence', 1)
  if (p.st.repPerTurn) addStatus(s, 'player', 'rep', p.st.repPerTurn)
  if (p.st.coverPerTurn) gainCover(s, p.st.coverPerTurn, false)

  let n = HAND_SIZE + (p.st.drawPerTurn || 0)
  if (s.gear.includes('two_way_pager')) n += 1
  if (first && s.gear.includes('burner_phone')) n += 2
  drawCards(s, n)
  return s
}

/** Can this card be played right now? Returns { ok, reason }. */
export function canPlay(s, inst) {
  if (s.phase !== 'player') return { ok: false, reason: 'Not your turn' }
  const info = cardInfo(inst)
  if (info.unplayable) return { ok: false, reason: 'Unplayable' }
  if (info.cost > s.player.hustle) return { ok: false, reason: `Needs ${info.cost} Hustle` }
  return { ok: true }
}

/**
 * Play a card from your hand.
 * @param targetUid enemy uid for targeted cards (optional when only one enemy is left)
 */
export function playCard(state, cardUid, targetUid) {
  const s = clone(state)
  s.fx = []
  const idx = s.hand.findIndex((c) => c.uid === cardUid)
  if (idx === -1) return state
  const inst = s.hand[idx]
  const check = canPlay(s, inst)
  if (!check.ok) return state
  const info = cardInfo(inst)

  let target = null
  if (info.needsTarget) {
    const living = livingEnemies(s)
    target = living.find((e) => e.uid === targetUid) || (living.length === 1 ? living[0] : null)
    if (!target) return state
  }
  const targetId = target?.uid

  s.player.hustle -= info.cost
  s.hand.splice(idx, 1)
  s.cardsPlayed += 1
  pushFx(s, { who: 'player', kind: 'play', cardType: info.type })
  log(s, `You play ${info.displayName}.`)

  const flat = s.gear.includes('steel_toes') ? 1 : 0
  for (const e of info.play(info.v)) {
    if (s.phase !== 'player') break
    const tgt = targetId ? getUnit(s, targetId) : null
    switch (e.t) {
      case 'dmg': {
        const hits = e.hits || 1
        for (let h = 0; h < hits; h++) {
          const targets = e.all ? livingEnemies(s) : tgt && tgt.hp > 0 ? [tgt] : []
          for (const t of targets) {
            hurt(s, t.uid, attackDamage(e.n, s.player, t, flat))
            useMark(t)
          }
        }
        break
      }
      case 'dmgFromCover':
        if (tgt && tgt.hp > 0) hurt(s, tgt.uid, attackDamage(s.player.cover + (e.n || 0), s.player, tgt, flat))
        break
      case 'dmgFromBleed':
        if (tgt && tgt.hp > 0) hurt(s, tgt.uid, attackDamage((tgt.st.bleed || 0) * e.n, s.player, tgt, flat))
        break
      case 'doubleBleed':
        if (tgt && tgt.hp > 0) addStatus(s, tgt.uid, 'bleed', tgt.st.bleed || 0)
        break
      case 'doubleCover':
        gainCover(s, s.player.cover, false)
        break
      case 'cov':
        gainCover(s, e.n)
        break
      case 'draw':
        drawCards(s, e.n)
        break
      case 'hustle':
        s.player.hustle += e.n
        pushFx(s, { who: 'player', kind: 'hustle', amount: e.n })
        break
      case 'heal': {
        const before = s.player.hp
        s.player.hp = Math.min(s.player.maxHp, s.player.hp + e.n)
        pushFx(s, { who: 'player', kind: 'heal', amount: s.player.hp - before })
        break
      }
      case 'cash':
        s.cashDelta += e.n
        pushFx(s, { who: 'player', kind: 'cash', amount: e.n })
        break
      case 'status': {
        const bonus = e.s === 'bleed' && e.who !== 'self' ? s.player.st.bleedBonus || 0 : 0
        if (e.who === 'self') addStatus(s, 'player', e.s, e.n)
        else if (e.who === 'all') for (const t of livingEnemies(s)) addStatus(s, t.uid, e.s, e.n + bonus)
        else if (tgt && tgt.hp > 0) addStatus(s, tgt.uid, e.s, e.n + bonus)
        break
      }
      default:
        break
    }
  }

  // Evidence: a full case doubles one attack card, then starts over
  if (info.type === 'attack' && s.player.st.evidence >= 5) s.player.st.evidence = 0

  // Where the card goes after it is played
  if (info.type === 'power' || info.exhaust) s.exhaust.push(inst)
  else s.discard.push(inst)

  checkEnd(s)
  return s
}

/** End your turn: discard your hand. Enemies act next (see enemy functions). */
export function endTurn(state) {
  if (state.phase !== 'player') return state
  const s = clone(state)
  s.fx = []
  // Junk that is still in your hand bites you now
  const late = []
  for (const c of s.hand) {
    const info = cardInfo(c)
    if (!info.endInHand) continue
    for (const e of info.endInHand(info.v)) {
      if (s.phase !== 'player') break
      if (e.t === 'loseHp') hurt(s, 'player', e.n, { ignoreCover: true })
      else if (e.t === 'loseCash') {
        const amount = Math.max(0, Math.min(e.n, s.cashAvailable + s.cashDelta))
        s.cashDelta -= amount
        if (amount > 0) pushFx(s, { who: 'player', kind: 'cash', amount: -amount })
      } else if (e.t === 'selfStatus') late.push(e)
    }
    log(s, `${info.name} costs you.`)
  }
  if (s.phase !== 'player') return s
  // Stash cards stay in your hand for next turn
  const keep = s.hand.filter((c) => cardInfo(c).stash)
  s.discard.push(...s.hand.filter((c) => !cardInfo(c).stash))
  s.hand = keep
  tickDown(s.player)
  for (const e of late) addStatus(s, 'player', e.s, e.n) // after tick-down, so it lasts through the enemy turn
  s.phase = 'enemy'
  return s
}

/** Marked: the next attack hit uses up one Marked. */
function useMark(unit) {
  if (unit.st.marked > 0) unit.st.marked -= 1
}

function tickDown(unit) {
  for (const k of ['exposed', 'shook']) {
    if (unit.st[k] > 0) unit.st[k] -= 1
  }
}

// ---------------------------------------------------------------- enemy turn

/** Start of the enemies' turn: their Cover resets and Bleed ticks. */
export function enemiesStartTurn(state) {
  const s = clone(state)
  s.fx = []
  for (const e of [...s.enemies]) {
    e.cover = 0
    if (e.st.bleed > 0) {
      const amount = e.st.bleed
      e.st.bleed -= 1
      hurt(s, e.uid, amount, { ignoreCover: true, kind: 'bleed' })
    }
  }
  return s
}

/** One enemy does its intended move. */
export function enemyAct(state, uid) {
  const s = clone(state)
  s.fx = []
  const e = s.enemies.find((x) => x.uid === uid)
  if (!e || e.hp <= 0 || s.phase !== 'enemy') return s
  pushFx(s, { who: uid, kind: 'act' })
  log(s, `${e.name} uses ${e.intent.name}.`)
  for (const m of e.intent.fx) {
    if (s.phase !== 'enemy') break
    switch (m.t) {
      case 'atk':
        for (let h = 0; h < (m.hits || 1); h++) {
          if (s.phase !== 'enemy') break
          hurt(s, 'player', attackDamage(enemyBase(e, m.n), e, s.player))
          useMark(s.player)
        }
        break
      case 'cov':
        e.cover += m.n
        pushFx(s, { who: uid, kind: 'cover', amount: m.n })
        break
      case 'buff':
        addStatus(s, uid, m.s, m.n)
        break
      case 'debuff':
        addStatus(s, 'player', m.s, m.n)
        break
      case 'drain':
        s.player.drain += m.n
        pushFx(s, { who: 'player', kind: 'drainNext', amount: m.n })
        break
      case 'heal': {
        const before = e.hp
        e.hp = Math.min(e.maxHp, e.hp + m.n)
        pushFx(s, { who: uid, kind: 'heal', amount: e.hp - before })
        break
      }
      case 'steal': {
        const have = s.cashAvailable + s.cashDelta
        const amount = Math.max(0, Math.min(m.n, have))
        s.cashDelta -= amount
        if (amount > 0) pushFx(s, { who: 'player', kind: 'cash', amount: -amount })
        break
      }
      case 'junk':
        // Shuffle junk into your discard pile (this fight only)
        for (let k = 0; k < (m.n || 1); k++) s.discard.push({ ...makeCard(m.id), temp: true })
        pushFx(s, { who: 'player', kind: 'junk', name: CARDS[m.id].name, amount: m.n || 1 })
        log(s, `${e.name} adds ${m.n || 1} ${CARDS[m.id].name} to your discard pile.`)
        break
      case 'summon':
        if (livingEnemies(s).length < MAX_ENEMIES) {
          const minion = createEnemy(m.id, s.heat)
          s.enemies.push(minion)
          pushFx(s, { who: minion.uid, kind: 'summon' })
          log(s, `${minion.name} joins the fight.`)
        }
        break
      default:
        break
    }
  }
  return s
}

/** End of the enemies' turn: debuffs tick down and each picks its next move. */
export function enemiesEndTurn(state) {
  const s = clone(state)
  s.fx = []
  for (const e of s.enemies) {
    tickDown(e)
    const def = ENEMIES[e.id]
    const moves = e.phase2 ? def.phase2.moves : def.moves
    e.moveIdx = (e.moveIdx + 1) % moves.length
    e.intent = moves[e.moveIdx]
  }
  return s
}

/** Run the whole enemy turn at once (used by tests and the "skip animations" path). */
export function runEnemyTurn(state) {
  let s = enemiesStartTurn(state)
  for (const e of [...s.enemies]) {
    if (s.phase !== 'enemy') break
    s = enemyAct(s, e.uid)
  }
  if (s.phase !== 'enemy') return s
  s = enemiesEndTurn(s)
  return startPlayerTurn(s)
}

// ---------------------------------------------------------------- display helpers

/** What an enemy is about to do, with final numbers, for the intent badge. */
export function intentPreview(s, enemy) {
  const out = []
  for (const m of enemy.intent.fx) {
    if (m.t === 'atk') out.push({ kind: 'attack', value: attackDamage(enemyBase(enemy, m.n), enemy, s.player), hits: m.hits || 1 })
    else if (m.t === 'cov') out.push({ kind: 'defend', value: m.n })
    else if (m.t === 'buff') out.push({ kind: 'buff', status: m.s, value: m.n })
    else if (m.t === 'debuff') out.push({ kind: 'debuff', status: m.s, value: m.n })
    else if (m.t === 'drain') out.push({ kind: 'drain', value: m.n })
    else if (m.t === 'summon') out.push({ kind: 'summon', value: ENEMIES[m.id].name })
    else if (m.t === 'steal') out.push({ kind: 'steal', value: m.n })
    else if (m.t === 'heal') out.push({ kind: 'heal', value: m.n })
    else if (m.t === 'junk') out.push({ kind: 'junk', value: m.n || 1, name: CARDS[m.id].name })
  }
  return out
}

/** Card numbers as they would actually land right now (Rep, Grit, Shook, target Exposed). */
export function liveCardValues(s, info, target) {
  const v = { ...info.v }
  const flat = s.gear.includes('steel_toes') ? 1 : 0
  const fakeTarget = target || { st: {} }
  if (v.dmg !== undefined) v.dmg = attackDamage(v.dmg, s.player, fakeTarget, flat)
  if (v.cov !== undefined) v.cov = v.cov + (s.player.st.grit || 0)
  return v
}

export { CARDS }
