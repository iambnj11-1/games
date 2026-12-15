// Mini golf with a friend through the online room server (worker/table.js runs
// mini-golf/rules.js). Both balls share the course and you take turns. Your page rolls
// your putt and sends where it stopped; your friend's page replays the same putt.
import { PARS } from './rules.js'
import { makeRoom, joinRoom, cleanCode, savedName, saveName, shareLink } from '/online/net.js'

const $ = id => document.getElementById(id)
const COLORS = ['#ffffff', '#ffd23f']
const api = () => window.__mgApi
let net = null // { code, room, view, sent, seenShot, note }

$('pName').value = savedName()
$('friendBtn').addEventListener('click', () => { if (net) return; $('netErr').textContent = ''; $('netPanel').classList.remove('hidden'); $('makeBtn').focus({ preventScroll: true }) })
$('netClose').addEventListener('click', () => $('netPanel').classList.add('hidden'))
$('makeBtn').addEventListener('click', async () => {
  $('netErr').textContent = ''; saveName($('pName').value); $('makeBtn').disabled = true
  try { go(await makeRoom('golf')) } catch (e) { $('netErr').textContent = e.message }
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
  const { url, text } = shareLink(net.code, 'Mini Golf')
  try { if (navigator.share) { await navigator.share({ title: 'Mini Golf', text, url }); return } } catch { return }
  try { await navigator.clipboard.writeText(url); $('wMsg').textContent = 'Link copied. Paste it to your friend.' } catch { $('wMsg').textContent = url }
})
$('cancelBtn').addEventListener('click', () => leave())

function go(code) {
  leave(true)
  for (const id of ['netPanel', 'overlay']) $(id).classList.add('hidden')
  const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u)
  $('wCode').textContent = code; $('wMsg').textContent = 'Connecting…'; $('wait').classList.remove('hidden')
  $('newBtn').textContent = 'Leave'; $('friendBtn').classList.add('hidden')
  net = { code, view: null, room: null, sent: false, seenShot: null, overlay: null }
  window.__mgNet = {
    canShoot: () => !!(net && net.view && net.view.seats[1 - net.view.you] && net.view.state.turn === net.view.you && !net.sent && !net.view.state.in[net.view.you] && !api().rolling()),
    shooting: () => { $('status').textContent = '' },
    shotDone: r => { if (!net) return; net.sent = true; net.room.move({ type: 'shot', vx: r.vx, vy: r.vy, x: r.x, y: r.y, sunk: r.sunk, water: r.water }) },
    hud: () => hud(),
    go: () => { if (!net) return; const s = net.view && net.view.state; if (s && s.over) net.room.rematch(); else $('overlay').classList.add('hidden') },
    leave: () => leave(),
  }
  net.room = joinRoom(code, {
    name: saveName($('pName').value || savedName()),
    onState: onState,
    onError: m => { leave(); $('netPanel').classList.remove('hidden'); $('netErr').textContent = m },
    onStatus: t => { if (t) $('status').textContent = t },
  })
}
function leave(quiet) {
  if (!net) return
  net.room.close(); net = null; window.__mgNet = null
  const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u)
  for (const id of ['wait', 'overlay']) $(id).classList.add('hidden')
  $('newBtn').textContent = 'Restart'; $('friendBtn').classList.remove('hidden')
  if (!quiet) { api().restart(); $('status').textContent = 'Drag back from anywhere and let go to putt. Longer drag = harder hit.' }
}

const total = c => c.reduce((a, b) => a + b, 0)
const vsPar = (c, extra = 0) => { const d = total(c) - c.reduce((a, _, i) => a + PARS[i], 0) + extra; return d === 0 ? 'E' : (d > 0 ? '+' : '') + d }
function hud() {
  if (!net || !net.view) return
  const v = net.view, s = v.state, me = v.you, op = 1 - me
  const fname = v.seats[op] ? v.seats[op].name : 'Friend'
  $('hole').textContent = Math.min(s.hole, PARS.length - 1) + 1; $('par').textContent = PARS[Math.min(s.hole, PARS.length - 1)]
  $('strokes').textContent = s.over ? total(s.cards[me]) : s.cur[me]
  $('total').textContent = vsPar(s.cards[me])
  const row = (seat, label) => `<span class="who"><i class="dot" style="background:${COLORS[seat]}"></i>${label}</span>` + PARS.map((p, i) => {
    const sc = s.cards[seat][i]
    const now = i === s.hole && sc == null && !s.over
    return `<span class="${now ? 'now' : ''} ${sc != null ? (sc < p ? 'under' : sc > p ? 'over' : '') : ''}">${sc ?? (now ? s.cur[seat] : i + 1)}</span>`
  }).join('') + `<span class="who">${total(s.cards[seat])}</span>`
  $('card').innerHTML = `<div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:center;width:100%">${row(me, 'You')}</div><div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:center;width:100%">${row(op, fname)}</div>`
}

function status() {
  const v = net.view, s = v.state, me = v.you, op = 1 - me, friend = v.seats[op]
  const fname = friend ? friend.name : 'Friend'
  let t = net.note ? net.note + ' ' : ''
  if (s.over) t += 'Round done.'
  else if (s.turn === me) t += s.cur[me] ? 'Your turn. Drag back and let go to putt.' : `Your turn on hole ${s.hole + 1}. Drag back and let go to putt.`
  else t += `${fname}'s turn (${s.turn === 0 ? 'white' : 'yellow'} ball).`
  if (friend && !friend.online) t += ` ${fname} is not connected right now.`
  $('status').textContent = t
}

function onState(v) {
  if (!net) return
  const prev = net.view
  const friend = v.seats[1 - v.you]
  if (!friend) {
    net.view = v
    $('wMsg').textContent = 'Send this code to your friend. They open Mini Golf, tap Play a friend and type it in, or just open your link.'
    $('wait').classList.remove('hidden'); return
  }
  $('wait').classList.add('hidden')
  const s = v.state, L = s.last
  // Replay a putt your friend just made (on the hole it was played on), then show the new table.
  if (prev && L && L.id !== net.seenShot && L.seat !== v.you) {
    net.seenShot = L.id
    net.view = prev // keep drawing the old hole while the ball rolls
    net.pendingView = v
    const other = prev.state.balls[v.you]
    api().place(prev.state.balls[L.seat], { ...other, color: COLORS[v.you], sunk: prev.state.in[v.you] }, COLORS[L.seat])
    api().roll(L.from, L.vx, L.vy, COLORS[L.seat], r => (window.__mgReplayDiff = Math.hypot(r.x - L.to.x, r.y - L.to.y)) + setTimeout( // test hook: replay should land where the putt did
      () => { if (net && net.pendingView === v) { net.pendingView = null; apply(v, prev) } }, 350))
    status(); return
  }
  if (L) net.seenShot = L.id
  apply(v, prev)
}

function apply(v, prev) {
  net.view = v; net.sent = false
  const s = v.state, me = v.you, op = 1 - me
  const fname = v.seats[op] ? v.seats[op].name : 'Friend'
  const L = s.last
  net.note = ''
  if (L && (!prev || !prev.state.last || prev.state.last.id !== L.id)) {
    const who = L.seat === me ? 'You' : fname
    net.note = L.water ? `Splash! ${who === 'You' ? 'You get' : who + ' gets'} +1 stroke.` : L.sunk ? `${who} holed it!` : L.picked ? `${who} picked up at 10.` : ''
  }
  if (api().hole() !== Math.min(s.hole, PARS.length - 1)) api().load(Math.min(s.hole, PARS.length - 1))
  // the ball whose turn it is can be putted; the other one waits (drawn a bit faded)
  const active = s.turn >= 0 ? s.turn : me
  const pas = 1 - active
  api().place({ ...s.balls[active], sunk: s.in[active] && !s.over }, { ...s.balls[pas], color: COLORS[pas], sunk: s.in[pas] }, COLORS[active])
  hud(); status()
  // hole summary / round over
  const holeEnded = prev && s.lastHole && (!prev.state.lastHole || prev.state.lastHole.hole !== s.lastHole.hole)
  if (s.over) {
    const tm = total(s.cards[me]), to = total(s.cards[op])
    const asked = v.rematch[me], they = v.rematch[op]
    $('oTitle').textContent = s.over.resigned !== undefined ? 'Round over' : s.over.draw ? 'Tie round!' : s.over.winner === me ? 'You win!' : `${fname} wins`
    $('oMsg').textContent = `You ${tm} (${vsPar(s.cards[me])}), ${fname} ${to} (${vsPar(s.cards[op])}). ${asked ? `Waiting for ${fname}…` : they ? `${fname} wants a rematch.` : 'Play again?'}`
    $('go').textContent = asked ? 'Asked' : 'Rematch'; $('go').disabled = asked
    $('overlay').classList.remove('hidden')
  } else if (holeEnded) {
    const [a, b] = [s.lastHole.strokes[me], s.lastHole.strokes[op]], par = PARS[s.lastHole.hole]
    $('oTitle').textContent = `Hole ${s.lastHole.hole + 1} done`
    $('oMsg').textContent = `Par ${par}. You ${a}, ${fname} ${b}. ${a < b ? 'You win the hole!' : a > b ? `${fname} wins the hole.` : 'Tied hole.'} ${s.turn === me ? 'You putt first next.' : `${fname} putts first next.`}`
    $('go').textContent = 'Next hole'; $('go').disabled = false
    $('overlay').classList.remove('hidden')
  } else { $('go').disabled = false }
}
addEventListener('resize', () => { if (net && net.view) hud() })

const roomInUrl = cleanCode(new URLSearchParams(location.search).get('room'))
if (roomInUrl.length === 4) {
  if (savedName()) go(roomInUrl)
  else { $('pCode').value = roomInUrl; $('netPanel').classList.remove('hidden'); $('pName').focus({ preventScroll: true }) }
}
