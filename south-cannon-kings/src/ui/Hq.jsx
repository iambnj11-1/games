import { useState } from 'react'
import { CLASSES, MISSIONS, UPGRADES, HIRE_COST, MAX_CREW, SQUAD_SIZE, DAYS_PER_OP } from '../game/data.js'
import { squadFor, isReady, daysOut, rankName, aliveCrew } from '../game/campaign.js'
import { Icon, Risk } from './bits.jsx'

export default function Hq({ c, onLaunch, onBuy, onHire, onToggle, onLayLow, onMemorial, onHelp, onTitle }) {
  const m = MISSIONS[c.mission]
  const squad = squadFor(c).map(x => x.id)
  const [hiring, setHiring] = useState(false)
  const alive = aliveCrew(c)
  const fallen = c.crew.filter(x => !x.alive)
  const nobodyReady = !alive.some(x => isReady(c, x))
  return (
    <div className="page hq">
      <header className="hq-top">
        <button className="icon-btn" data-pad-back onClick={onTitle} aria-label="Back to title"><Icon name="back" /></button>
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

        <h2 className="sec">Pick your squad <small>{squad.length}/{SQUAD_SIZE} picked</small></h2>
        {alive.map(member => {
          const ready = isReady(c, member)
          const inSquad = squad.includes(member.id)
          const k = CLASSES[member.role]
          return (
            <button key={member.id} className={`crew-row ${inSquad ? 'picked' : ''} ${ready ? '' : 'hurt'}`}
              onClick={() => onToggle(member.id)} disabled={!ready || (!inSquad && squad.length >= SQUAD_SIZE)}
              aria-pressed={inSquad}>
              <img src={member.pic} alt="" />
              <div className="cr-main">
                <div className="eyebrow blue">{rankName(member)} · {member.role}</div>
                <div className="cr-name">{member.name}</div>
                <div className="muted small">{k.skillName}: {k.skillText}</div>
              </div>
              <div className="cr-side">
                {ready
                  ? <span className={`tag ${inSquad ? 'ok' : 'idle'}`}>{inSquad ? 'IN SQUAD' : 'READY'}</span>
                  : <span className="tag warn">HURT · {daysOut(c, member)}D</span>}
                <small className="muted">{member.kills} takedowns</small>
              </div>
            </button>
          )
        })}
        {nobodyReady && alive.length > 0 && (
          <div className="note">Everyone is hurt. Lay low to let them heal, or hire someone new.</div>
        )}
        <div className="row-btns">
          {alive.length < MAX_CREW && (
            <button className="btn" onClick={() => setHiring(h => !h)}><span><Icon name="plus" /> Hire a recruit · ${HIRE_COST}</span></button>
          )}
          <button className="btn" onClick={onLayLow}><span>Lay low {DAYS_PER_OP} days</span><small>hurt crew heal</small></button>
        </div>
        {hiring && (
          <div className="hire">
            <p className="muted small">Pick a class. {c.cash < HIRE_COST && <b className="red">Not enough cash.</b>}</p>
            {Object.entries(CLASSES).map(([role, k]) => (
              <button key={role} className="hire-opt" disabled={c.cash < HIRE_COST} onClick={() => { onHire(role); setHiring(false) }}>
                <b>{role}</b>
                <span>{k.hp} health · {k.aim}% aim · moves {k.mob}</span>
                <span className="blue">{k.skillName}: {k.skillText}</span>
              </button>
            ))}
          </div>
        )}
        {fallen.length > 0 && <p className="muted small fallen-line"><Icon name="flower" /> Fallen: {fallen.map(f => f.name).join(', ')}</p>}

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
        <button className="btn primary wide" onClick={onLaunch} disabled={!squad.length}>
          {squad.length ? `Launch op · ${m.name}` : 'Pick at least 1 crew member'}
        </button>
      </div>
    </div>
  )
}
