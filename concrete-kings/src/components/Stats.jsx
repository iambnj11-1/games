// Stats and run history: totals, win rate per character, and recent runs.

import { useState } from 'react'
import Icon, { ArtOrIcon } from './Icon.jsx'
import Card from './Card.jsx'
import { Cash, Modal, ScreenTitle } from './ui.jsx'
import { CHARACTERS, CHARACTER_ORDER } from '../data/characters.js'
import { GEAR } from '../data/gear.js'
import { deckCounts } from '../game/run.js'
import { loadHistory } from '../utils/storage.js'

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—')
const when = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

function Stat({ label, value, tone = '' }) {
  return (
    <div>
      <dt className="text-xs tracking-widest text-smoke uppercase">{label}</dt>
      <dd className={`font-display text-3xl ${tone}`}>{value}</dd>
    </div>
  )
}

export default function Stats({ profile, onBack }) {
  const [history] = useState(loadHistory)
  const [open, setOpen] = useState(null)
  const tracked = history.length
  const wins = history.filter((r) => r.won).length

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pt-14 pb-8 sm:py-8">
      <ScreenTitle kicker="Your record" title="Stats" />

      <dl className="panel grid grid-cols-2 gap-4 p-4 text-center sm:grid-cols-4">
        <Stat label="Runs" value={profile.runs} />
        <Stat label="Wins" value={profile.wins} tone="text-gold" />
        <Stat label="Win rate" value={pct(profile.wins, profile.runs)} />
        <Stat label="Best Heat cleared" value={profile.bestHeatCleared >= 0 ? profile.bestHeatCleared : '—'} tone="text-blood" />
      </dl>

      <h2 className="mt-6 mb-2 font-display text-xl tracking-wide text-smoke uppercase">By character</h2>
      <ul className="grid gap-2 sm:grid-cols-3">
        {CHARACTER_ORDER.map((id) => {
          const runs = history.filter((r) => r.character === id)
          const w = runs.filter((r) => r.won).length
          const best = runs.reduce((m, r) => Math.max(m, r.won ? 12 : r.floor), 0)
          return (
            <li key={id} className="panel flex items-center gap-3 p-3">
              <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-gold/60 bg-night text-gold">
                <ArtOrIcon art={CHARACTERS[id].art} icon={CHARACTERS[id].icon} className="size-7" />
              </span>
              <div className="text-sm">
                <p className="font-display text-lg tracking-wide uppercase">{CHARACTERS[id].name}</p>
                <p className="text-smoke">
                  {runs.length} {runs.length === 1 ? "run" : "runs"} · {w} {w === 1 ? "win" : "wins"} · <b className="text-chalk">{pct(w, runs.length)}</b>
                </p>
                <p className="text-smoke">Best: {best ? (best >= 12 && w ? 'beat the Kingpin' : `floor ${best}`) : '—'}</p>
              </div>
            </li>
          )
        })}
      </ul>

      <h2 className="mt-6 mb-2 font-display text-xl tracking-wide text-smoke uppercase">Recent runs</h2>
      {tracked === 0 ? (
        <p className="panel p-4 text-smoke">No finished runs saved yet. Finish a run and it shows up here.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {history.slice(0, 20).map((r, i) => (
            <li key={r.date + i}>
              <button className="panel flex w-full items-center gap-3 p-3 text-left hover:border-gold/60" onClick={() => setOpen(r)}>
                <span className={`relative flex size-10 shrink-0 items-center justify-center rounded-full border-2 bg-night ${r.won ? 'border-gold/70 text-gold' : 'border-blood/70 text-blood'}`}>
                  <span className="flex size-full items-center justify-center overflow-hidden rounded-full">
                    <ArtOrIcon art={CHARACTERS[r.character]?.art} icon={r.won ? 'Crown' : 'Skull'} className="size-6" />
                  </span>
                  <span className={`absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full bg-night ${r.won ? 'text-gold' : 'text-blood'}`}>
                    <Icon name={r.won ? 'Crown' : 'Skull'} className="size-3.5" />
                  </span>
                </span>
                <span className="flex-1 text-sm">
                  <b className="font-display text-base tracking-wide uppercase">{CHARACTERS[r.character]?.name}</b>{' '}
                  <span className="text-smoke">
                    · Heat {r.heat} · {r.act >= 2 ? (r.beatFinal ? (r.act === 3 ? 'Beat Councilman Crane' : 'Beat the Harbormaster') : `Beat the Kingpin, ${r.act === 3 ? 'Tower' : 'Docks'} floor ${r.floor}${r.killedBy ? `, taken out by ${r.killedBy}` : ''}`) : r.won ? 'Beat the Kingpin' : `Floor ${r.floor}${r.killedBy ? `, taken out by ${r.killedBy}` : ''}`}
                  </span>
                </span>
                <span className="text-xs text-smoke">{when(r.date)}</span>
                <Icon name="ChevronRight" className="size-4 text-smoke" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {tracked > 0 && <p className="mt-2 text-xs text-smoke">Win rate {pct(wins, tracked)} over your last {tracked} saved {tracked === 1 ? "run" : "runs"}. Tap a run to see its deck.</p>}

      <button className="btn-ghost mx-auto mt-6" onClick={onBack}>
        Back
      </button>

      <Modal open={!!open} onClose={() => setOpen(null)} wide title={open ? `${CHARACTERS[open.character]?.name}: ${open.won ? 'won' : `floor ${open.floor}`}` : ''}>
        {open && (
          <div className="text-sm">
            <p className="text-smoke">
              Heat {open.heat} · {open.fights} fights · {open.elites} elites · earned <Cash amount={open.cashEarned} />
              {open.killedBy && <> · taken out by <b className="text-blood">{open.killedBy}</b></>}
            </p>
            <h3 className="mt-3 mb-1 font-display text-lg tracking-wide text-gold uppercase">Gear</h3>
            <p>{open.gear.map((g) => GEAR[g]?.name || g).join(', ')}</p>
            <h3 className="mt-3 mb-2 font-display text-lg tracking-wide text-gold uppercase">Deck ({open.deck.length})</h3>
            <div className="flex flex-wrap justify-center gap-2">
              {deckCounts(open.deck.map((c, i) => ({ ...c, uid: `h${i}` }))).map((c) => (
                <div key={c.uid} className="relative">
                  <Card inst={c} size="sm" tabIndex={-1} />
                  {c.count > 1 && <span className="absolute -top-2 -right-2 rounded-full bg-gold px-2 font-bold text-asphalt">x{c.count}</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}
