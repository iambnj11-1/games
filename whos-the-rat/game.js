// "Who's the Rat?" game page. Talks to the room server at /api/rat/ws/<CODE>.
import {
  W, H, GRID, ROOMS, HALL_COLOR, STATIONS, BELL, COLORS, SPEED, KO_RANGE, REPORT_RANGE, USE_RANGE,
  MIN_PLAYERS, open, roomName,
} from './shared.js'

const $ = id => document.getElementById(id)
const show = (el, on = true) => (typeof el === 'string' ? $(el) : el).classList.toggle('hidden', !on)
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const stationById = Object.fromEntries(STATIONS.map(s => [s.id, s]))

// ---------- state ----------
let ws = null, code = '', meId = null, wantOnline = false, retry = 0, retryTimer = null
let V = null                         // latest personal game state from the server
let skew = 0                         // server clock minus ours
const others = new Map()             // id -> {x,y,tx,ty,alive}
let bodies = []
const me = { x: 24, y: 18, snap: true }
let lastSent = 0, lastSentX = 0, lastSentY = 0
let lastPhase = null
let taskOpen = null
let voteSel = null
const serverNow = () => Date.now() + skew
const player = id => V?.players.find(p => p.id === id)
const colorOf = p => COLORS[p?.color]?.hex || '#888'

// ---------- home ----------
const nameIn = $('name'), codeIn = $('code')
nameIn.value = localStorage.getItem('rat.name') || ''
const fromHash = location.hash.replace('#', '').toUpperCase()
if (/^[A-Z]{4}$/.test(fromHash)) codeIn.value = fromHash
codeIn.addEventListener('input', () => { codeIn.value = codeIn.value.toUpperCase().replace(/[^A-Z]/g, '') })
const homeErr = msg => { $('homeErr').textContent = msg || '' }
function needName() {
  const n = nameIn.value.trim()
  if (!n) { homeErr('Type your name first.'); nameIn.focus(); return null }
  localStorage.setItem('rat.name', n)
  return n
}
$('createBtn').onclick = async () => {
  if (!needName()) return
  homeErr(''); $('createBtn').disabled = true
  try {
    const r = await fetch('/api/rat/new', { method: 'POST' })
    const j = await r.json()
    if (!r.ok) throw new Error(j.error)
    join(j.code)
  } catch (e) { homeErr(e.message && e.message !== 'Failed to fetch' ? e.message : "Couldn't reach the game server. Check your connection.") }
  $('createBtn').disabled = false
}
$('joinBtn').onclick = () => {
  if (!needName()) return
  const c = codeIn.value.trim().toUpperCase()
  if (!/^[A-Z]{4}$/.test(c)) { homeErr('Room codes are 4 letters.'); return }
  join(c)
}
codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click() })

function join(c) {
  code = c; wantOnline = true; retry = 0
  history.replaceState(null, '', '#' + c)
  connect()
}

// ---------- connection ----------
function connect() {
  clearTimeout(retryTimer)
  if (!wantOnline) return
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
  const sock = new WebSocket(`${proto}//${location.host}/api/rat/ws/${code}`)
  ws = sock
  sock.onopen = () => {
    retry = 0
    sock.send(JSON.stringify({ t: 'hello', name: localStorage.getItem('rat.name') || 'Guest', token: sessionStorage.getItem('rat.token.' + code) || '' }))
  }
  sock.onmessage = e => { const m = JSON.parse(e.data); onMsg(m) }
  sock.onclose = ev => {
    if (ws !== sock) return
    ws = null
    if (!wantOnline) return
    if (ev.code === 4001 || ev.code === 4002) return
    if (ev.code === 4000) { wantOnline = false; goHome('This room is open in another tab.'); return }
    show('netNote', true)
    retry++
    if (retry > 20) { wantOnline = false; goHome('Lost the connection to the room.'); return }
    retryTimer = setTimeout(connect, Math.min(4000, 400 * retry))
  }
}
function send(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)) }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wantOnline && (!ws || ws.readyState > 1)) { retry = 0; connect() }
})
setInterval(() => send({ t: 'ping' }), 25_000)

function goHome(err) {
  wantOnline = false
  try { ws?.close() } catch { /* */ }
  ws = null; V = null; lastPhase = null
  history.replaceState(null, '', location.pathname)
  for (const id of ['lobby', 'game', 'roleOv', 'taskOv', 'meetOv', 'resultOv', 'overOv', 'menuOv', 'netNote']) show(id, false)
  show('home', true)
  homeErr(err || '')
}
function leave() {
  send({ t: 'leave' })
  sessionStorage.removeItem('rat.token.' + code)
  goHome()
}

function onMsg(m) {
  switch (m.t) {
    case 'welcome': meId = m.id; sessionStorage.setItem('rat.token.' + code, m.token); show('netNote', false); me.snap = true; break
    case 'error': wantOnline = false; goHome(m.text); break
    case 'state': skew = m.now - Date.now(); V = m; render(); break
    case 'p': onPositions(m); break
    case 'fix': me.x = m.x; me.y = m.y; break
    case 'ko': flash('You got knocked out!<br><small style="font-size:1rem">You are a ghost now. Keep doing your chores.</small>', 3200); closeTask(); break
  }
}

function onPositions(m) {
  const seen = new Set()
  for (const [id, x, y, alive] of m.p) {
    seen.add(id)
    if (id === meId) { if (me.snap) { me.x = x; me.y = y; me.snap = false } continue }
    const o = others.get(id)
    if (o) { o.tx = x; o.ty = y; o.alive = alive !== 0 }
    else others.set(id, { x, y, tx: x, ty: y, alive: alive !== 0 })
  }
  for (const id of [...others.keys()]) if (!seen.has(id)) others.delete(id)
  bodies = m.b.map(([id, x, y]) => ({ id, x, y }))
}

// ---------- screens ----------
function render() {
  const v = V
  const phase = v.phase
  if (phase !== lastPhase) onPhase(lastPhase, phase)
  lastPhase = phase
  show('home', false)
  show('netNote', false)
  show('lobby', phase === 'lobby')
  show('game', phase !== 'lobby')
  if (phase === 'lobby') renderLobby()
  else renderHud()
  show('meetOv', phase === 'meeting')
  if (phase === 'meeting') renderMeeting()
  show('resultOv', phase === 'result')
  if (phase === 'result') renderResult()
  show('overOv', phase === 'over')
  if (phase === 'over') renderOver()
  const roleLeft = v.roleUntil - serverNow()
  if (phase === 'play' && roleLeft > 0 && !$('roleOv').dataset.shown) showRole(roleLeft)
}

function onPhase(from, to) {
  if (to === 'play' && from !== 'play') { me.snap = true; others.clear(); bodies = [] }
  if (to !== 'play') closeTask()
  if (to === 'meeting') {
    voteSel = null
    const m = V.meeting
    flash(m.body ? 'Body reported!' : 'Emergency meeting!', 1400, 'meeting')
  }
  if (to === 'lobby') { delete $('roleOv').dataset.shown; show('roleOv', false) }
  if (to === 'play' && from === 'lobby') delete $('roleOv').dataset.shown
}

function dotSvg(hex, dead) {
  return `<svg class="dot" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 23 V13 a7 7 0 0 1 14 0 V23 Z" fill="${hex}" opacity="${dead ? .35 : 1}"/><ellipse cx="12" cy="7" rx="10" ry="2.4" fill="#111"/><path d="M6 7 Q7 1 12 1.5 Q17 1 18 7 Z" fill="#111"/></svg>`
}

function renderLobby() {
  const v = V
  const here = v.players.filter(p => !p.left)
  $('roomCode').textContent = code
  $('countLine').textContent = here.length < MIN_PLAYERS
    ? `${here.length} of 8 here. You need at least ${MIN_PLAYERS} to start.`
    : `${here.length} of 8 here. Ready when the host is.`
  $('plist').innerHTML = here.map(p => `<li class="${p.id === meId ? 'me' : ''}">${dotSvg(colorOf(p))}<span class="n">${esc(p.name)}</span>${p.host ? '<span class="tag">host</span>' : ''}</li>`).join('')
  const mine = player(meId)
  const used = new Set(here.filter(p => p.id !== meId).map(p => p.color))
  $('colors').innerHTML = COLORS.map((c, i) => `<button style="background:${c.hex}" data-c="${i}" aria-label="${c.name}" class="${mine?.color === i ? 'mine' : ''}" ${used.has(i) ? 'disabled' : ''}></button>`).join('')
  const isHost = v.host === meId
  show('hostBox', isHost)
  show('waitHost', !isHost)
  if (isHost) {
    const two = here.length >= 6
    for (const b of $('ratSeg').querySelectorAll('button')) {
      const n = +b.dataset.n
      b.classList.toggle('on', (two ? v.rats : 1) === n)
      b.disabled = n === 2 && !two
    }
    $('ratNote').textContent = two ? '' : '2 Rats needs 6 or more players.'
    $('startBtn').disabled = here.length < MIN_PLAYERS
    $('startBtn').textContent = here.length < MIN_PLAYERS ? `Need ${MIN_PLAYERS - here.length} more` : 'Start game'
  }
}
$('colors').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) send({ t: 'color', c: +b.dataset.c }) }
$('ratSeg').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) send({ t: 'rats', n: +b.dataset.n }) }
$('startBtn').onclick = () => send({ t: 'start' })
$('leaveLobby').onclick = leave
$('shareBtn').onclick = async () => {
  const url = `${location.origin}${location.pathname}#${code}`
  const text = `Join my game of Who's the Rat? Room code ${code}`
  try {
    if (navigator.share) await navigator.share({ title: "Who's the Rat?", text, url })
    else { await navigator.clipboard.writeText(url); $('shareBtn').textContent = 'Link copied!'; setTimeout(() => { $('shareBtn').textContent = 'Share invite link' }, 1800) }
  } catch { /* cancelled */ }
}

function showRole(ms) {
  const v = V
  const ov = $('roleOv')
  ov.dataset.shown = '1'
  const rat = v.role === 'rat'
  $('roleTitle').textContent = rat ? 'The Rat' : 'Crew'
  $('roleTitle').className = rat ? 'rat' : 'crew'
  $('roleText').textContent = rat
    ? 'Knock out the crew without getting caught. Fake your chores so nobody suspects you.'
    : `Do your chores around the hotel. Watch out: ${v.players.length >= 6 && v.rats === 2 ? 'two of you are Rats' : 'one of you is a Rat'}.`
  const mates = rat ? v.players.filter(p => p.rat && p.id !== meId) : []
  $('roleMates').innerHTML = mates.length ? '<p class="small">Your fellow Rat:</p>' + mates.map(p => `<span class="chip">${dotSvg(colorOf(p))}${esc(p.name)}</span>`).join('') : ''
  show(ov, true)
  setTimeout(() => show(ov, false), Math.max(500, ms))
}

function renderHud() {
  const v = V
  const rat = v.role === 'rat'
  const { done, total } = v.progress
  $('progBar').style.width = total ? `${(100 * done / total).toFixed(1)}%` : '0'
  $('tasksTitle').textContent = rat ? 'Crew chores (fake yours)' : `Chores ${done}/${total}`
  const items = v.tasks.map(t => `<li class="${t.done ? 'done' : ''}">${esc(stationById[t.id].label)} <span class="muted">· ${roomName(stationById[t.id].x, stationById[t.id].y)}</span></li>`)
  if (rat) items.unshift('<li class="note">You can\'t really do these. Stand near them to look busy.</li>')
  $('taskList').innerHTML = items.join('')
  show('ghostNote', !v.alive && v.phase === 'play')
  show('koBtn', rat && v.alive)
}
$('tasksToggle').onclick = () => $('taskBox').classList.toggle('collapsed')
$('menuBtn').onclick = () => show('menuOv', true)
$('menuClose').onclick = () => show('menuOv', false)
$('menuLeave').onclick = () => { show('menuOv', false); leave() }

// ---------- actions ----------
function nearest(list, range) {
  let best = null, bd = range
  for (const it of list) { const d = dist(me, it); if (d <= bd) { bd = d; best = it } }
  return best
}
function targets() {
  if (!V || V.phase !== 'play' || V.role !== 'rat' || !V.alive) return null
  const list = []
  for (const [id, o] of others) { const p = player(id); if (p && o.alive && !p.rat && p.alive) list.push({ id, x: o.x, y: o.y }) }
  return nearest(list, KO_RANGE)
}
function useTarget() {
  if (!V || V.phase !== 'play') return null
  if (V.alive && V.meetingsLeft > 0 && dist(me, BELL) <= USE_RANGE) return { bell: true }
  if (V.role !== 'crew') return null
  const todo = V.tasks.filter(t => !t.done).map(t => stationById[t.id])
  const s = nearest(todo, USE_RANGE)
  return s ? { station: s } : null
}
function updateButtons() {
  if (!V || V.phase !== 'play') return
  const now = serverNow()
  const koLeft = Math.ceil((V.koReadyAt - now) / 1000)
  const tgt = targets()
  $('koBtn').disabled = koLeft > 0 || !tgt
  $('koBtn').classList.toggle('on', koLeft <= 0 && !!tgt)
  $('koTime').textContent = koLeft > 0 ? koLeft : ''
  const body = V.alive ? nearest(bodies, REPORT_RANGE) : null
  $('reportBtn').disabled = !body
  $('reportBtn').classList.toggle('on', !!body)
  show('reportBtn', V.alive)
  const u = useTarget()
  const bellWait = u?.bell ? Math.ceil((V.meetingReadyAt - now) / 1000) : 0
  $('useBtn').disabled = !u || bellWait > 0
  $('useBtn').classList.toggle('on', !!u && bellWait <= 0)
  $('useBtn').querySelector('b').textContent = u?.bell ? (bellWait > 0 ? `Bell ${bellWait}` : 'Ring bell') : 'Use'
  $('roomLabel').textContent = roomName(me.x, me.y)
}
$('koBtn').onclick = () => { const t = targets(); if (t) send({ t: 'ko', id: t.id }) }
$('reportBtn').onclick = () => { const b = nearest(bodies, REPORT_RANGE); if (b) send({ t: 'report', id: b.id }) }
$('useBtn').onclick = () => {
  const u = useTarget()
  if (!u) return
  if (u.bell) send({ t: 'bell' })
  else openTask(u.station)
}
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || !V || V.phase !== 'play' || taskOpen) return
  if (e.key === 'e' || e.key === 'E' || e.key === ' ') { e.preventDefault(); $('useBtn').click() }
  if (e.key === 'q' || e.key === 'Q') $('koBtn').click()
  if (e.key === 'r' || e.key === 'R') $('reportBtn').click()
})

// ---------- chores ----------
function openTask(s) {
  taskOpen = s
  $('taskTitle').textContent = s.label
  const body = $('taskBody')
  body.innerHTML = ''
  ;({ wires: taskWires, code: taskCode, hold: taskHold, order: taskOrder })[s.kind](body, () => finishTask(s))
  show('taskOv', true)
}
function closeTask() { taskOpen = null; show('taskOv', false); $('taskBody').innerHTML = '' }
function finishTask(s) {
  send({ t: 'task', id: s.id })
  $('taskBody').innerHTML = '<div class="done-msg">Done!</div>'
  setTimeout(() => { if (taskOpen === s) closeTask() }, 650)
}
$('taskClose').onclick = closeTask

function taskWires(el, done) {
  const cols = ['#d9534f', '#4a7fd9', '#e2b54a', '#e07ab8']
  const right = [0, 1, 2, 3].sort(() => Math.random() - .5)
  el.innerHTML = `<p class="muted small">Tap a wire on the left, then the same color on the right.</p>
    <div class="wires"><svg id="wireSvg"></svg>
    <div class="plugs l">${cols.map((c, i) => `<div class="plug" data-s="l" data-i="${i}" style="background:${c}"></div>`).join('')}</div>
    <div class="plugs r">${right.map(i => `<div class="plug" data-s="r" data-i="${i}" style="background:${cols[i]}"></div>`).join('')}</div></div>`
  let sel = null, made = 0
  const box = el.querySelector('.wires'), svg = el.querySelector('svg')
  box.onclick = e => {
    const p = e.target.closest('.plug')
    if (!p || p.classList.contains('used')) return
    if (p.dataset.s === 'l') { box.querySelectorAll('.plug.sel').forEach(x => x.classList.remove('sel')); sel = p; p.classList.add('sel'); return }
    if (!sel) return
    if (p.dataset.i !== sel.dataset.i) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); return }
    const b = box.getBoundingClientRect(), a = sel.getBoundingClientRect(), c = p.getBoundingClientRect()
    svg.insertAdjacentHTML('beforeend', `<line x1="${a.right - b.left}" y1="${a.top + a.height / 2 - b.top}" x2="${c.left - b.left}" y2="${c.top + c.height / 2 - b.top}" stroke="${cols[+p.dataset.i]}" stroke-width="8" stroke-linecap="round"/>`)
    sel.classList.remove('sel'); sel.classList.add('used'); p.classList.add('used'); sel = null
    if (++made === 4) setTimeout(done, 300)
  }
}
function taskCode(el, done) {
  const target = String(Math.floor(1000 + Math.random() * 9000))
  el.innerHTML = `<p class="muted small">Punch in the code from the note.</p><div class="codenote">${target}</div>
    <div class="screen-num" id="codeScreen"></div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="c">&#9003;</button><button data-k="0">0</button><span></span></div>`
  let typed = ''
  const scr = el.querySelector('#codeScreen')
  el.querySelector('.keys').onclick = e => {
    const k = e.target.closest('button')?.dataset.k
    if (!k) return
    if (k === 'c') typed = typed.slice(0, -1)
    else if (typed.length < 4) typed += k
    scr.textContent = typed
    if (typed.length === 4) {
      if (typed === target) done()
      else { scr.classList.remove('shake'); void scr.offsetWidth; scr.classList.add('shake'); setTimeout(() => { typed = ''; scr.textContent = '' }, 350) }
    }
  }
}
function taskHold(el, done) {
  el.innerHTML = `<p class="muted small">Press and hold until the bar is full.</p><button class="hold-btn">Hold</button><div class="meter"><i></i></div>`
  const btn = el.querySelector('.hold-btn'), bar = el.querySelector('.meter i')
  let v = 0, holding = false, last = 0, raf = 0, finished = false
  const step = t => {
    const dt = last ? (t - last) / 1000 : 0; last = t
    v = Math.max(0, Math.min(1, v + (holding ? dt / 2.6 : -dt / 1.2)))
    bar.style.width = (v * 100) + '%'
    if (v >= 1 && !finished) { finished = true; return done() }
    if (el.isConnected) raf = requestAnimationFrame(step)
  }
  raf = requestAnimationFrame(step)
  const on = e => { e.preventDefault(); holding = true; btn.classList.add('down') }
  const off = () => { holding = false; btn.classList.remove('down') }
  btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointerleave', off); btn.addEventListener('pointercancel', off)
  btn.addEventListener('contextmenu', e => e.preventDefault())
}
function taskOrder(el, done) {
  const nums = [1, 2, 3, 4, 5, 6].sort(() => Math.random() - .5)
  el.innerHTML = `<p class="muted small">Tap the numbers from 1 to 6, in order.</p><div class="order">${nums.map(n => `<button data-n="${n}">${n}</button>`).join('')}</div>`
  let next = 1
  const grid = el.querySelector('.order')
  grid.onclick = e => {
    const b = e.target.closest('button')
    if (!b || b.classList.contains('ok')) return
    if (+b.dataset.n === next) { b.classList.add('ok'); if (++next > 6) setTimeout(done, 250) }
    else { next = 1; grid.querySelectorAll('.ok').forEach(x => x.classList.remove('ok')); grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake') }
  }
}

// ---------- meeting ----------
function renderMeeting() {
  const v = V, m = v.meeting
  const caller = player(m.caller), body = m.body && player(m.body)
  $('meetTitle').textContent = body ? 'Body reported' : 'Emergency meeting'
  $('meetSub').innerHTML = body ? `${esc(caller?.name)} found ${esc(body.name)} knocked out.` : `${esc(caller?.name)} rang the front desk bell.`
  const voted = new Set(m.voted)
  const canVote = v.alive && !m.myVote
  $('voteGrid').innerHTML = v.players.filter(p => !p.left).map(p => {
    const out = !p.alive
    const cls = [out ? 'out' : '', voteSel === p.id ? 'sel' : '', m.myVote === p.id ? 'mine' : ''].join(' ')
    return `<button data-id="${p.id}" class="${cls}" ${out || !canVote ? 'disabled' : ''}>${dotSvg(colorOf(p), out)}<span class="n">${esc(p.name)}${p.id === meId ? ' (you)' : ''}${p.rat && p.id !== meId ? ' 🐀' : ''}</span>${voted.has(p.id) ? '<span class="badge">voted</span>' : ''}</button>`
  }).join('')
  $('skipBtn').disabled = !canVote
  $('skipBtn').textContent = voteSel ? 'Cancel' : 'Skip vote'
  const note = $('voteNote')
  if (!v.alive) note.textContent = "You're out, so you can only watch."
  else if (m.myVote) note.textContent = m.myVote === 'skip' ? 'You skipped.' : `You voted for ${player(m.myVote)?.name}.`
  else if (voteSel) note.innerHTML = `<button class="btn small" id="confirmVote">Vote ${esc(player(voteSel)?.name)}</button>`
  else note.textContent = 'Tap a name to vote.'
  $('confirmVote')?.addEventListener('click', () => { send({ t: 'vote', id: voteSel }); voteSel = null })
  const log = $('chatLog')
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 30
  log.innerHTML = '<div class="sys">Talk it over. Who is acting strange?</div>' + m.chat.map(c => {
    const p = player(c.id)
    return `<div class="m"><b style="color:${colorOf(p)}">${esc(p?.name || '?')}</b>${esc(c.text)}</div>`
  }).join('')
  if (atBottom) log.scrollTop = log.scrollHeight
  show('chatForm', v.alive)
}
$('voteGrid').onclick = e => {
  const b = e.target.closest('button')
  if (!b || b.disabled) return
  voteSel = voteSel === b.dataset.id ? null : b.dataset.id
  renderMeeting()
}
$('skipBtn').onclick = () => {
  if (voteSel) { voteSel = null; renderMeeting(); return }
  send({ t: 'vote', id: 'skip' })
}
$('chatForm').onsubmit = e => {
  e.preventDefault()
  const t = $('chatText').value.trim()
  if (t) send({ t: 'chat', text: t })
  $('chatText').value = ''
}

function renderResult() {
  const r = V.result
  const out = r.out && player(r.out)
  $('resultTitle').textContent = out ? `${out.name} was thrown out` : 'Nobody was thrown out'
  $('resultText').textContent = out ? (r.wasRat ? `${out.name} was a Rat.` : `${out.name} was not a Rat.`) : (r.tie ? 'The vote was a tie.' : 'Most people skipped.')
  const counts = Object.entries(r.tally).sort((a, b) => b[1] - a[1])
  $('resultVotes').innerHTML = counts.map(([id, n]) => {
    const p = player(id)
    return `<span class="chip">${id === 'skip' ? '<span style="padding-left:6px">Skip</span>' : dotSvg(colorOf(p)) + esc(p?.name)} · ${n}</span>`
  }).join('')
}

function renderOver() {
  const v = V, w = v.winner
  const iWon = (w.side === 'rat') === (v.role === 'rat')
  $('overTitle').textContent = w.side === 'rat' ? 'The Rats win' : 'The crew wins'
  $('overTitle').style.color = iWon ? 'var(--green)' : 'var(--red)'
  $('overText').textContent = `${w.why} ${iWon ? 'You won!' : 'Better luck next time.'}`
  $('overList').innerHTML = v.players.map(p => `<li class="${p.id === meId ? 'me' : ''}">${dotSvg(colorOf(p), !p.alive)}<span class="n">${esc(p.name)}</span><span class="tag ${p.rat ? 'rat' : 'crew'}">${p.rat ? 'Rat' : 'Crew'}</span></li>`).join('')
  const isHost = v.host === meId
  show('againBtn', isHost); show('overWait', !isHost)
}
$('againBtn').onclick = () => send({ t: 'lobby' })
$('overLeave').onclick = leave

let flashTimer = 0
function flash(html, ms, cls = '') {
  const f = $('flash')
  f.innerHTML = html; f.className = 'flash ' + cls
  clearTimeout(flashTimer); flashTimer = setTimeout(() => show(f, false), ms)
}

// ---------- input ----------
const keys = new Set()
addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT') keys.add(e.key.toLowerCase()) })
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()))
addEventListener('blur', () => keys.clear())
const stick = { id: null, ox: 0, oy: 0, dx: 0, dy: 0 }
const canvas = $('view')
canvas.addEventListener('pointerdown', e => {
  if (stick.id !== null) return
  stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.dx = stick.dy = 0
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== stick.id) return
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy
  const len = Math.hypot(dx, dy), max = 55
  if (len > max) { stick.ox += dx - dx * max / len; stick.oy += dy - dy * max / len; dx = dx * max / len; dy = dy * max / len }
  stick.dx = dx / max; stick.dy = dy / max
})
const endStick = e => { if (e.pointerId === stick.id) { stick.id = null; stick.dx = stick.dy = 0 } }
canvas.addEventListener('pointerup', endStick)
canvas.addEventListener('pointercancel', endStick)

function inputDir() {
  let x = 0, y = 0
  if (keys.has('arrowleft') || keys.has('a')) x -= 1
  if (keys.has('arrowright') || keys.has('d')) x += 1
  if (keys.has('arrowup') || keys.has('w')) y -= 1
  if (keys.has('arrowdown') || keys.has('s')) y += 1
  if (x || y) { const l = Math.hypot(x, y); return [x / l, y / l] }
  const l = Math.hypot(stick.dx, stick.dy)
  if (l < 0.18) return [0, 0]
  const k = Math.min(1, l) / l
  return [stick.dx * k, stick.dy * k]
}

// ---------- drawing ----------
const ctx = canvas.getContext('2d')
let T = 32, dpr = 1, mapCanvas = null, cw = 0, ch = 0
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1)
  cw = innerWidth; ch = innerHeight
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr)
  T = Math.max(26, Math.min(48, Math.min(cw, ch) / 11))
  mapCanvas = drawMap()
}
addEventListener('resize', resize)

function drawMap() {
  const c = document.createElement('canvas')
  const s = T * dpr
  c.width = Math.ceil(W * s); c.height = Math.ceil(H * s)
  const g = c.getContext('2d')
  g.fillStyle = '#07080b'; g.fillRect(0, 0, c.width, c.height)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const t = GRID[j * W + i]
    if (!t) continue
    const base = t === 1 ? HALL_COLOR : ROOMS[t - 2].color
    g.fillStyle = base; g.fillRect(i * s, j * s, s + 1, s + 1)
    if ((i + j) % 2) { g.fillStyle = 'rgba(255,255,255,.025)'; g.fillRect(i * s, j * s, s, s) }
  }
  // wall faces: a lit strip below every wall tile that touches the floor from above
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (GRID[j * W + i]) continue
    const below = j + 1 < H && GRID[(j + 1) * W + i]
    if (below) {
      g.fillStyle = '#3a3426'; g.fillRect(i * s, j * s + s * .45, s + 1, s * .55)
      g.fillStyle = '#e2b54a'; g.globalAlpha = .25; g.fillRect(i * s, j * s + s - 2 * dpr, s + 1, 2 * dpr); g.globalAlpha = 1
    }
    const edge = (di, dj) => { const a = i + di, b = j + dj; return a >= 0 && b >= 0 && a < W && b < H && GRID[b * W + a] }
    g.fillStyle = 'rgba(226,181,74,.18)'
    if (edge(1, 0)) g.fillRect(i * s + s - 2 * dpr, j * s, 2 * dpr, s)
    if (edge(-1, 0)) g.fillRect(i * s, j * s, 2 * dpr, s)
    if (edge(0, -1)) g.fillRect(i * s, j * s, s, 2 * dpr)
  }
  // rugs and room names
  g.textAlign = 'center'; g.textBaseline = 'middle'
  for (const r of ROOMS) {
    g.strokeStyle = 'rgba(226,181,74,.12)'; g.lineWidth = 2 * dpr
    g.strokeRect((r.x + 1) * s, (r.y + 1.3) * s, (r.w - 2) * s, (r.h - 2.3) * s)
    g.fillStyle = 'rgba(236,233,226,.13)'
    g.font = `700 ${Math.round(s * .7)}px Impact, "Arial Narrow Bold", sans-serif`
    g.fillText(r.name.toUpperCase(), (r.x + r.w / 2) * s, (r.y + r.h / 2 + .4) * s)
  }
  // front desk
  g.fillStyle = '#4a3a22'; g.fillRect((BELL.x - 2) * s, (BELL.y - .55) * s, 4 * s, .7 * s)
  g.fillStyle = '#5c4a2c'; g.fillRect((BELL.x - 2) * s, (BELL.y - .55) * s, 4 * s, .18 * s)
  return c
}

function drawPerson(x, y, hex, name, { ghost = false, face = 1, bob = 0, rat = false } = {}) {
  const s = T
  ctx.save()
  ctx.translate(x, y + bob)
  ctx.globalAlpha = ghost ? .45 : 1
  if (!ghost) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, s * .42, s * .36, s * .1, 0, 0, 7); ctx.fill() }
  ctx.scale(face, 1)
  // body (coat)
  ctx.fillStyle = hex
  ctx.beginPath()
  ctx.moveTo(-s * .32, s * .42); ctx.lineTo(-s * .32, -s * .05)
  ctx.arc(0, -s * .05, s * .32, Math.PI, 0)
  ctx.lineTo(s * .32, s * .42)
  if (ghost) { ctx.lineTo(s * .16, s * .3); ctx.lineTo(0, s * .42); ctx.lineTo(-s * .16, s * .3) }
  ctx.closePath(); ctx.fill()
  // coat lapel
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = Math.max(1, s * .04)
  ctx.beginPath(); ctx.moveTo(-s * .05, s * .05); ctx.lineTo(s * .08, s * .4); ctx.stroke()
  // eye band
  ctx.fillStyle = 'rgba(10,11,14,.85)'
  ctx.beginPath(); ctx.roundRect(-s * .12, -s * .16, s * .4, s * .14, s * .07); ctx.fill()
  ctx.fillStyle = rat ? '#e0574f' : '#e2b54a'
  ctx.beginPath(); ctx.arc(s * .02, -s * .09, s * .035, 0, 7); ctx.arc(s * .17, -s * .09, s * .035, 0, 7); ctx.fill()
  // fedora
  ctx.fillStyle = '#15161b'
  ctx.beginPath(); ctx.ellipse(0, -s * .33, s * .42, s * .08, 0, 0, 7); ctx.fill()
  ctx.beginPath(); ctx.moveTo(-s * .24, -s * .33); ctx.quadraticCurveTo(-s * .22, -s * .62, 0, -s * .58); ctx.quadraticCurveTo(s * .22, -s * .62, s * .24, -s * .33); ctx.fill()
  ctx.fillStyle = '#e2b54a'; ctx.fillRect(-s * .24, -s * .4, s * .48, s * .06)
  ctx.restore()
  if (name) {
    ctx.font = `600 ${Math.max(11, s * .34)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'
    ctx.globalAlpha = ghost ? .6 : 1
    ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(name, x, y - s * .68 + bob)
    ctx.fillStyle = rat ? '#ff8a80' : '#ece9e2'; ctx.fillText(name, x, y - s * .68 + bob)
    ctx.globalAlpha = 1
  }
}

function drawBody(x, y, hex) {
  const s = T
  ctx.save(); ctx.translate(x, y)
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, s * .2, s * .5, s * .14, 0, 0, 7); ctx.fill()
  ctx.fillStyle = hex
  ctx.beginPath(); ctx.roundRect(-s * .45, -s * .05, s * .8, s * .3, s * .15); ctx.fill()
  ctx.fillStyle = '#15161b'; ctx.beginPath(); ctx.ellipse(s * .48, s * .12, s * .12, s * .2, .5, 0, 7); ctx.fill()
  ctx.fillStyle = '#e2b54a'; ctx.font = `700 ${s * .3}px system-ui`; ctx.textAlign = 'center'
  ctx.fillText('z z', -s * .05, -s * .2)
  ctx.restore()
}

function drawStation(s, mine, t) {
  const x = s.x * T, y = s.y * T
  ctx.save()
  if (mine) {
    const pulse = .5 + .5 * Math.sin(t / 300)
    ctx.fillStyle = `rgba(226,181,74,${.12 + .18 * pulse})`
    ctx.beginPath(); ctx.arc(x, y, T * (.6 + .1 * pulse), 0, 7); ctx.fill()
  }
  ctx.fillStyle = mine ? '#e2b54a' : '#4a4639'
  ctx.strokeStyle = '#0b0c10'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(x - T * .28, y - T * .28, T * .56, T * .56, T * .1); ctx.fill(); ctx.stroke()
  ctx.fillStyle = '#17130a'; ctx.font = `700 ${T * .34}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText({ wires: '⚡', code: '#', hold: '◉', order: '≡' }[s.kind], x, y + 1)
  ctx.restore()
}

let lastT = 0
function frame(t) {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 0)
  lastT = t
  if (V?.phase === 'meeting') $('meetTimer').textContent = Math.max(0, Math.ceil((V.meeting.endsAt - serverNow()) / 1000))
  if (!V || V.phase === 'lobby' || !mapCanvas) return
  const playing = V.phase === 'play' && !taskOpen && serverNow() > V.roleUntil
  // move me
  if (playing) {
    const [dx, dy] = inputDir()
    if (dx || dy) {
      const step = SPEED * dt
      const ghost = !V.alive
      const nx = me.x + dx * step, ny = me.y + dy * step
      if (ghost) { me.x = Math.max(1, Math.min(W - 1, nx)); me.y = Math.max(1, Math.min(H - 1, ny)) }
      else {
        if (open(nx, me.y)) me.x = nx
        if (open(me.x, ny)) me.y = ny
      }
      me.face = dx < -0.1 ? -1 : dx > 0.1 ? 1 : (me.face || 1)
      me.moving = true
    } else me.moving = false
    if (t - lastSent > 125 && (Math.abs(me.x - lastSentX) > 0.01 || Math.abs(me.y - lastSentY) > 0.01)) {
      send({ t: 'pos', x: +me.x.toFixed(2), y: +me.y.toFixed(2) })
      lastSent = t; lastSentX = me.x; lastSentY = me.y
    }
  }
  // smooth the others
  const k = 1 - Math.pow(0.0005, dt)
  for (const o of others.values()) {
    const ddx = o.tx - o.x
    o.face = ddx < -0.02 ? -1 : ddx > 0.02 ? 1 : (o.face || 1)
    o.moving = Math.hypot(o.tx - o.x, o.ty - o.y) > 0.02
    if (Math.hypot(o.tx - o.x, o.ty - o.y) > 4) { o.x = o.tx; o.y = o.ty } else { o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k }
  }
  updateButtons()

  // camera
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#07080b'; ctx.fillRect(0, 0, cw, ch)
  const camX = me.x * T - cw / 2, camY = me.y * T - ch / 2
  ctx.drawImage(mapCanvas, -camX, -camY, mapCanvas.width / dpr, mapCanvas.height / dpr)
  ctx.translate(-camX, -camY)
  // bell
  ctx.fillStyle = '#c9a24a'; ctx.beginPath(); ctx.arc(BELL.x * T, (BELL.y - .35) * T, T * .2, Math.PI, 0); ctx.fill()
  ctx.fillRect(BELL.x * T - T * .25, (BELL.y - .35) * T, T * .5, T * .06)
  // stations
  const mine = new Set(V.role === 'crew' || V.role === 'rat' ? V.tasks.filter(x => !x.done).map(x => x.id) : [])
  for (const s of STATIONS) drawStation(s, mine.has(s.id), t)
  for (const b of bodies) drawBody(b.x * T, b.y * T, colorOf(player(b.id)))
  // people, back to front
  const list = []
  for (const [id, o] of others) { const p = player(id); if (p) list.push({ x: o.x, y: o.y, p, o }) }
  list.push({ x: me.x, y: me.y, p: player(meId), o: me })
  list.sort((a, b) => a.y - b.y)
  for (const { x, y, p, o } of list) {
    if (!p) continue
    const ghost = p.id === meId ? !V.alive : o.alive === false
    const bob = o.moving ? Math.sin(t / 70) * T * .04 : 0
    drawPerson(x * T, y * T, colorOf(p), p.name, { ghost, face: o.face || 1, bob, rat: V.role === 'rat' && p.rat })
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  // darkness: you only see near you (ghosts see everything)
  if (V.alive && V.phase === 'play') {
    const r = (V.role === 'rat' ? 7 : 5.2) * T
    const g = ctx.createRadialGradient(cw / 2, ch / 2, r * .55, cw / 2, ch / 2, r)
    g.addColorStop(0, 'rgba(4,5,8,0)'); g.addColorStop(1, 'rgba(4,5,8,.94)')
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch)
  }
  // thumb stick
  if (stick.id !== null) {
    ctx.strokeStyle = 'rgba(236,233,226,.35)'; ctx.lineWidth = 3
    ctx.beginPath(); ctx.arc(stick.ox, stick.oy, 55, 0, 7); ctx.stroke()
    ctx.fillStyle = 'rgba(226,181,74,.6)'
    ctx.beginPath(); ctx.arc(stick.ox + stick.dx * 55, stick.oy + stick.dy * 55, 24, 0, 7); ctx.fill()
  }
  // close a chore if you walked away or got knocked out mid-chore
  if (taskOpen && (dist(me, taskOpen) > USE_RANGE + 1 || V.phase !== 'play')) closeTask()
}
resize()
requestAnimationFrame(frame)
if (location.search.includes('debug')) window.__rat = { openTask: id => openTask(stationById[id]), me }
