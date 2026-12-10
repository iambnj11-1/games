import { CREW, MISSIONS } from '../game/data.js'
import { Icon } from './bits.jsx'

export function Result({ r, c, onNext }) {
  const fled = !r.won && r.campaign.crew.some(x => x.alive)
  const title = r.won ? 'Op complete' : fled ? 'Pulled out' : 'Crew wiped'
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
        <button className="btn primary wide" onClick={onNext}>{c.over ? 'Continue' : 'Back to HQ'}</button>
      </div>
    </div>
  )
}

export function Over({ c, onMemorial, onNew }) {
  const won = c.over === 'won'
  const alive = c.crew.filter(x => x.alive).map(x => CREW.find(b => b.id === x.id).name)
  return (
    <div className="page center">
      <div className="panel">
        <div className="eyebrow">{won ? 'Chapter 1 done' : 'Game over'}</div>
        <h2>{won ? 'The Eastside is ours' : 'The crew is gone'}</h2>
        <p className="muted">
          {won
            ? `Big Wrench is done. ${alive.join(', ')} made it through all ${MISSIONS.length} ops in ${c.day} days. More chapters are coming.`
            : `Nobody made it back. They are on the Memorial wall.`}
        </p>
        <button className="btn primary wide" onClick={onNew}>New campaign</button>
        <button className="btn wide" onClick={onMemorial}>Memorial</button>
        <a className="btn ghost wide" href="/">All games</a>
      </div>
    </div>
  )
}
