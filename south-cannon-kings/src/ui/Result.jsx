import { MISSIONS } from '../game/data.js'
import { Icon } from './bits.jsx'

export function Result({ r, c, onNext }) {
  const fled = r.fled
  const title = r.won ? 'Op complete' : fled ? 'Pulled out' : 'Squad wiped'
  return (
    <div className="page center">
      <div className="panel">
        <div className="eyebrow">{r.won ? 'Nice work' : 'Rough night'}</div>
        <h2>{title}</h2>
        {r.won && <p className="gold big-cash"><Icon name="cash" /> +${r.cash}</p>}
        {fled && <p className="muted">No pay. The op is still waiting for you.</p>}
        {r.fallen.length > 0 && (
          <div className="fallen-box">
            {r.fallen.map(f => (
              <div key={f.id}><Icon name="skull" /><span><b>{f.name}</b> went down. Gone for good.</span></div>
            ))}
          </div>
        )}
        {(r.promoted.length > 0 || r.hurt.length > 0) && (
          <div className="good-box">
            {r.promoted.map(p => <div key={p.name}><b className="gold">{p.name}</b> made <b>{p.rank}</b>. Better aim, more health.</div>)}
            {r.hurt.map(h => <div key={h.name}><b>{h.name}</b> is hurt and sits out {h.days} day{h.days === 1 ? '' : 's'}.</div>)}
          </div>
        )}
        <button className="btn primary wide" onClick={onNext}>{c.over ? 'Continue' : 'Back to HQ'}</button>
      </div>
    </div>
  )
}

export function Over({ c, onMemorial, onNew }) {
  const won = c.over === 'won'
  const alive = c.crew.filter(x => x.alive).map(x => x.name)
  return (
    <div className="page center">
      <div className="panel">
        <div className="eyebrow">{won ? 'Chapter 1 done' : 'Game over'}</div>
        <h2>{won ? 'The Eastside is ours' : 'The crew is gone'}</h2>
        <p className="muted">
          {won
            ? `Big Wrench is done. ${alive.join(', ')} made it through all ${MISSIONS.length} ops in ${c.day} days. More chapters are coming.`
            : `Nobody made it back, and there is no cash left to hire. They are on the Memorial wall.`}
        </p>
        <button className="btn primary wide" onClick={onNew}>New campaign</button>
        <button className="btn wide" onClick={onMemorial}>Memorial</button>
        <a className="btn ghost wide" href="/">All games</a>
      </div>
    </div>
  )
}
