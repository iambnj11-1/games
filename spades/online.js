// Spades with a friend (plus two computer players) through the online room server
// (worker/table.js runs spades/rules.js). The table is drawn by the solo code in
// index.html (window.__spShow), turned so that you always sit at the bottom.
import { team } from './rules.js'
import { makeRoom, joinRoom, cleanCode, savedName, saveName, shareLink } from '/online/net.js'

const $ = id => document.getElementById(id)
const HELP = { team: 'You and your friend sit across from each other as a team.', vs: 'You play against your friend. Each of you gets a computer partner.' }
const SIDE = ['South', 'West', 'North', 'East']
let net = null // { code, room, view, holdUntil, pending, lastN }
let mode = 'team'

$('pName').value = savedName()
for (const b of $('modeSeg').children) b.addEventListener('click', () => {
  mode = b.dataset.m
  for (const x of $('modeSeg').children) x.setAttribute('aria-pressed', String(x === b))
  $('modeHelp').textContent = HELP[mode]
})
$('friendBtn').addEventListener('click', () => { if (net) return; $('netErr').textContent = ''; $('netPanel').classList.remove('hidden'); $('makeBtn').focus({ preventScroll: true }) })
$('netClose').addEventListener('click', () => $('netPanel').classList.add('hidden'))
$('makeBtn').addEventListener('click', async () => {
  $('netErr').textContent = ''; saveName($('pName').value); $('makeBtn').disabled = true
  try { go(await makeRoom('spades-' + mode)) } catch (e) { $('netErr').textContent = e.message }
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
  const { url, text } = shareLink(net.code, 'Spades')
  try { if (navigator.share) { await navigator.share({ title: 'Spades', text, url }); return } } catch { return }
  try { await navigator.clipboard.writeText(url); $('wMsg').textContent = 'Link copied. Paste it to your friend.' } catch { $('wMsg').textContent = url }
})
$('cancelBtn').addEventListener('click', () => leave())

function go(code) {
  leave(true)
  for (const id of ['netPanel', 'overlay']) $(id).classList.add('hidden')
  const u = new URL(location.href); u.searchParams.set('room', code); history.replaceState(null, '', u)
  $('wCode').textContent = code; $('wMsg').textContent = 'Connecting…'; $('wait').classList.remove('hidden')
  $('newBtn').textContent = 'Leave'; $('friendBtn').classList.add('hidden')
  net = { code, view: null, room: null, holdUntil: 0, pending: null, lastN: null }
  window.__spNet = {
    bid: n => net && net.room.move({ type: 'bid', n }),
    play: c => net && net.room.move({ type: 'play', card: { s: c.s, r: c.r } }),
    leave: () => leave(),
  }
  net.room = joinRoom(code, {
    name: saveName($('pName').value || savedName()),
    onState: onState,
    onError: m => { leave(); $('netPanel').classList.remove('hidden'); $('netErr').textContent = m },
    onStatus: t => { if (t) $('info').textContent = t },
  })
}
function leave(quiet) {
  if (!net) return
  clearTimeout(net.timer)
  net.room.close(); net = null; window.__spNet = null
  const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u)
  $('wait').classList.add('hidden'); $('overlay').classList.add('hidden')
  $('newBtn').textContent = 'New'; $('friendBtn').classList.remove('hidden')
  $('usName').textContent = 'You + North'; $('themName').textContent = 'West + East'
  document.querySelector('p.status').textContent = 'You and North are partners. Spades always win. First team to 300.'
  if (!quiet) window.__spSolo()
}

function onState(v) {
  if (!net) return
  const friend = v.seats[1 - v.you]
  if (!friend) {
    net.view = v
    $('wMsg').textContent = 'Send this code to your friend. They open Spades, tap Play a friend and type it in, or just open your link.'
    $('wait').classList.remove('hidden'); return
  }
  $('wait').classList.add('hidden')
  // A trick just finished: show it for a moment before the next one.
  const lt = v.state.lastTrick
  if (net.view && lt && lt.n !== net.lastN && net.lastN !== null) {
    net.lastN = lt.n; net.view = v
    show(v, { cards: lt.cards, winner: lt.winner })
    clearTimeout(net.timer)
    net.timer = setTimeout(() => { if (net) show(net.view) }, 1100)
    return
  }
  net.lastN = lt ? lt.n : 0
  net.view = v
  clearTimeout(net.timer)
  show(v)
}

function show(v, hold) {
  const s = v.state, me = s.pos[v.you], fp = s.pos[1 - v.you]
  const friend = v.seats[1 - v.you], fname = friend ? friend.name : 'Friend'
  const rot = p => (p - me + 4) % 4 // table position -> place on screen (0 = you at the bottom)
  const at = Array(4)
  for (let p = 0; p < 4; p++) at[rot(p)] = p
  const names = at.map((p, i) => (i === 0 ? 'You' : p === fp ? fname + (friend && !friend.online ? ' (away)' : '') : `CPU ${SIDE[i]}`))
  const fake = n => Array.from({ length: n }, () => ({ s: 3, r: 2 }))
  const hands = at.map(p => (Array.isArray(s.hands[p]) ? s.hands[p] : fake(s.hands[p])))
  const trickSrc = hold ? hold.cards : s.trick
  const myTeam = team(me)
  const st = {
    hands, bids: at.map(p => s.bids[p]), tricks: at.map(p => s.tricks[p]),
    trick: trickSrc.map(t => ({ p: rot(t.p), c: t.c })), turn: hold || s.phase === 'done' ? -1 : rot(s.at),
    broken: s.broken, phase: s.phase === 'done' ? 'end' : s.phase,
    score: [s.score[myTeam], s.score[1 - myTeam]], bags: [s.bags[myTeam], s.bags[1 - myTeam]], names,
    winP: hold ? rot(hold.winner) : undefined,
  }
  if (hold) st.info = `${names[rot(hold.winner)]} ${rot(hold.winner) === 0 ? 'win' : 'wins'} the trick`
  else if (s.phase === 'bid' && s.at !== me) st.info = `${names[rot(s.at)]} is bidding…`
  else if (s.phase === 'play' && s.at !== me) st.info = `${names[rot(s.at)]} is playing…`
  // team labels
  const partnerName = names[2]
  $('usName').textContent = `You + ${partnerName}`; $('themName').textContent = `${names[1]} + ${names[3]}`
  document.querySelector('p.status').textContent = `${s.mode === 'team' ? `You and ${fname} are partners.` : `You and ${partnerName} are partners against ${fname}.`} Spades always win. First team to 300.`
  window.__spShow(st)
  if (hold) return
  // hand summary / game over
  if (s.phase === 'done' && s.summary) {
    const lines = s.summary.map(x => `${x.team === myTeam ? 'Your team' : 'Their team'}: bid ${x.bid}, took ${x.got} → ${x.pts >= 0 ? '+' : ''}${x.pts}`)
    const btn = $('again')
    if (s.over) {
      const won = s.over.team === myTeam, asked = v.rematch[v.you], they = v.rematch[1 - v.you]
      $('oTitle').textContent = s.over.resigned !== undefined ? 'Game over' : won ? 'Your team wins!' : 'Their team wins'
      $('oMsg').textContent = `${lines.join('. ')}. Final ${st.score[0]} to ${st.score[1]}. ${asked ? `Waiting for ${fname}…` : they ? `${fname} wants a rematch.` : 'Play again?'}`
      btn.textContent = asked ? 'Asked' : 'Rematch'; btn.disabled = asked
      btn.onclick = () => net && net.room.rematch()
    } else {
      const ready = s.ready[v.you]
      $('oTitle').textContent = 'Hand over'
      $('oMsg').textContent = `${lines.join('. ')}.${ready ? ` Waiting for ${fname}…` : s.ready[1 - v.you] ? ` ${fname} is ready.` : ''}`
      btn.textContent = ready ? 'Waiting…' : 'Next hand'; btn.disabled = ready
      btn.onclick = () => net && net.room.move({ type: 'next' })
    }
    $('overlay').classList.remove('hidden')
  } else { $('overlay').classList.add('hidden'); $('again').disabled = false }
}
addEventListener('resize', () => { if (net && net.view && net.view.seats[1 - net.view.you]) show(net.view) })

const roomInUrl = cleanCode(new URLSearchParams(location.search).get('room'))
if (roomInUrl.length === 4) {
  if (savedName()) go(roomInUrl)
  else { $('pCode').value = roomInUrl; $('netPanel').classList.remove('hidden'); $('pName').focus({ preventScroll: true }) }
}
