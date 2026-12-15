// Small client for the online room server (worker/table.js), for games that add
// "Play online" inside their own page (Dominoes first). The room checks every move
// and sends each player what they may see; this file only connects and reconnects.
//
//   const code = await makeRoom('dom-fives-150')
//   const room = joinRoom(code, { name, onState(view) {}, onError(msg) {}, onStatus(text) {} })
//   room.move({...}); room.rematch(); room.resign(); room.close()
//
// view = { game, you, seats: [{ name, online }|null, ...], score, rematch, state }

const nice = e => (e && e.message === 'Failed to fetch' ? 'No connection. Check your internet and try again.' : (e && e.message) || 'Something went wrong.')

export const savedName = () => localStorage.getItem('online.name') || ''
export const saveName = n => { const v = String(n || '').trim().slice(0, 16) || 'Player'; localStorage.setItem('online.name', v); return v }

export async function makeRoom(game) {
  try {
    const r = await fetch('/api/table/new?game=' + encodeURIComponent(game), { method: 'POST' })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.code) throw new Error(j.error || 'Could not make a room.')
    return j.code
  } catch (e) { throw new Error(nice(e)) }
}

export const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4)

export function joinRoom(code, { name, onState, onError, onStatus = () => {} }) {
  let ws = null, retry = 0, dead = false, pingT = null
  const tokKey = 'online.tok.' + code
  function connect() {
    clearInterval(pingT)
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    try { ws = new WebSocket(`${proto}://${location.host}/api/table/ws/${code}`) } catch { return later() }
    const me = ws
    ws.onopen = () => {
      retry = 0; onStatus('')
      me.send(JSON.stringify({ t: 'hello', name, token: localStorage.getItem(tokKey) || '' }))
      pingT = setInterval(() => send({ t: 'ping' }), 25000)
    }
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data) } catch { return }
      if (m.t === 'error') { dead = true; onError(m.msg); return }
      if (m.t === 'welcome') localStorage.setItem(tokKey, m.token)
      if (m.t === 'state') onState(m)
    }
    ws.onclose = () => { if (me !== ws) return; clearInterval(pingT); if (!dead) later() }
  }
  function later() {
    retry++; onStatus('Connection lost. Reconnecting…')
    setTimeout(() => { if (!dead) connect() }, Math.min(8000, 600 * retry))
  }
  function send(m) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true } return false }
  const wake = () => { if (!document.hidden && !dead && (!ws || ws.readyState > 1)) connect() }
  document.addEventListener('visibilitychange', wake)
  connect()
  return {
    code,
    move: move => send({ t: 'move', move }),
    rematch: () => send({ t: 'rematch' }),
    resign: () => send({ t: 'resign' }),
    close() { dead = true; clearInterval(pingT); document.removeEventListener('visibilitychange', wake); try { ws && ws.close(1000, 'left') } catch {} },
  }
}

export function shareLink(code, title) {
  const u = new URL(location.origin + location.pathname); u.searchParams.set('room', code)
  const url = u.toString(), text = `Play ${title} with me. Room code ${code}`
  return { url, text }
}
