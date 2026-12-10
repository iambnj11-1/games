import { Icon } from './bits.jsx'

export default function Memorial({ list, onBack }) {
  return (
    <div className="page">
      <header className="plain-top">
        <button className="icon-btn" data-pad-back onClick={onBack} aria-label="Back"><Icon name="back" /></button>
        <h2>Memorial</h2>
      </header>
      <div className="scroll">
        <p className="muted pad">Crew who went down stay down. This wall remembers them, even after a new campaign.</p>
        {!list.length && <p className="empty-wall">Nobody on the wall yet. Keep it that way.</p>}
        {[...list].reverse().map((f, i) => (
          <div key={i} className="stone">
            <Icon name="flower" />
            <div>
              <b>{f.name}</b>
              <div className="muted small">{f.role} · fell on Day {f.day} during {f.op}</div>
              <div className="muted small">{f.ops} ops · {f.kills} takedowns</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
