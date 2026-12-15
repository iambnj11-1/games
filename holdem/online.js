// Heads-up Hold'em with a friend through the online room server (worker/table.js runs
// holdem/rules.js). The table is drawn by the solo code in index.html (window.__heShow),
// so it looks the same; this file maps the server's table to it and sends your moves.
import { BLINDS } from './rules.js'
import { makeRoom, joinRoom, cleanCode, savedName, saveName, shareLink } from '/online/net.js'

const $ = id => document.getElementById(id)
let net = null // { code, room, view }

$('pName').value = savedName()
$('friendBtn').addEventListener('click', () => { $('netErr').textContent = ''; $('netPanel').classList.remove('hidden'); $('makeBtn').focus({ preventScroll: true }) })
$('netClose').addEventListener('click', () => $('netPanel').classList.add('hidden'))
$('makeBtn').addEventListener('click', async () => {
  $('netErr').textContent = ''; saveName($('pName').value); $('makeBtn').disabled = true
  try { go(await makeRoom('holdem')) } catch (e) { $('netErr').textContent = e.message }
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
  const { url, text } = shareLink(net.code, "Texas Hold'em")
  try { if (navigator.share) { await navigator.share({ title: "Texas Hold'em", text, url }); return } } catch { return }
  try { await navigator.clipboard.writeText(url); $('wMsg').textContent = 'Link copied. Paste it to your friend.' } catch { $('wMsg').textContent = url }
})
$('cancelBtn').addEventListener('click', () => leave())

function go(code) {
  leave(true)
  for (const id of ['netPanel', 'overlay']) $(id).classList.add('hidden')
  const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u)
  $('wCode').textContent = code; $('wMsg').textContent = 'Connecting…'; $('wait').classList.remove('hidden')
  $('newBtn').textContent = 'Leave'
  net = { code, view: null, room: null }
  window.__heNet = {
    send: a => net && net.room.move(a),
    next: () => net && net.room.move({ type: 'next' }),
    rematch: () => net && net.room.rematch(),
    leave: () => leave(),
  }
  net.room = joinRoom(code, {
    name: saveName($('pName').value || savedName()),
    onState: draw,
    onError: m => { leave(); $('netPanel').classList.remove('hidden'); $('netErr').textContent = m },
    onStatus: t => { if (t) $('msg').textContent = t },
  })
}
function leave(quiet) {
  if (!net) return
  net.room.close(); net = null; window.__heNet = null
  const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u)
  $('wait').classList.add('hidden'); $('opps').classList.remove('duo'); $('newBtn').textContent = 'New'
  $('friendBtn').classList.remove('hidden'); $('go').disabled = false
  if (!quiet) window.__heReset()
}

function draw(v) {
  if (!net) return
  net.view = v
  const me = v.you, op = 1 - me, friend = v.seats[op]
  if (!friend) {
    $('wMsg').textContent = "Send this code to your friend. They open Texas Hold'em, tap Play a friend and type it in, or just open your link."
    $('wait').classList.remove('hidden'); return
  }
  $('wait').classList.add('hidden')
  const s = v.state
  const seatOf = i => {
    const p = s.players[i]
    return { ...p, name: i === me ? 'You' : friend.name + (friend.online ? '' : ' (away)'), human: i === me, out: false, cards: p.cards.map(c => c || { r: 2, s: 0 }) }
  }
  const P = [seatOf(me), seatOf(op)]
  // the solo drawing code highlights winning cards by object, so point at these objects
  const board = s.board.map(c => ({ ...c }))
  const hi = new Set()
  if (s.result && s.result.hi) for (const h of s.result.hi) for (const c of [...board, ...P[0].cards, ...P[1].cards]) if (c.r === h.r && c.s === h.s) hi.add(c)
  const name = i => (i === me ? 'You' : friend.name)
  let msg = ''
  if (s.phase === 'done' && s.result) {
    const r = s.result, w = r.winners
    msg = w.length === 2 ? `Split pot of ${r.pot}${r.cat ? ` with ${r.cat.toLowerCase()}` : ''}.` : `${name(w[0])} ${w[0] === me ? 'win' : 'wins'} ${r.pot}${r.cat ? ` with ${r.cat.toLowerCase()}` : ''}.`
    if (!r.showdown) msg += w[0] === me ? ` ${friend.name} folded.` : ' You folded.'
    if (s.ready[me] && !s.ready[op]) msg += ` Waiting for ${friend.name}…`
    else if (s.ready[op] && !s.ready[me]) msg += ` ${friend.name} is ready.`
  } else if (s.turn === me) msg = 'Your turn.'
  else if (s.turn === op) msg = `${friend.name} is thinking…`
  const lvl = BLINDS[Math.min(BLINDS.length - 1, Math.floor((s.hand - 1) / 8))]
  $('opps').classList.add('duo')
  $('overlay').classList.add('hidden')
  window.__heShow({
    P, board, dealer: s.dealer === me ? 0 : 1, hand: s.hand, curBet: s.curBet, minRaise: s.minRaise,
    phase: s.phase === 'done' ? 'done' : 'bet', turn: s.turn === me ? 0 : s.turn === op ? 1 : -1, hi,
    myTurn: s.phase === 'bet' && s.turn === me, blinds: lvl[0] + '/' + lvl[1], msg,
    nextLabel: s.phase === 'done' ? (s.ready[me] ? 'Waiting…' : 'Next hand') : null, nextDisabled: !!s.ready[me],
  })
  if (s.over) {
    const won = s.over.winner === me
    const asked = v.rematch[me], they = v.rematch[op]
    $('oTitle').textContent = s.over.resigned !== undefined ? (s.over.resigned === me ? 'You left' : `${friend.name} left`) : won ? 'You took every chip!' : `${friend.name} takes it`
    $('oMsg').textContent = `${msg} ${asked ? `Waiting for ${friend.name} to say yes…` : they ? `${friend.name} wants a rematch.` : 'Play again?'}`
    $('go').textContent = asked ? 'Asked' : 'Rematch'; $('go').disabled = asked
    $('friendBtn').classList.add('hidden')
    $('overlay').classList.remove('hidden')
  } else { $('go').disabled = false; $('friendBtn').classList.remove('hidden') }
}
addEventListener('resize', () => { if (net && net.view) draw(net.view) })

const roomInUrl = cleanCode(new URLSearchParams(location.search).get('room'))
if (roomInUrl.length === 4) {
  if (savedName()) go(roomInUrl)
  else { $('pCode').value = roomInUrl; $('overlay').classList.add('hidden'); $('netPanel').classList.remove('hidden'); $('pName').focus({ preventScroll: true }) }
}
