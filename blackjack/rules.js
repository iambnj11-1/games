// Two-player Blackjack for the online room (worker/table.js). Both players sit at one
// table against the dealer, each with their own play-chip stack (no real money).
// Flow: both place a bet and tap Deal -> cards are dealt -> players act one at a time
// (Hit / Stand / Double) -> dealer draws to 17 -> both are paid -> bet again.
// Moves: { type: 'deal', bet } | { type: 'hit' } | { type: 'stand' } | { type: 'double' } | { type: 'refill' }

export const START_CHIPS = 1000
const MIN_BET = 5

function newShoe(rnd = Math.random) {
  const shoe = []
  for (let d = 0; d < 6; d++) for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) shoe.push({ s, r })
  for (let i = shoe.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [shoe[i], shoe[j]] = [shoe[j], shoe[i]] }
  return shoe
}
export function value(h) {
  let t = 0, aces = 0
  for (const c of h) { if (!c || c.up === false) continue; t += Math.min(10, c.r); if (c.r === 1) aces++ }
  let soft = false
  if (aces && t + 10 <= 21) { t += 10; soft = true }
  return { t, soft }
}
const full = h => h.map(c => ({ ...c, up: true }))
export const isBJ = h => h.length === 2 && value(full(h)).t === 21
const clone = s => JSON.parse(JSON.stringify(s))

export function init(starter = 0) {
  const seat = () => ({ bank: START_CHIPS, bet: 0, hand: [], ready: false, done: false, result: null, net: 0 })
  return { shoe: newShoe(), dealer: [], players: [seat(), seat()], phase: 'bet', turn: -1, first: starter, hands: 0, over: null }
}

function card(s, up = true) { if (s.shoe.length < 78) s.shoe = newShoe(); return { ...s.shoe.pop(), up } }

function nextTurn(s) {
  for (let k = 0; k < 2; k++) {
    const i = (s.first + k) % 2
    if (!s.players[i].done) { s.turn = i; return }
  }
  dealerPlays(s)
}

function dealerPlays(s) {
  s.turn = -1
  s.dealer[1].up = true
  const live = s.players.some(p => value(full(p.hand)).t <= 21 && !isBJ(p.hand))
  if (live) while (value(s.dealer).t < 17) s.dealer.push(card(s))
  settle(s)
}

function settle(s) {
  s.dealer.forEach(c => { c.up = true })
  const d = value(s.dealer).t, dBJ = isBJ(s.dealer)
  for (const p of s.players) {
    const v = value(full(p.hand)).t, bj = isBJ(p.hand)
    let pay = 0, result
    if (bj && !dBJ) { pay = p.bet + Math.floor(p.bet * 1.5); result = 'blackjack' }
    else if (dBJ && !bj) result = 'dealerbj'
    else if (v > 21) result = 'bust'
    else if (d > 21) { pay = p.bet * 2; result = 'dealerbust' }
    else if (v > d) { pay = p.bet * 2; result = 'win' }
    else if (v < d) result = 'lose'
    else { pay = p.bet; result = 'push' }
    p.bank += pay; p.net = pay - p.bet; p.result = result; p.ready = false; p.done = true
  }
  s.phase = 'done'
  s.hands++
  s.first = 1 - s.first
}

function startHand(s) {
  s.dealer = []
  for (const p of s.players) { p.hand = []; p.done = false; p.result = null; p.net = 0; p.bank -= p.bet }
  for (let k = 0; k < 2; k++) { for (const p of s.players) p.hand.push(card(s)); s.dealer.push(card(s, k === 0)) }
  s.phase = 'play'
  if (isBJ(s.dealer)) return settle(s)
  for (const p of s.players) if (isBJ(p.hand)) p.done = true
  nextTurn(s)
}

// Returns the new state, or null if the move is not allowed.
export function act(s, seat, m) {
  if (!m || typeof m !== 'object' || (seat !== 0 && seat !== 1)) return null
  const n = clone(s), p = n.players[seat]
  if (m.type === 'deal') {
    if (n.phase === 'play' || p.ready) return null
    const bet = Math.floor(Number(m.bet))
    if (!(bet >= MIN_BET) || bet > p.bank) return null
    p.bet = bet; p.ready = true
    if (n.players.every(q => q.ready)) { for (const q of n.players) q.ready = false; startHand(n) }
    return n
  }
  if (m.type === 'refill') {
    if (n.phase === 'play' || p.ready || p.bank >= 10) return null
    p.bank = START_CHIPS
    return n
  }
  if (n.phase !== 'play' || n.turn !== seat) return null
  if (m.type === 'hit') {
    p.hand.push(card(n))
    const v = value(p.hand).t
    if (v >= 21) { p.done = true; nextTurn(n) }
    return n
  }
  if (m.type === 'stand') { p.done = true; nextTurn(n); return n }
  if (m.type === 'double') {
    if (p.hand.length !== 2 || p.bank < p.bet) return null
    p.bank -= p.bet; p.bet *= 2
    p.hand.push(card(n)); p.done = true; nextTurn(n)
    return n
  }
  return null
}

// What a player may see: no shoe, and the dealer's face-down card stays hidden.
export function hide(s) {
  const n = clone(s)
  n.shoe = n.shoe.length
  n.dealer = n.dealer.map(c => (c.up ? c : { up: false }))
  return n
}

export const tableGame = {
  name: 'Blackjack',
  init,
  legal: () => [],
  find: (s, seat, m) => (act(s, seat, m) ? m : null),
  apply: (s, m, seat) => act(s, seat, m),
  hide: s => hide(s),
}
