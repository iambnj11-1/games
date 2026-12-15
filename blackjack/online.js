// Blackjack with a friend: both players at one table against the dealer, through the
// online room server (worker/table.js runs blackjack/rules.js). Solo play stays in
// index.html; while online, window.__bjNet is set and the solo buttons stand aside.
import { value } from './rules.js'
import { makeRoom, joinRoom, cleanCode, savedName, saveName, shareLink } from '/online/net.js'

const $ = id => document.getElementById(id)
const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const RESULT = {
  blackjack: ['Blackjack!', 'win'], dealerbj: ['Dealer has blackjack', 'lose'], bust: ['Bust', 'lose'],
  dealerbust: ['Dealer busts!', 'win'], win: ['Win!', 'win'], lose: ['Dealer wins', 'lose'], push: ['Push', ''],
}

let net = null // { code, room, view, pend, lastBet }

function cardHTML(c) {
  if (!c.up) return '<div class="card down"></div>'
  const rk = RANKS[c.r - 1], s = SUITS[c.s]
  return `<div class="card${c.s === 1 || c.s === 2 ? ' red' : ''}" aria-label="${rk} of ${['spades', 'hearts', 'diamonds', 'clubs'][c.s]}"><span class="ix">${rk}<span>${s}</span></span><span class="big">${s}</span></div>`
}
function renderHand(el, h) {
  const key = JSON.stringify(h)
  if (el.dataset.k === key) return
  const old = el.dataset.k ? JSON.parse(el.dataset.k) : []
  const keep = old.length <= h.length && old.every((c, i) => JSON.stringify(c) === JSON.stringify(h[i]))
  if (!keep) el.innerHTML = ''
  for (let i = keep ? old.length : 0; i < h.length; i++) el.insertAdjacentHTML('beforeend', cardHTML(h[i]))
  el.dataset.k = key
}
const shown = h => { const v = value(h); return h.length ? (v.soft && v.t < 21 ? `${v.t - 10}/${v.t}` : v.t) : 0 }
function msg(t, cls = '') { const m = $('msg'); m.textContent = t; m.className = 'msg ' + cls }

// ---------- lobby ----------
$('pName').value = savedName()
$('onlineBtn').addEventListener('click', () => {
  if (net) { leave(); return }
  $('netErr').textContent = ''; $('netPanel').classList.remove('hidden'); $('makeBtn').focus({ preventScroll: true })
})
$('netClose').addEventListener('click', () => $('netPanel').classList.add('hidden'))
$('makeBtn').addEventListener('click', async () => {
  $('netErr').textContent = ''; saveName($('pName').value); $('makeBtn').disabled = true
  try { go(await makeRoom('blackjack')) } catch (e) { $('netErr').textContent = e.message }
  $('makeBtn').disabled = false
})
const join = () => {
  const c = cleanCode($('pCode').value)
  if (c.length !== 4) { $('netErr').textContent = 'Room codes are 4 letters.'; return }
  saveName($('pName').value); go(c)
}
$('joinBtn').addEventListener('click', join)
$('pCode').addEventListener('keydown', e => { if (e.key === 'Enter') join() })
$('shareBtn').addEventListener('click', async () => {
  const { url, text } = shareLink(net.code, 'Blackjack')
  try { if (navigator.share) { await navigator.share({ title: 'Blackjack', text, url }); return } } catch { return }
  try { await navigator.clipboard.writeText(url); $('wMsg').textContent = 'Link copied. Paste it to your friend.' } catch { $('wMsg').textContent = url }
})
$('cancelBtn').addEventListener('click', leave)

function go(code) {
  leave(true)
  window.__bjNet = true
  $('netPanel').classList.add('hidden')
  const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u)
  $('wCode').textContent = code; $('wMsg').textContent = 'Connecting…'; $('wait').classList.remove('hidden')
  $('onlineBtn').textContent = 'Leave'; $('peakWrap').classList.add('hidden')
  net = { code, view: null, pend: 0, lastBet: 25, room: null }
  net.room = joinRoom(code, {
    name: saveName($('pName').value || savedName()),
    onState: draw,
    onError: m => { leave(); $('netPanel').classList.remove('hidden'); $('netErr').textContent = m },
    onStatus: t => { if (t) msg(t) },
  })
}
function leave(quiet) {
  if (!net) return
  net.room.close(); net = null; window.__bjNet = false
  const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u)
  $('wait').classList.add('hidden'); $('friendWrap').classList.add('hidden')
  $('onlineBtn').textContent = 'Play a friend'; $('peakWrap').classList.remove('hidden'); $('youLbl').textContent = 'You'
  for (const id of ['dealer', 'player', 'friend']) { $(id).innerHTML = ''; delete $(id).dataset.k }
  if (!quiet) window.__bjSolo.ui()
}

// ---------- table ----------
function draw(v) {
  if (!net) return
  net.view = v
  const me = v.you, op = 1 - me, friend = v.seats[op]
  if (!friend) {
    $('wMsg').textContent = 'Send this code to your friend. They open Blackjack, tap Play a friend and type it in, or just open your link.'
    $('wait').classList.remove('hidden'); return
  }
  $('wait').classList.add('hidden')
  const s = v.state, P = s.players[me], F = s.players[op]
  const fname = friend.name
  $('friendWrap').classList.remove('hidden')
  const st = $('stage').getBoundingClientRect()
  document.body.style.setProperty('--cwf', Math.round(Math.max(30, Math.min(52, st.width / 9, (st.height - 120) / 3 / 1.4 - 12))) + 'px')
  const cw = Math.floor(Math.max(40, Math.min(72, st.width / 6.4, (st.height - 120) / 3 / 1.4)))
  document.body.style.setProperty('--cw', cw + 'px'); document.body.style.setProperty('--ch', Math.round(cw * 1.4) + 'px')
  renderHand($('dealer'), s.dealer); renderHand($('player'), P.hand); renderHand($('friend'), F.hand)
  $('dv').textContent = value(s.dealer).t
  $('pv').textContent = shown(P.hand); $('fv').textContent = shown(F.hand)
  $('youLbl').textContent = 'You'
  $('fName').textContent = fname + (friend.online ? '' : ' (away)')
  const fr = F.result && RESULT[F.result]
  $('fBet').textContent = s.phase === 'done' && fr ? `${fr[0]} ${F.net > 0 ? '+' + F.net : F.net < 0 ? '−' + -F.net : ''}` : F.ready ? `ready · bet ${F.bet}` : F.bet && s.phase === 'play' ? `bet ${F.bet}` : `${F.bank} chips`
  $('friendWrap').classList.toggle('turn', s.phase === 'play' && s.turn === op)
  $('player').parentElement.classList.toggle('turn', s.phase === 'play' && s.turn === me)

  const betting = s.phase !== 'play' && !P.ready
  if (!betting) net.pend = 0
  const showBet = s.phase === 'play' || P.ready ? P.bet : net.pend
  $('bank').textContent = P.bank - (betting ? net.pend : 0); $('bet').textContent = showBet
  document.querySelectorAll('.chip').forEach(c => { c.disabled = !betting || Number(c.dataset.v) > P.bank - net.pend })
  const quick = Math.min(net.lastBet, P.bank)
  $('clearBtn').disabled = !betting || !net.pend
  $('dealBtn').disabled = !betting || (net.pend ? false : quick < 5)
  $('dealBtn').textContent = betting && !net.pend && quick >= 5 ? 'Deal ' + quick : 'Deal'
  const myTurn = s.phase === 'play' && s.turn === me
  $('hitBtn').disabled = !myTurn; $('standBtn').disabled = !myTurn
  $('dblBtn').disabled = !myTurn || P.hand.length !== 2 || P.bank < P.bet
  $('refill').style.visibility = P.bank < 10 && betting ? 'visible' : 'hidden'

  if (s.phase === 'play') msg(myTurn ? 'Your turn. Hit or stand?' : s.turn === op ? `${fname}'s turn…` : 'Dealer plays…')
  else if (s.phase === 'done' && P.result) {
    const [t, cls] = RESULT[P.result]
    const amt = P.net > 0 ? ` +${P.net}` : P.net < 0 ? ` −${-P.net}` : ''
    msg(P.ready ? `${t}${amt}. Waiting for ${fname} to bet…` : `${t}${amt}. Bet again to deal.`, cls)
  } else msg(P.ready ? `Waiting for ${fname} to bet…` : F.ready ? `${fname} is ready. Place your bet.` : 'Place your bet. The hand deals when you both tap Deal.')
}

function rerender() { if (net && net.view) draw(net.view) }
document.querySelectorAll('.chip').forEach(c => c.addEventListener('click', () => {
  if (!net || !net.view) return
  const P = net.view.state.players[net.view.you], v = Number(c.dataset.v)
  if (v <= P.bank - net.pend) net.pend += v
  rerender()
}))
$('clearBtn').addEventListener('click', () => { if (net) { net.pend = 0; rerender() } })
$('dealBtn').addEventListener('click', () => {
  if (!net || !net.view) return
  const P = net.view.state.players[net.view.you]
  const bet = net.pend || Math.min(net.lastBet, P.bank)
  if (bet < 5) return
  net.lastBet = bet; net.pend = 0
  net.room.move({ type: 'deal', bet })
})
$('hitBtn').addEventListener('click', () => net && net.room.move({ type: 'hit' }))
$('standBtn').addEventListener('click', () => net && net.room.move({ type: 'stand' }))
$('dblBtn').addEventListener('click', () => net && net.room.move({ type: 'double' }))
$('refill').addEventListener('click', () => net && net.room.move({ type: 'refill' }))
document.addEventListener('keydown', e => {
  if (!net || e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.target.tagName === 'INPUT') return
  const k = e.key.toLowerCase()
  if (k === 'h') $('hitBtn').click(); else if (k === 's') $('standBtn').click()
  else if (k === 'd') (net.view && net.view.state.phase === 'play' ? $('dblBtn') : $('dealBtn')).click()
})
addEventListener('resize', rerender)

// Opened from a friend's link: join straight away, or ask for a name first if we have none.
const roomInUrl = cleanCode(new URLSearchParams(location.search).get('room'))
if (roomInUrl.length === 4) {
  if (savedName()) go(roomInUrl)
  else { $('pCode').value = roomInUrl; $('netPanel').classList.remove('hidden'); $('pName').focus({ preventScroll: true }) }
}
