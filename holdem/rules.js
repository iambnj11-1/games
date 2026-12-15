// Heads-up Texas Hold'em (2 players) for the online room server (worker/table.js).
// Play chips only. Same hand ranking and blinds as the solo game in index.html.
// Moves: { type: 'fold' } | { type: 'call' } (also check) | { type: 'raise', to } | { type: 'next' }
// After a hand, both players tap Next hand. The game ends when one player has every chip.

export const START = 1000
export const BLINDS = [[10, 20], [20, 40], [30, 60], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600], [500, 1000]]
export const CATS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush']

function newDeck() { const d = []; for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s }); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[d[i], d[j]] = [d[j], d[i]] } return d }
function straightHigh(mask) {
  for (let h = 14; h >= 5; h--) { let ok = true; for (let k = 0; k < 5; k++) { const r = h - k === 1 ? 14 : h - k; if (!(mask & (1 << r))) { ok = false; break } } if (ok) return h }
  return 0
}
// Bigger is better. Works for 5 to 7 cards.
export function evalHand(cards) {
  const cnt = new Array(15).fill(0), sc = [0, 0, 0, 0], sm = [0, 0, 0, 0]; let mask = 0
  for (const c of cards) { cnt[c.r]++; sc[c.s]++; sm[c.s] |= 1 << c.r; mask |= 1 << c.r }
  const enc = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 15 + (ks[i] || 0); return v }
  const fs = sc.findIndex(n => n >= 5)
  if (fs >= 0) { const h = straightHigh(sm[fs]); if (h) return enc(8, [h]) }
  const quads = [], trips = [], pairs = [], singles = []
  for (let r = 14; r >= 2; r--) { const n = cnt[r]; if (n === 4) quads.push(r); else if (n === 3) trips.push(r); else if (n === 2) pairs.push(r); else if (n === 1) singles.push(r) }
  if (quads.length) { const k = [...trips, ...pairs, ...singles].sort((a, b) => b - a)[0]; return enc(7, [quads[0], k]) }
  if (trips.length && (trips.length > 1 || pairs.length)) { const pr = Math.max(trips[1] || 0, pairs[0] || 0); return enc(6, [trips[0], pr]) }
  if (fs >= 0) { const ks = []; for (let r = 14; r >= 2 && ks.length < 5; r--) if (sm[fs] & (1 << r)) ks.push(r); return enc(5, ks) }
  const sh = straightHigh(mask); if (sh) return enc(4, [sh])
  if (trips.length) return enc(3, [trips[0], ...singles.slice(0, 2)])
  if (pairs.length >= 2) { const k = [pairs[2] || 0, ...singles].sort((a, b) => b - a)[0]; return enc(2, [pairs[0], pairs[1], k]) }
  if (pairs.length) return enc(1, [pairs[0], ...singles.slice(0, 3)])
  return enc(0, singles.slice(0, 5))
}
export const catOf = v => Math.floor(v / 15 ** 5)
export function bestFive(cards) {
  let bv = -1, bs = null; const n = cards.length
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const five = cards.filter((_, i) => i !== a && i !== b)
    if (five.length !== 5) continue
    const v = evalHand(five); if (v > bv) { bv = v; bs = five }
  }
  return bs || cards
}

const clone = s => JSON.parse(JSON.stringify(s))
const seat = () => ({ chips: START, cards: [], bet: 0, total: 0, folded: false, allIn: false, acted: false, note: '', win: false })
const level = s => BLINDS[Math.min(BLINDS.length - 1, Math.floor((s.hand - 1) / 8))]

export function init(starter = 0) {
  const s = { deck: [], board: [], players: [seat(), seat()], dealer: 1 - starter, hand: 0, curBet: 0, minRaise: 0, street: 0, turn: -1, phase: 'bet', ready: [false, false], result: null, over: null }
  deal(s)
  return s
}

function pay(p, n) { n = Math.max(0, Math.min(n, p.chips)); p.chips -= n; p.bet += n; p.total += n; if (p.chips === 0) p.allIn = true; return n }

function deal(s) {
  s.hand++
  s.dealer = 1 - s.dealer // heads-up: the dealer posts the small blind and acts first before the flop
  const [sbAmt, bbAmt] = level(s)
  s.deck = newDeck(); s.board = []; s.result = null; s.ready = [false, false]; s.street = 0; s.phase = 'bet'
  for (const p of s.players) Object.assign(p, { cards: [], bet: 0, total: 0, folded: false, allIn: false, acted: false, note: '', win: false })
  const sb = s.players[s.dealer], bb = s.players[1 - s.dealer]
  pay(sb, sbAmt); sb.note = 'Small blind'
  pay(bb, bbAmt); bb.note = 'Big blind'
  s.curBet = Math.max(sb.bet, bb.bet); s.minRaise = bbAmt
  for (let k = 0; k < 2; k++) for (const p of s.players) p.cards.push(s.deck.pop())
  s.turn = s.dealer
  advance(s)
}

const roundDone = s => s.players.every(p => p.folded || p.allIn || (p.acted && p.bet === s.curBet))

// Move on from the current spot: next player, next street, or the showdown.
function advance(s) {
  const live = s.players.filter(p => !p.folded)
  if (live.length === 1) return finish(s, false)
  if (!roundDone(s)) {
    // whose turn: the other player if they still need to act, else stay
    const need = i => { const p = s.players[i]; return !p.folded && !p.allIn && !(p.acted && p.bet === s.curBet) }
    if (!need(s.turn)) s.turn = 1 - s.turn
    if (need(s.turn)) return
  }
  // betting round over
  const canBet = s.players.filter(p => !p.folded && !p.allIn).length
  if (s.street === 3) return finish(s, true)
  // only one (or no) player can still bet: run the board out
  if (canBet < 2) { while (s.board.length < 5) { s.deck.pop(); s.board.push(s.deck.pop()) } return finish(s, true) }
  s.street++
  for (const p of s.players) { p.bet = 0; p.acted = false; if (!p.allIn) p.note = '' }
  s.curBet = 0; s.minRaise = level(s)[1]
  s.deck.pop()
  const n = s.street === 1 ? 3 : 1
  for (let i = 0; i < n; i++) s.board.push(s.deck.pop())
  s.turn = 1 - s.dealer // the big blind acts first after the flop
  advance(s)
}

function finish(s, show) {
  s.phase = 'done'; s.turn = -1
  const [a, b] = s.players
  // chips that were never matched go back
  const m = Math.min(a.total, b.total)
  for (const p of s.players) { const back = p.total - m; p.chips += back; p.total = m }
  const pot = 2 * m
  const live = s.players.map((p, i) => i).filter(i => !s.players[i].folded)
  let winners, cat = null, hi = []
  if (!show || live.length === 1) winners = live
  else {
    const v = s.players.map(p => evalHand(p.cards.concat(s.board)))
    winners = v[0] === v[1] ? [0, 1] : v[0] > v[1] ? [0] : [1]
    cat = CATS[catOf(v[winners[0]])]
    for (const w of winners) hi.push(...bestFive(s.players[w].cards.concat(s.board)))
  }
  const share = Math.floor(pot / winners.length)
  winners.forEach((w, k) => { s.players[w].chips += share + (k === 0 ? pot - share * winners.length : 0); s.players[w].win = true })
  s.result = { winners, pot, cat, showdown: !!(show && live.length === 2), hi }
  for (const p of s.players) { p.total = 0; p.bet = 0 }
  const broke = s.players.findIndex(p => p.chips <= 0)
  if (broke >= 0) s.over = { winner: 1 - broke }
}

// Returns the new state, or null if the move is not allowed.
export function act(s, seatNo, m) {
  if (!m || typeof m !== 'object' || (seatNo !== 0 && seatNo !== 1) || s.over) return null
  const n = clone(s)
  if (m.type === 'next') {
    if (n.phase !== 'done' || n.ready[seatNo]) return null
    n.ready[seatNo] = true
    if (n.ready[0] && n.ready[1]) deal(n)
    return n
  }
  if (n.phase !== 'bet' || n.turn !== seatNo) return null
  const p = n.players[seatNo], toCall = n.curBet - p.bet
  if (m.type === 'fold') { p.folded = true; p.note = 'Fold' }
  else if (m.type === 'call') {
    if (toCall <= 0) p.note = 'Check'
    else { pay(p, toCall); p.note = p.allIn ? 'All in' : 'Call ' + p.bet }
  } else if (m.type === 'raise') {
    const max = p.bet + p.chips
    let to = Math.floor(Number(m.to))
    if (!(to > n.curBet) || toCall >= p.chips) return null
    if (to > max) return null
    if (to - n.curBet < n.minRaise && to !== max) return null
    pay(p, to - p.bet)
    const inc = p.bet - n.curBet
    if (inc >= n.minRaise) n.minRaise = inc
    for (const q of n.players) if (q !== p) q.acted = false
    p.note = (p.allIn ? 'All in ' : n.curBet ? 'Raise ' : 'Bet ') + p.bet
    n.curBet = p.bet
  } else return null
  p.acted = true
  advance(n)
  return n
}

// What a player may see: no deck, and the other hole cards only at a showdown.
export function hide(s, seatNo) {
  const n = clone(s)
  n.deck = n.deck.length
  const show = n.phase === 'done' && n.result && n.result.showdown
  n.players.forEach((p, i) => { if (i !== seatNo && !show) p.cards = p.cards.map(() => null) })
  return n
}

export const tableGame = {
  name: "Texas Hold'em",
  init,
  legal: () => [],
  find: (s, seatNo, m) => (act(s, seatNo, m) ? m : null),
  apply: (s, m, seatNo) => act(s, seatNo, m),
  hide,
}
