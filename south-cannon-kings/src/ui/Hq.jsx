import { CREW, MISSIONS, UPGRADES } from '../game/data.js'
import { Icon, Risk } from './bits.jsx'

export default function Hq({ c, onLaunch, onBuy, onMemorial, onHelp, onTitle }) {
  const m = MISSIONS[c.mission]
  const ready = c.crew.filter(x => x.alive)
  return (
    <div className="page hq">
      <header className="hq-top">
        <button className="icon-btn" onClick={onTitle} aria-label="Back to title"><Icon name="back" /></button>
        <div className="stat"><small>DAY</small>{c.day}</div>
        <div className="stat gold"><small>CASH</small>${c.cash.toLocaleString()}</div>
        <div className="stat"><small>OPS</small>{c.mission}/{MISSIONS.length}</div>
      </header>

      <div className="scroll">
        <div className="hq-hero" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}art/hq.webp)` }}>
          <span>South Cannon HQ</span>
        </div>

        <h2 className="sec">Next op</h2>
        <div className={`op-card ${m.boss ? 'boss' : ''}`} style={{ backgroundImage: `linear-gradient(90deg, rgba(11,12,16,.95) 35%, rgba(11,12,16,.35)), url(${m.pic})` }}>
          <div className="eyebrow">{m.boss ? 'BOSS OP' : `OP ${c.mission + 1} OF ${MISSIONS.length}`}</div>
          <div className="op-name">{m.name}</div>
          <div className="muted">{m.place}</div>
          <p>{m.brief}</p>
          <div className="op-meta">Risk <Risk n={m.risk} /> <span className="gold">${m.cash} pay</span></div>
        </div>

        <h2 className="sec">The crew <small>{ready.length} ready</small></h2>
        {c.crew.map(member => {
          const base = CREW.find(b => b.id === member.id)
          return (
            <div key={member.id} className={`crew-row ${member.alive ? '' : 'fallen'}`}>
              <img src={base.pic} alt="" />
              <div className="cr-main">
                <div className="eyebrow blue">{base.role}</div>
                <div className="cr-name">{base.name}</div>
                <div className="muted small">{member.alive ? base.blurb : 'Gone for good. See the Memorial.'}</div>
              </div>
              <div className="cr-side">
                <span className={`tag ${member.alive ? 'ok' : 'dead'}`}>{member.alive ? 'READY' : 'FALLEN'}</span>
                <small className="muted">{member.kills} takedowns</small>
              </div>
            </div>
          )
        })}

        <h2 className="sec">Armory <small>for the whole crew</small></h2>
        <div className="armory">
          {UPGRADES.map(u => {
            const owned = !!c.upgrades[u.id]
            return (
              <button key={u.id} className={`up ${owned ? 'owned' : ''}`} disabled={owned || c.cash < u.cost} onClick={() => onBuy(u.id)}>
                <b>{u.name}</b>
                <span>{u.text}</span>
                <em>{owned ? 'Owned' : `$${u.cost}`}</em>
              </button>
            )
          })}
        </div>

        <div className="hq-links">
          <button className="btn ghost" onClick={onMemorial}><Icon name="flower" /> Memorial</button>
          <button className="btn ghost" onClick={onHelp}>How to play</button>
        </div>
      </div>

      <div className="sticky">
        <button className="btn primary wide" onClick={onLaunch}>Launch op · {m.name}</button>
      </div>
    </div>
  )
}
