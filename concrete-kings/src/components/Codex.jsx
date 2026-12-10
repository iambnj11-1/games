import { useState } from 'react'
import Card from './Card.jsx'
import Icon from './Icon.jsx'
import { Modal } from './ui.jsx'
import { GearTile } from './Stops.jsx'
import { CARDS } from '../data/cards.js'
import { GEAR } from '../data/gear.js'
import { HEAT_LEVELS } from '../data/heat.js'
import { KEYWORDS, STATUSES } from '../data/statuses.js'
import { CHARACTERS } from '../data/characters.js'

const TABS = [
  { id: 'deck', label: 'Deck', icon: 'Layers' },
  { id: 'gear', label: 'Gear', icon: 'Gem' },
  { id: 'heat', label: 'Heat', icon: 'Flame' },
  { id: 'rules', label: 'How to play', icon: 'Info' },
]

export default function Codex({ open, onClose, run, profile, settings }) {
  const [tab, setTab] = useState(run ? 'deck' : 'rules')
  const [showUp, setShowUp] = useState(false)
  const tabs = run ? TABS : TABS.filter((t) => t.id !== 'deck')
  const active = tabs.some((t) => t.id === tab) ? tab : tabs[0].id

  const deck = run ? [...run.deck].sort((a, b) => CARDS[a.id].type.localeCompare(CARDS[b.id].type) || a.id.localeCompare(b.id)) : []

  const onTabKey = (e, i) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const next = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    setTab(tabs[next].id)
    document.getElementById(`codex-tab-${tabs[next].id}`)?.focus()
  }

  return (
    <Modal open={open} onClose={onClose} wide title="Codex">
      <div role="tablist" aria-label="Codex sections" className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            id={`codex-tab-${t.id}`}
            role="tab"
            aria-selected={active === t.id}
            aria-controls={`codex-panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onKeyDown={(e) => onTabKey(e, i)}
            onClick={() => setTab(t.id)}
            className={`btn min-h-10 border ${active === t.id ? 'border-gold bg-gold/15 text-gold' : 'border-curb text-smoke hover:text-chalk'}`}
          >
            <Icon name={t.icon} className="size-4" /> {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`codex-panel-${active}`} aria-labelledby={`codex-tab-${active}`}>
        {active === 'deck' && run && (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-smoke">
                {run.deck.length} cards. {run.deck.filter((c) => c.up).length} upgraded (gold name and a +).
              </p>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" className="size-5 accent-amber-400" checked={showUp} onChange={(e) => setShowUp(e.target.checked)} />
                Preview upgrades
              </label>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              {deck.map((c) => (
                <Card key={c.uid} inst={showUp ? { ...c, up: true } : c} size="sm" />
              ))}
            </div>
          </>
        )}

        {active === 'gear' && (
          <>
            {run && (
              <>
                <h3 className="mb-2 font-display text-xl tracking-wide uppercase">Equipped</h3>
                <div className="mb-6 grid gap-3 sm:grid-cols-2">
                  {run.gear.map((id) => (
                    <GearTile key={id} id={id} />
                  ))}
                </div>
              </>
            )}
            <h3 className="mb-2 font-display text-xl tracking-wide uppercase">All Gear</h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {Object.entries(GEAR).map(([id, g]) => (
                <li key={id} className={`flex items-start gap-2 rounded-lg border border-curb/60 p-2 text-sm ${run?.gear.includes(id) ? 'bg-gold/10' : ''}`}>
                  <Icon name={g.icon} className="mt-0.5 size-5 shrink-0 text-gold" />
                  <span>
                    <b>{g.name}</b>
                    {g.signature && <span className="text-smoke"> (signature)</span>}. {g.text}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {active === 'heat' && (
          <>
            <p className="mb-3 text-sm text-smoke">Beat the Kingpin to unlock the next Heat level. Each level stacks with the ones below it.</p>
            <ol className="flex flex-col gap-2">
              {HEAT_LEVELS.map((h) => {
                const unlocked = h.level <= (profile?.maxHeat ?? 0)
                const current = run && run.heat === h.level
                return (
                  <li key={h.level} className={`flex items-center gap-3 rounded-lg border p-3 ${current ? 'border-blood bg-blood/10' : 'border-curb/60'} ${unlocked ? '' : 'opacity-50'}`}>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-blood font-display text-xl text-blood">{h.level}</span>
                    <span className="flex-1">
                      <b className="font-display text-lg tracking-wide uppercase">{h.name}</b>
                      {current && <span className="ml-2 rounded bg-blood px-1.5 text-xs text-white">This run</span>}
                      <span className="block text-sm text-smoke">{h.text}</span>
                    </span>
                    <Icon name={unlocked ? 'Check' : 'Lock'} className={unlocked ? 'text-cash' : 'text-smoke'} />
                  </li>
                )
              })}
            </ol>
            {profile && (
              <p className="mt-4 text-sm text-smoke">
                Record: {profile.wins} wins in {profile.runs} runs. ${profile.totalCash} earned all time.
              </p>
            )}
          </>
        )}

        {active === 'rules' && (
          <div className="space-y-5 text-sm leading-relaxed">
            <section>
              <h3 className="mb-1 font-display text-xl tracking-wide text-gold uppercase">The basics</h3>
              <ol className="list-decimal space-y-1 pl-5">
                <li>Each turn you draw 5 cards and get 3 Hustle.</li>
                <li>Play a card by dragging it onto a rival (attacks) or up onto the board (everything else). Clicking or tapping works too. Cards cost Hustle (the gold number in the corner).</li>
                <li>Not sure what a card does? Right-click it, or press and hold on a phone, to see it up close with every keyword explained.</li>
                <li>Watch the icon above each rival. It shows exactly what they will do next, with the real damage number.</li>
                <li>Gain Cover to block attacks, or hit first and hit hard. Then press End Turn.</li>
                <li>Win fights to earn cash and new cards. Climb the turf map and take down the Kingpin.</li>
              </ol>
            </section>
            <section>
              <h3 className="mb-1 font-display text-xl tracking-wide text-gold uppercase">Keywords</h3>
              <dl className="grid gap-2 sm:grid-cols-2">
                {KEYWORDS.map((k) => (
                  <div key={k.name} className="rounded-lg border border-curb/60 p-2">
                    <dt className="font-bold">{k.name}</dt>
                    <dd className="text-smoke">{k.text}</dd>
                  </div>
                ))}
                {Object.values(STATUSES).map((s) => (
                  <div key={s.name} className="rounded-lg border border-curb/60 p-2">
                    <dt className={`flex items-center gap-1 font-bold ${s.good ? 'text-cash' : 'text-rose-300'}`}>
                      <Icon name={s.icon} className="size-4" /> {s.name}
                    </dt>
                    <dd className="text-smoke">{s.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section>
              <h3 className="mb-1 font-display text-xl tracking-wide text-gold uppercase">Card colors</h3>
              <p>
                <b className="text-blood">Red: Attack.</b> <b className="text-cover">Blue: Skill.</b> <b className="text-power">Purple: Power</b> (stays active all fight). Every card also
                shows its type in words, so color is never the only clue.
              </p>
            </section>
            <section>
              <h3 className="mb-1 font-display text-xl tracking-wide text-gold uppercase">Keyboard</h3>
              <ul className="grid gap-1 sm:grid-cols-2">
                <li>
                  <kbd className="rounded bg-slab px-1.5">1</kbd> to <kbd className="rounded bg-slab px-1.5">0</kbd>: play a card from your hand
                </li>
                <li>
                  <kbd className="rounded bg-slab px-1.5">1</kbd> to <kbd className="rounded bg-slab px-1.5">4</kbd> while aiming: pick a target
                </li>
                <li>
                  <kbd className="rounded bg-slab px-1.5">E</kbd> or <kbd className="rounded bg-slab px-1.5">Enter</kbd>: end turn (Enter asks twice if you still have Hustle)
                </li>
                <li>
                  <kbd className="rounded bg-slab px-1.5">←</kbd> <kbd className="rounded bg-slab px-1.5">→</kbd>: move through your hand or between targets. <kbd className="rounded bg-slab px-1.5">Enter</kbd>: play or confirm
                </li>
                <li>
                  Menus: <kbd className="rounded bg-slab px-1.5">1</kbd>-<kbd className="rounded bg-slab px-1.5">9</kbd> pick, arrows move, <kbd className="rounded bg-slab px-1.5">Enter</kbd> continue, <kbd className="rounded bg-slab px-1.5">S</kbd> or <kbd className="rounded bg-slab px-1.5">Esc</kbd> skip or leave
                </li>
                <li>
                  <kbd className="rounded bg-slab px-1.5">C</kbd>: open the Codex. <kbd className="rounded bg-slab px-1.5">Esc</kbd>: cancel or close
                </li>
              </ul>
            </section>
            <section>
              <h3 className="mb-1 font-display text-xl tracking-wide text-gold uppercase">Crews</h3>
              <ul className="space-y-1">
                {Object.values(CHARACTERS).map((c) => (
                  <li key={c.id}>
                    <b>{c.name}</b> ({c.style}): {c.tagline}
                  </li>
                ))}
              </ul>
            </section>
            {settings}
          </div>
        )}
      </div>
    </Modal>
  )
}
