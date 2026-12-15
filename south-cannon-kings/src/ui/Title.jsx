import { useState } from 'react'
import { MISSIONS } from '../game/data.js'

export default function Title({ hasSave, c, onContinue, onNew, onHelp, onMemorial }) {
  const [sure, setSure] = useState(false)
  const where = c && (c.over ? (c.over === 'won' ? 'Campaign won' : 'Crew lost') : c.battle ? `In a fight: ${MISSIONS[c.battle.missionIndex].name}` : `Day ${c.day} · next op: ${MISSIONS[c.mission].name}`)
  return (
    <div className="page title" style={{ backgroundImage: `linear-gradient(180deg, rgba(11,12,16,.55), rgba(11,12,16,.96) 70%), url(${import.meta.env.BASE_URL}art/hq.webp)` }}>
      <a className="back-link" href="/">‹ All games</a>
      <div className="title-box">
        <div className="eyebrow">Street crew tactics</div>
        <h1>South Cannon<br />Kings</h1>
        <div className="beta-tag">Prototype</div>
        <p className="muted">Take cover. Line up the shot. Hold the block. Whoever goes down stays down.</p>
        <div className="title-btns">
          {hasSave && <button className="btn primary" onClick={onContinue}>Continue<small>{where}</small></button>}
          {!sure
            ? <button className={`btn ${hasSave ? '' : 'primary'}`} onClick={() => (hasSave ? setSure(true) : onNew())}>New campaign</button>
            : <div className="confirm">
                <p>This wipes your current crew and cash. Start over?</p>
                <button className="btn danger" onClick={onNew}>Yes, start over</button>
                <button className="btn" onClick={() => setSure(false)}>Keep my crew</button>
              </div>}
          <button className="btn ghost" onClick={onHelp}>How to play</button>
          <button className="btn ghost" onClick={onMemorial}>Memorial</button>
        </div>
      </div>
    </div>
  )
}
