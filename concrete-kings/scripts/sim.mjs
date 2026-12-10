// Balance checker: plays many full runs with a simple "decent beginner" bot,
// using the real game rules, and prints the win rate per character.
//
//   npm run sim              (200 runs per character at Heat 0)
//   npm run sim -- 500 2     (500 runs per character at Heat 2)

import { cardInfo, isJunk } from '../src/data/cards.js'
import { CHARACTER_ORDER } from '../src/data/characters.js'
import { createCombat, playCard, endTurn, runEnemyTurn, livingEnemies, intentPreview, canPlay } from '../src/game/combat.js'
import {
  newRun, reachableNodes, moveTo, pickEncounter, rollRewards, gainCash, heal, addCard, addGear,
  restAmount, makeShop, pickEvent, applyOps, upgradeCard, removeCard, startNextAct, removeAllJunk, JUNK_CLEAN_PRICE,
} from '../src/game/run.js'
import { setSeed, random } from '../src/game/rng.js'

const RUNS = Number(process.argv[2] || 200)
const HEAT = Number(process.argv[3] || 0)
// 'beginner' ignores enemy intents (plays attacks first, Cover with what's left) and picks paths at random
const BEGINNER = process.argv.includes('beginner')
// 'act2' keeps going to the Docks after the Kingpin
const ACT2 = process.argv.includes('act2')
const DIAG = []
const RARITY_SCORE = { rare: 3, uncommon: 2, common: 1, starter: 0 }

function cardScore(s, info) {
  const p = s.player
  const incoming = livingEnemies(s).reduce((sum, e) => sum + intentPreview(s, e).filter((x) => x.kind === 'attack').reduce((a, x) => a + x.value * x.hits, 0), 0)
  const need = BEGINNER ? 0 : Math.max(0, incoming - p.cover)
  let score = 0
  for (const e of info.play(info.v)) {
    if (e.t === 'dmg') score += e.n * (e.hits || 1) * (e.all ? livingEnemies(s).length : 1)
    if (e.t === 'dmgFromCover') score += p.cover
    if (e.t === 'cov') score += need > 0 ? Math.min(e.n, need) * 1.4 + 1 : BEGINNER ? 3 : 0.5
    if (e.t === 'doubleCover') score += need > 0 ? Math.min(p.cover, need) * 1.4 : 0
    if (e.t === 'heal') score += Math.min(e.n, p.maxHp - p.hp) * 1.2
    if (e.t === 'hustle') score += 8 * e.n
    if (e.t === 'draw') score += 4 * e.n
    if (e.t === 'status') score += e.who === 'self' ? 6 * e.n : 2.5 * e.n
    if (e.t === 'doubleBleed' || e.t === 'dmgFromBleed') score += 6
  }
  if (info.type === 'power') score += s.turn <= 2 ? 30 : 8
  if (info.id === 'snitch') score = 4 // pay to shut him up
  return score / Math.max(0.6, info.cost)
}

function fight(run, tier) {
  let s = createCombat(run, pickEncounter(run, tier), tier)
  for (let guard = 0; guard < 60 && s.phase !== 'won' && s.phase !== 'lost'; guard++) {
    for (let k = 0; k < 15 && s.phase === 'player'; k++) {
      const options = s.hand.map((c) => ({ c, info: cardInfo(c) })).filter(({ c }) => canPlay(s, c).ok)
      if (!options.length) break
      const best = options.map((o) => ({ ...o, score: cardScore(s, o.info) })).sort((a, b) => b.score - a.score)[0]
      if (best.score <= 0) break
      const living = livingEnemies(s)
      const target = BEGINNER ? living[Math.floor(random() * living.length)] : living.sort((a, b) => a.hp + a.cover - (b.hp + b.cover))[0]
      const next = playCard(s, best.c.uid, target?.uid)
      if (next === s) break
      s = next
    }
    if (s.phase !== 'player') break
    s = runEnemyTurn(endTurn(s))
  }
  return s
}

function takeReward(run, rewards) {
  let r = run
  for (const g of rewards.gear) r = addGear(r, g)
  if (r.deck.length < 22 && rewards.cards.length) {
    const best = BEGINNER ? rewards.cards[Math.floor(random() * rewards.cards.length)] : [...rewards.cards].sort((a, b) => RARITY_SCORE[cardInfo({ id: b }).rarity] - RARITY_SCORE[cardInfo({ id: a }).rarity])[0]
    r = addCard(r, best)
  }
  return r
}

function winFight(run, s, tier, bonus) {
  let r = { ...run, hp: s.player.hp }
  r = s.cashDelta >= 0 ? gainCash(r, s.cashDelta) : { ...r, cash: Math.max(0, r.cash + s.cashDelta) }
  const rewards = rollRewards(r, tier)
  r = gainCash(r, rewards.cash)
  if (rewards.heal) r = heal(r, rewards.heal)
  if (bonus === 'cash') r = gainCash(r, 60)
  r = { ...r, stats: { ...r.stats, fights: r.stats.fights + 1 } }
  return takeReward(r, rewards)
}

function chooseNode(run, nodes) {
  if (BEGINNER) return nodes[Math.floor(random() * nodes.length)]
  const hpPct = run.hp / run.maxHp
  const pref = (n) => {
    if (n.type === 'safe') return hpPct < 0.7 ? 5 : 2
    if (n.type === 'elite') return hpPct > 0.75 ? 3 : -2
    if (n.type === 'market') return run.cash >= 80 ? 3 : 0
    if (n.type === 'event') return 2
    return 1
  }
  return [...nodes].sort((a, b) => pref(b) - pref(a))[0]
}

function playRun(charId) {
  let run = newRun(charId, HEAT)
  while (true) {
    const nodes = reachableNodes(run)
    if (!nodes.length) return { won: true, floor: run.floor, act: run.act }
    const node = chooseNode(run, nodes)
    run = moveTo(run, node)
    let fightTier = null
    let bonus
    if (node.type === 'fight') fightTier = 'normal'
    if (node.type === 'elite' || node.type === 'boss') fightTier = node.type
    const junkCount = run.deck.filter(isJunk).length
    if (node.type === 'safe' && junkCount >= 2 && run.hp / run.maxHp >= 0.7) {
      run = removeAllJunk(run)
    } else if (node.type === 'safe') {
      const up = run.deck.find((c) => !c.up && cardInfo(c).rarity !== 'starter') || run.deck.find((c) => !c.up)
      if (run.hp / run.maxHp < 0.7 || !up) run = heal(run, restAmount(run))
      else run = upgradeCard(run, up.uid)
    }
    if (node.type === 'market') {
      const shop = makeShop(run)
      if (run.hp / run.maxHp < 0.6 && run.cash >= shop.healPrice) run = heal({ ...run, cash: run.cash - shop.healPrice }, 20)
      const card = shop.cards.sort((a, b) => RARITY_SCORE[cardInfo({ id: b.id }).rarity] - RARITY_SCORE[cardInfo({ id: a.id }).rarity]).find((c) => c.price <= run.cash)
      if (card) run = addCard({ ...run, cash: run.cash - card.price }, card.id)
      for (const j of run.deck.filter(isJunk)) if (run.cash >= JUNK_CLEAN_PRICE) run = removeCard({ ...run, cash: run.cash - JUNK_CLEAN_PRICE }, j.uid)
    }
    if (node.type === 'event') {
      const ev = pickEvent(run)
      run = { ...run, seenEvents: [...run.seenEvents, ev.id] }
      // Pick the first choice we can afford that doesn't cost HP when low
      const choice = ev.choices.find((c) => !(c.require?.cash > run.cash) && !(run.hp < run.maxHp * 0.5 && c.ops.some((o) => o.op === 'hp' && o.n < 0) || c.ops.some((o) => o.op === 'fight') && run.hp < run.maxHp * 0.6)) || ev.choices[ev.choices.length - 1]
      const res = applyOps(run, choice.ops)
      run = res.run
      if (res.remove) {
        const starter = run.deck.find(isJunk) || run.deck.find((c) => cardInfo(c).rarity === 'starter' && cardInfo(c).type === 'attack') || run.deck[0]
        run = removeCard(run, starter.uid)
      }
      if (res.fight) { fightTier = res.fight.tier; bonus = res.fight.bonus }
    }
    if (fightTier) {
      const s = fight(run, fightTier)
      if (fightTier === 'boss' && process.env.DIAG) DIAG.push({ hpIn: run.hp, max: run.maxHp, deck: run.deck.length, turns: s.turn, bossLeft: s.enemies.find((e) => e.boss)?.hp ?? 0, won: s.phase === 'won' })
      if (s.phase !== 'won') return { won: false, floor: run.floor, tier: fightTier, act: run.act || 1, deck: run.deck }
      if (fightTier === 'boss' && (run.act || 1) === 3) return { won: true, floor: run.floor, act: 3, deck: run.deck }
      if (fightTier === 'boss' && !ACT2) return { won: true, floor: run.floor, act: 1, deck: run.deck }
      run = winFight(run, s, fightTier, bonus)
      if (fightTier === 'boss') run = startNextAct(run)
    }
  }
}

const CARDSTATS = process.env.CARDSTATS ? {} : null
console.log(`Heat ${HEAT}, ${RUNS} runs per character, ${BEGINNER ? 'beginner' : 'careful'} bot`)
for (const ch of CHARACTER_ORDER) {
  setSeed(12345)
  let wins = 0
  let act1 = 0
  let reachedHarbor = 0
  let act2won = 0
  let reachedCrane = 0
  const deaths = {}
  let bossReached = 0
  for (let i = 0; i < RUNS; i++) {
    const res = playRun(ch)
    if (CARDSTATS && res.deck) for (const id of new Set(res.deck.map((c) => c.id))) { const c = (CARDSTATS[id] ||= { n: 0, w: 0 }); c.n++; if (res.won) c.w++ }
    if (res.won) wins++
    else deaths[`${['', '', 'D', 'T'][res.act || 1]}${res.floor + 1}`] = (deaths[`${['', '', 'D', 'T'][res.act || 1]}${res.floor + 1}`] || 0) + 1
    if (res.act >= 2) act1++
    if (res.act >= 3 || (res.act === 2 && res.tier === 'boss')) reachedHarbor++
    if (res.act === 3) act2won++
    if (res.act === 3 && (res.won || res.tier === 'boss')) reachedCrane++
    if (res.won || res.tier === 'boss') bossReached++
  }
  const dl = Object.entries(deaths).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f, n]) => `floor ${f}: ${n}`).join(', ')
  if (process.env.DIAG) { const avg = (k, f = () => true) => { const a = DIAG.filter(f); return (a.reduce((x, d) => x + d[k], 0) / a.length).toFixed(1) }; console.log('  hpIn', avg('hpIn'), 'max', avg('max'), 'deck', avg('deck'), 'turns', avg('turns'), 'bossLeft(lost)', avg('bossLeft', (d) => !d.won)); DIAG.length = 0 }
  const p = (n) => `${((n / RUNS) * 100).toFixed(0)}%`
  if (ACT2) console.log(`  beat Kingpin ${p(act1)}  reached Harbormaster ${p(reachedHarbor)}  beat Harbormaster ${p(act2won)}  reached Crane ${p(reachedCrane)}`)
  console.log(`${ch.padEnd(10)} win ${((wins / RUNS) * 100).toFixed(0)}%  reached boss ${((bossReached / RUNS) * 100).toFixed(0)}%  deaths ${dl}`)
}

if (CARDSTATS) {
  // Win rate of runs whose final deck held each card (all characters together)
  const rows = Object.entries(CARDSTATS).filter(([id]) => cardInfo({ id }).rarity !== 'starter').map(([id, c]) => [id, c.n, Math.round((c.w / c.n) * 100)]).sort((a, b) => b[2] - a[2])
  for (const r of rows) console.log(`  ${r[0].padEnd(18)} in ${String(r[1]).padStart(4)} decks  win ${r[2]}%`)
}
