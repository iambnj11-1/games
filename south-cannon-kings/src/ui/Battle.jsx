import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { MISSIONS, RANKS } from '../game/data.js'
import {
  living, moveOptions, pathTo, targetsFor, shotInfo, coverAround,
  doMove, doShoot, doReload, doHide, endCrewTurn, crewDone,
  doOverwatch, doSkill, skillReady, chargeTargets, patchTargets,
} from '../game/rules.js'
import { enemyStep } from '../game/ai.js'
import { Icon, Hp } from './bits.jsx'

const sleep = ms => new Promise(r => setTimeout(r, ms))
const TILE_NAMES = { '#': 'wall', C: 'car', d: 'dumpster', h: 'crates', b: 'lowwall' }

export default function Battle({ battle, onChange, onFinish, onHelp, onExit }) {
  const b = battle
  const mission = MISSIONS[b.missionIndex]
  const [sel, setSel] = useState(() => living(b, 'crew').find(u => u.ap > 0)?.id)
  const [preview, setPreview] = useState(null) // {x, y} tile picked once, tap again to go
  const [targetId, setTargetId] = useState(null)
  const [mode, setMode] = useState('shoot') // 'shoot' or 'charge'
  const [busy, setBusy] = useState(false)
  const [anim, setAnim] = useState({}) // id -> {x, y} while a token is walking
  const [fx, setFx] = useState([])
  const [banner, setBanner] = useState(null)
  const [toast, setToast] = useState(null)
  const [menu, setMenu] = useState(false)
  const stateRef = useRef(b)
  stateRef.current = b

  const unit = b.units.find(u => u.id === sel && u.alive && u.side === 'crew')
  const myTurn = b.phase === 'crew' && !busy
  const opts = useMemo(() => (unit && myTurn ? moveOptions(b, unit) : { near: new Map(), far: new Map() }), [b, unit, myTurn])
  const targets = useMemo(() => {
    if (!unit || !myTurn) return []
    return mode === 'charge' ? chargeTargets(b, unit) : targetsFor(b, unit)
  }, [b, unit, myTurn, mode])
  const target = targets.find(t => t.target.id === targetId)
  const enemiesLeft = living(b, 'enemy').length
  const enemiesTotal = b.units.filter(u => u.side === 'enemy').length

  // ---------- board size ----------
  const wrapRef = useRef(null)
  const [cell, setCell] = useState(36)
  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const fit = () => setCell(Math.max(24, Math.floor(Math.min(el.clientWidth / b.w, el.clientHeight / b.h))))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [b.w, b.h])

  // ---------- playing out what happened ----------
  async function play(events, s) {
    for (const e of events) {
      if (e.type === 'move') {
        for (const p of e.path) { setAnim(a => ({ ...a, [e.id]: p })); await sleep(85) }
      } else if (e.type === 'shot') {
        const from = s.units.find(u => u.id === e.id), to = s.units.find(u => u.id === e.targetId)
        const key = Math.random()
        const text = (e.watch ? 'OVERWATCH ' : '') + (e.hit ? `${e.crit ? 'CRIT ' : ''}-${e.dmg}` : 'MISS')
        setFx(f => [...f, { key, kind: 'line', from, to, melee: e.melee, hit: e.hit }])
        await sleep(260)
        setFx(f => [...f.filter(x => x.key !== key), { key, kind: 'pop', at: to, text, hit: e.hit, crit: e.crit, killed: e.killed }])
        await sleep(e.killed ? 900 : 650)
        setFx(f => f.filter(x => x.key !== key))
      } else if (['reload', 'hide', 'watch', 'skill'].includes(e.type)) {
        const u = s.units.find(x => x.id === e.id)
        const key = Math.random()
        const text = e.text || { reload: 'RELOAD', hide: 'HIDING', watch: 'OVERWATCH' }[e.type]
        setFx(f => [...f, { key, kind: 'pop', at: u, text, info: !e.heal, heal: e.heal }])
        await sleep(550)
        setFx(f => f.filter(x => x.key !== key))
      }
    }
    setAnim({})
  }

  function flash(text, ms = 1000) { setBanner(text); setTimeout(() => setBanner(null), ms) }
  function say(text) { setToast(text); setTimeout(() => setToast(t => (t === text ? null : t)), 1800) }

  async function act(r) {
    if (r.state === b) return
    setBusy(true)
    setPreview(null)
    setTargetId(null)
    setMode('shoot')
    // Start walking tokens from where they were, not where they end up.
    const mv = r.events.find(e => e.type === 'move')
    if (mv) setAnim(a => ({ ...a, [mv.id]: mv.path[0] }))
    onChange(r.state)
    await play(r.events, r.state)
    setBusy(false)
    if (r.state.phase === 'won' || r.state.phase === 'lost') return
    const me = r.state.units.find(u => u.id === sel)
    if (!me?.alive || me.ap <= 0) {
      const next = living(r.state, 'crew').find(u => u.ap > 0)
      if (next) setSel(next.id)
    }
  }

  // Auto end turn when everyone is out of actions.
  useEffect(() => {
    if (b.phase !== 'crew' || busy || !crewDone(b)) return
    const t = setTimeout(() => onChange(endCrewTurn(stateRef.current)), 450)
    return () => clearTimeout(t)
  }, [b, busy])

  // Enemy turn: one action at a time.
  const mounted = useRef(true)
  const running = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    if (b.phase !== 'enemy' || running.current) return
    running.current = true
    ;(async () => {
      setBusy(true)
      flash('ENEMY TURN')
      await sleep(900)
      let s = stateRef.current
      while (mounted.current) {
        const r = enemyStep(s)
        const mv = r.events.find(e => e.type === 'move')
        if (mv) setAnim(a => ({ ...a, [mv.id]: mv.path[0] }))
        onChange(r.state)
        s = r.state
        await play(r.events.filter(e => e.type !== 'turn'), s)
        if (r.done) break
        await sleep(150)
      }
      running.current = false
      if (!mounted.current) return
      setBusy(false)
      if (s.phase === 'crew') {
        flash('YOUR TURN', 900)
        const first = living(s, 'crew').find(u => u.ap > 0)
        if (first) setSel(first.id)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.phase === 'enemy'])

  // Battle over.
  useEffect(() => {
    if (b.phase !== 'won' && b.phase !== 'lost') return
    if (busy) return
    flash(b.phase === 'won' ? 'OP COMPLETE' : 'CREW DOWN', 1400)
    const t = setTimeout(() => onFinish(stateRef.current), 1500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.phase, busy])

  // ---------- taps ----------
  function tapTile(x, y) {
    if (!myTurn || !unit) return
    const k = `${x},${y}`
    if (!opts.near.has(k) && !opts.far.has(k)) { setPreview(null); return }
    if (preview && preview.x === x && preview.y === y) act(doMove(b, unit.id, x, y))
    else { setPreview({ x, y }); setTargetId(null) }
  }
  function tapUnit(u) {
    if (!myTurn) return
    if (u.side === 'crew') { setSel(u.id); setPreview(null); setTargetId(null); setMode('shoot'); return }
    if (!unit) return
    if (unit.ap <= 0) return say(`${unit.name} is out of actions`)
    if (mode === 'charge') {
      if (!targets.some(t => t.target.id === u.id)) return say('Too far to charge')
    } else {
      if (unit.ammo <= 0) return say('Out of ammo. Reload first.')
      if (!targets.some(t => t.target.id === u.id)) return say('No clear shot from here')
    }
    setTargetId(u.id); setPreview(null)
  }
  function shootBtn() {
    if (!unit) return
    if (unit.ammo <= 0) return say('Out of ammo. Reload first.')
    const list = mode === 'shoot' ? targets : targetsFor(b, unit)
    setMode('shoot')
    if (!list.length) return say('No clear shot. Move first.')
    const ids = [...list].sort((a, b) => b.info.hit - a.info.hit).map(t => t.target.id)
    const i = ids.indexOf(targetId)
    setTargetId(ids[(i + 1) % ids.length]); setPreview(null)
  }
  function skillBtn() {
    if (!unit) return
    if (!skillReady(unit)) return say(unit.skill === 'patch' ? 'No patches left' : `${unit.skillName} is ready in ${unit.cool} turn${unit.cool === 1 ? '' : 's'}`)
    if (unit.skill === 'charge') {
      const list = chargeTargets(b, unit)
      if (!list.length) return say('Nobody close enough to charge')
      setMode('charge'); setPreview(null)
      setTargetId([...list].sort((a, b) => a.target.hp - b.target.hp)[0].target.id)
      return
    }
    if (unit.skill === 'patch' && !patchTargets(b, unit).length) return say('Nobody next to you is hurt')
    act(doSkill(b, unit.id))
  }
  // ---------- drawing ----------
  const W = b.w * cell, H = b.h * cell
  const pos = u => anim[u.id] || u
  const previewPath = preview && unit ? pathTo(opts.near.has(`${preview.x},${preview.y}`) ? opts.near : opts.far, preview.x, preview.y) : null
  const previewCover = preview ? coverAround(b, preview.x, preview.y) : []
  const previewDash = preview && opts.far.has(`${preview.x},${preview.y}`)

  const objects = []
  b.map.forEach((row, y) => [...row].forEach((t, x) => { if (t !== '.') objects.push({ t, x, y }) }))

  return (
    <div className="battle">
      <header className="b-head">
        <div className="b-title">
          <div className="eyebrow">OP: {mission.name} · TURN {b.turn}</div>
          <div className="b-obj"><Icon name="target" /> Take them all out {enemiesTotal - enemiesLeft}/{enemiesTotal}</div>
        </div>
        <button className="icon-btn" id="battleMenuBtn" aria-label="Menu" onClick={() => setMenu(true)}><Icon name="menu" /></button>
      </header>

      <div className="b-map" ref={wrapRef} onClick={e => { if (e.target === e.currentTarget) { setPreview(null); setTargetId(null) } }}>
        <div className="board" style={{ width: W, height: H, '--c': `${cell}px` }}>
          {objects.map(o => (
            <div key={`${o.x},${o.y}`} className={`obj ${TILE_NAMES[o.t]}`} style={{ left: o.x * cell, top: o.y * cell }} />
          ))}
          {[...opts.near.values()].map(n => (
            <div key={`n${n.x},${n.y}`} className="tile near" data-pad-item style={{ left: n.x * cell, top: n.y * cell }} onClick={() => tapTile(n.x, n.y)} />
          ))}
          {[...opts.far.values()].map(n => (
            <div key={`f${n.x},${n.y}`} className="tile far" data-pad-item style={{ left: n.x * cell, top: n.y * cell }} onClick={() => tapTile(n.x, n.y)} />
          ))}
          {previewPath && (
            <svg className="path" width={W} height={H}>
              <polyline points={previewPath.map(p => `${(p.x + 0.5) * cell},${(p.y + 0.5) * cell}`).join(' ')} className={previewDash ? 'dash' : ''} />
            </svg>
          )}
          {preview && (
            <div className={`tile pick ${previewDash ? 'dash' : ''}`} data-pad-item data-pad-default style={{ left: preview.x * cell, top: preview.y * cell }} onClick={() => tapTile(preview.x, preview.y)}>
              {previewCover.map(c => <span key={c.side} className={`shield ${c.side} ${c.kind}`}><Icon name="shield" /></span>)}
              <span className="go">{previewDash ? 'DASH' : 'GO'}</span>
            </div>
          )}
          {target && unit && (
            <svg className="aim" width={W} height={H}>
              <line x1={(unit.x + 0.5) * cell} y1={(unit.y + 0.5) * cell} x2={(target.target.x + 0.5) * cell} y2={(target.target.y + 0.5) * cell} />
            </svg>
          )}
          {b.units.filter(u => u.alive).map(u => {
            const p = pos(u)
            const shot = u.side === 'enemy' && targets.find(t => t.target.id === u.id)
            return (
              <button key={u.id}
                className={`token ${u.side} ${u.id === sel ? 'sel' : ''} ${u.id === targetId ? 'targeted' : ''} ${u.boss ? 'boss' : ''} ${u.side === 'crew' && u.ap <= 0 && b.phase === 'crew' ? 'spent' : ''}`}
                style={{ left: p.x * cell, top: p.y * cell }}
                data-pad-default={u.id === sel && !preview ? '' : undefined}
                onClick={() => tapUnit(u)} aria-label={`${u.name}, ${u.hp} health`}>
                <img src={u.pic} alt="" draggable="false" />
                <Hp hp={u.hp} max={u.maxHp} />
                {u.hidden && <span className="hid"><Icon name="eyeoff" /></span>}
                {u.overwatch && <span className="hid watch"><Icon name="eye" /></span>}
                {u.steady && <span className="hid steady"><Icon name="target" /></span>}
                {shot && <span className={`chance ${shot.info.hit >= 65 ? 'good' : shot.info.hit >= 40 ? 'ok' : 'bad'}`}>{shot.info.hit}%</span>}
              </button>
            )
          })}
          {fx.map(f => f.kind === 'line' ? (
            <svg key={f.key} className={`shotline ${f.melee ? 'melee' : ''}`} width={W} height={H}>
              <line x1={(f.from.x + 0.5) * cell} y1={(f.from.y + 0.5) * cell} x2={(f.to.x + 0.5) * cell} y2={(f.to.y + 0.5) * cell} />
            </svg>
          ) : (
            <div key={f.key} className={`pop ${f.hit ? 'hit' : ''} ${f.crit ? 'crit' : ''} ${f.info ? 'info' : ''} ${f.heal ? 'heal' : ''}`} style={{ left: (f.at.x + 0.5) * cell, top: f.at.y * cell }}>
              {f.text}{f.killed && <small>DOWN</small>}
            </div>
          ))}
        </div>
        {banner && <div className="banner" key={banner}>{banner}</div>}
        {toast && <div className="toast">{toast}</div>}
      </div>

      <footer className="b-foot">
        {target ? (
          <div className="target-panel">
            <div className="big">{target.info.hit}%</div>
            <div className="t-info">
              <div className="t-name">{target.target.name}</div>
              <div className="t-sub">
                {Math.max(1, target.info.dmg[0] - target.info.armor)}–{Math.max(1, target.info.dmg[1] - target.info.armor)} dmg ·{' '}
                {mode === 'charge' ? <b className="flank">CHARGE, cover ignored</b>
                  : target.info.flanked ? <b className="flank">FLANKED</b> : <span>{target.info.cover === 'full' ? 'Full' : 'Half'} cover</span>}
                {target.target.hidden && ' · hiding'}{mode !== 'charge' && ` · crit ${target.info.crit}%`}
                {unit.steady && mode !== 'charge' && <b className="blue"> · AIMED</b>}
              </div>
            </div>
            <button className="fire" onClick={() => act(mode === 'charge' ? doSkill(b, unit.id, target.target.id) : doShoot(b, unit.id, target.target.id))}>{mode === 'charge' ? 'CHARGE' : 'FIRE'}</button>
          </div>
        ) : unit ? (
          <div className="unitbar">
            <img src={unit.pic} alt="" className="ub-pic" />
            <div className="ub-main">
              <div className="ub-name">{unit.name} <span>{RANKS[unit.rank || 0].name} · {unit.role}</span></div>
              <div className="ub-stats">
                <span className="pips">{Array.from({ length: unit.maxHp }, (_, i) => <i key={i} className={i < unit.hp ? 'on' : ''} />)}</span>
                <span className="ap" aria-label={`${unit.ap} actions left`}>{Array.from({ length: Math.max(2, unit.ap) }, (_, i) => <i key={i} className={i < unit.ap ? 'on' : ''} />)}</span>
                <span className="ammo" aria-label={`${unit.ammo} shots left`}>{Array.from({ length: unit.maxAmmo }, (_, i) => <i key={i} className={i < unit.ammo ? 'on' : ''} />)}</span>
              </div>
            </div>
            <div className="ub-others">
              {living(b, 'crew').filter(u => u.id !== unit.id).map(u => (
                <button key={u.id} className={`mini ${u.ap <= 0 ? 'spent' : ''}`} onClick={() => tapUnit(u)} aria-label={`Select ${u.name}`}>
                  <img src={u.pic} alt="" />
                </button>
              ))}
            </div>
          </div>
        ) : <div className="unitbar empty">Tap one of your crew</div>}
        <div className="actions">
          <button onClick={shootBtn} disabled={!myTurn || !unit || unit.ap <= 0}><Icon name="target" />Shoot</button>
          <button onClick={() => unit && act(doOverwatch(b, unit.id))} disabled={!myTurn || !unit || unit.ap <= 0 || unit.ammo <= 0}><Icon name="eye" />Watch</button>
          <button onClick={() => unit && act(doReload(b, unit.id))} disabled={!myTurn || !unit || unit.ap <= 0 || unit.ammo >= unit.maxAmmo}><Icon name="reload" />Reload</button>
          <button onClick={() => unit && act(doHide(b, unit.id))} disabled={!myTurn || !unit || unit.ap <= 0}><Icon name="shield" />Hide</button>
          <button className={`skill ${unit && skillReady(unit) ? 'ready' : ''}`} onClick={skillBtn} disabled={!myTurn || !unit || unit.ap <= 0}>
            <Icon name={unit ? { charge: 'charge', aim: 'aim', sprint: 'sprint', patch: 'patch' }[unit.skill] : 'aim'} />
            {unit?.skillName || 'Skill'}
            {unit && unit.skill === 'patch' && <small className="badge">{unit.uses}</small>}
            {unit && unit.skill !== 'patch' && unit.cool > 0 && <small className="badge">{unit.cool}</small>}
          </button>
          <button className="end" onClick={() => { setPreview(null); setTargetId(null); setMode('shoot'); onChange(endCrewTurn(b)) }} disabled={!myTurn}><Icon name="end" />End</button>
        </div>
      </footer>

      {menu && (
        <div className="overlay" onClick={() => setMenu(false)}>
          <div className="panel" onClick={e => e.stopPropagation()}>
            <h2>Paused</h2>
            <p className="muted">Your battle is saved after every move.</p>
            <button className="btn primary" data-pad-back onClick={() => setMenu(false)}>Back to the fight</button>
            <button className="btn" onClick={onHelp}>How to play</button>
            <button className="btn" disabled={busy || b.phase !== 'crew'} onClick={() => { setMenu(false); onFinish({ ...b, phase: 'fled' }) }}>Retreat (no pay, crew lives)</button>
            <button className="btn" onClick={onExit}>Save and quit</button>
          </div>
        </div>
      )}
    </div>
  )
}
