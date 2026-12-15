import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { feedbackLink } from '../utils/feedback.js'
import Icon, { ArtOrIcon } from './Icon.jsx'
import Card from './Card.jsx'
import { CHARACTERS, CHARACTER_ORDER } from '../data/characters.js'
import { GEAR } from '../data/gear.js'
import { HEAT_LEVELS } from '../data/heat.js'
import { deckCounts } from '../game/run.js'
import { makeCard } from '../data/cards.js'
import { BASE } from '../data/art.js'

const ACCENT = {
  crimson: 'border-blood text-blood shadow-blood/20',
  amber: 'border-gold text-gold shadow-gold/20',
  emerald: 'border-cash text-cash shadow-cash/20',
}

function saveSummary(run) {
  const ch = CHARACTERS[run.character]
  const act = run.act || 1
  const where = run.floor < 0 ? 'just starting' : `floor ${run.floor + 1} of ${run.map.floors.length}`
  return [`${ch.name} · Act ${act}, ${where}`, `${run.hp}/${run.maxHp} HP · $${run.cash} · Heat ${run.heat}`]
}

export function TitleScreen({ profile, savedRun, onContinue, onAbandon, onNew, onCodex, onStats }) {
  const hasSave = !!savedRun
  const [confirmAbandon, setConfirmAbandon] = useState(false)
  return (
    <section className="relative flex flex-1 flex-col items-center justify-center px-4 py-8 text-center short:py-4">
      <a href="/" className="absolute top-3 left-3 z-10 rounded-full px-2 py-1 text-sm text-smoke hover:text-gold focus-visible:text-gold">&lsaquo; All games</a>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mb-2 hidden text-xs font-bold tracking-[0.4em] text-smoke uppercase sm:block">
        A street-noir deckbuilder
      </motion.p>
      <motion.h1
        initial={{ opacity: 0, y: -20, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 120 }}
        className="font-display text-6xl leading-none tracking-wide text-gold uppercase neon-gold animate-flicker tiny:text-5xl sm:text-8xl"
      >
        Concrete
        <br />
        <span className="text-blood neon-blood">Kings</span>
      </motion.h1>
      <span className="mt-3 inline-block rounded-full border border-gold/70 px-2.5 py-1 text-[10px] font-bold tracking-[0.25em] text-gold uppercase">Prototype</span>
      <p className="mt-3 max-w-md text-sm text-smoke tiny:hidden sm:text-base">Run the block. Stack your deck. Take the city one corner at a time, then take down the Kingpin.</p>

      <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5 tiny:mt-4 tiny:gap-2">
        {hasSave && (
          <div className="flex flex-col gap-1">
            <button className="btn-primary font-display text-xl tracking-wider uppercase" onClick={onContinue} aria-describedby="save-summary">
              <Icon name="Play" /> Continue run
            </button>
            <p id="save-summary" className="text-xs text-smoke">
              {saveSummary(savedRun)[0]}
              <br />
              {saveSummary(savedRun)[1]}
            </p>
          </div>
        )}
        <button className={`${hasSave ? 'btn-ghost' : 'btn-primary'} font-display text-xl tracking-wider uppercase`} onClick={onNew}>
          <Icon name="Swords" /> New run
        </button>
        <button className="btn-ghost" onClick={onCodex}>
          <Icon name="BookOpen" /> Codex and how to play
        </button>
        <button className="btn-ghost" onClick={onStats}>
          <Icon name="Trophy" /> Stats and history
        </button>
        <a className="min-h-10 self-center text-sm text-smoke underline-offset-4 hover:text-chalk hover:underline flex items-center gap-1.5" href={feedbackLink('title')} target="_blank" rel="noopener noreferrer">
          <Icon name="MessageSquareWarning" className="size-4" /> Send feedback
        </a>
        {hasSave && (
          <button
            className={`min-h-10 text-sm underline-offset-4 hover:underline ${confirmAbandon ? 'font-bold text-blood' : 'text-smoke'}`}
            onClick={() => (confirmAbandon ? (onAbandon(), setConfirmAbandon(false)) : setConfirmAbandon(true))}
            onBlur={() => setConfirmAbandon(false)}
          >
            {confirmAbandon ? 'Tap again to throw this run away' : 'Abandon saved run'}
          </button>
        )}
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-6 text-center tiny:mt-3">
        <div>
          <dt className="text-xs tracking-widest text-smoke uppercase">Runs</dt>
          <dd className="font-display text-2xl sm:text-3xl">{profile.runs}</dd>
        </div>
        <div>
          <dt className="text-xs tracking-widest text-smoke uppercase">Wins</dt>
          <dd className="font-display text-2xl sm:text-3xl text-gold">{profile.wins}</dd>
        </div>
        <div>
          <dt className="text-xs tracking-widest text-smoke uppercase">Max Heat</dt>
          <dd className="font-display text-2xl sm:text-3xl text-blood">{profile.maxHeat}</dd>
        </div>
      </dl>
    </section>
  )
}

/**
 * Big hero art for character select. Drop public/art/characters/<id>_full.webp
 * (tall, about 1200x1600) and it fills the screen. Until then the round
 * portrait is shown large with a soft fade as a stand-in.
 */
function HeroFigure({ id }) {
  const [mode, setMode] = useState('full') // full -> portrait -> none
  const [prev, setPrev] = useState(id)
  if (prev !== id) {
    setPrev(id)
    setMode('full')
  }
  const ch = CHARACTERS[id]
  const full = `${BASE}art/characters/${id}_full.webp`
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <AnimatePresence mode="wait">
        {mode === 'full' && (
          <motion.img
            key={`full-${id}`}
            src={full}
            alt=""
            onError={() => setMode('portrait')}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="absolute inset-0 h-full w-full object-cover object-top opacity-35 md:right-0 md:left-auto md:w-[62%] md:opacity-100 md:[mask-image:linear-gradient(to_right,transparent,black_35%)]"
          />
        )}
        {mode === 'portrait' && ch.art && (
          <motion.img
            key={`portrait-${id}`}
            src={ch.art}
            alt=""
            onError={() => setMode('none')}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="absolute top-[8%] left-1/2 aspect-square w-[95%] max-w-[34rem] -translate-x-1/2 object-cover opacity-30 [mask-image:radial-gradient(circle,black_40%,transparent_70%)] md:top-1/2 md:right-[3vw] md:left-auto md:w-auto md:h-[78%] md:max-w-none md:translate-x-0 md:-translate-y-1/2 md:opacity-90"
          />
        )}
      </AnimatePresence>
      {/* Fade the art into the info side so text stays readable */}
      <div className="absolute inset-0 bg-gradient-to-b from-asphalt/30 via-asphalt/10 to-asphalt/90 md:bg-gradient-to-r md:from-asphalt md:via-asphalt/60 md:to-transparent" />
    </div>
  )
}

export function CharacterSelect({ profile, onStart, onBack }) {
  const [charId, setCharId] = useState('enforcer')
  const [heat, setHeat] = useState(Math.min(profile.maxHeat, profile.lastHeat ?? 0))
  const ch = CHARACTERS[charId]
  const gear = GEAR[ch.gear]
  const deck = deckCounts(ch.deck.map((id) => makeCard(id)))
  const deckSize = ch.deck.length

  const deckList = (
    <ul className="flex flex-wrap gap-2">
      {deck.map((c) => (
        <li key={c.id} className="relative">
          <Card inst={c} size="sm" tabIndex={-1} />
          <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full border-2 border-asphalt bg-chalk font-display text-asphalt">×{c.count}</span>
        </li>
      ))}
    </ul>
  )

  // Phones: everything fits one screen, with Back and Start pinned at the bottom in thumb reach.
  return (
    <section className="relative flex min-h-0 w-full flex-1 flex-col">
      <HeroFigure id={charId} />
      <div className="scrollbar-thin relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-12 pb-3 sm:px-4 sm:pt-6 md:w-[62%] md:pt-5 tiny:md:pt-3 lg:w-[min(42rem,50%)] md:pb-2 md:pl-[4vw]">
        <header className="mb-2 text-center sm:mb-6 md:mb-3 md:text-left">
          <p className="text-xs font-bold tracking-[0.3em] text-smoke uppercase">New run</p>
          <h1 className="font-display text-3xl tracking-wide text-gold uppercase neon-gold sm:text-5xl md:text-4xl tiny:md:text-3xl tall-sm:md:text-5xl">Choose your hustler</h1>
        </header>

        <div role="radiogroup" aria-label="Character" className="grid grid-cols-3 gap-2 sm:gap-3">
          {CHARACTER_ORDER.map((id) => {
            const c = CHARACTERS[id]
            const active = id === charId
            return (
              <button
                key={id}
                role="radio"
                aria-checked={active}
                onClick={() => setCharId(id)}
                className={`panel flex flex-col items-center gap-1.5 border-2 p-2 text-center transition-all sm:gap-3 sm:p-4 md:flex-row md:gap-2.5 md:p-2.5 md:text-left ${
                  active ? `${ACCENT[c.accent]} -translate-y-0.5 shadow-2xl sm:-translate-y-1` : 'border-curb/60 hover:border-smoke'
                }`}
              >
                <span className={`flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 bg-night sm:size-24 md:size-14 tiny:md:size-11 ${active ? ACCENT[c.accent] : 'border-curb text-smoke'}`}>
                  <ArtOrIcon art={c.art} icon={c.icon} className="size-7 sm:size-8" />
                </span>
                <span>
                  <span className="block font-display text-sm leading-tight tracking-wide text-chalk uppercase sm:text-2xl md:text-lg">{c.name}</span>
                  <span className="hidden text-xs font-bold tracking-widest text-smoke uppercase sm:block md:text-[10px] md:tracking-wider">{c.style}</span>
                </span>
              </button>
            )
          })}
        </div>

        <motion.div key={charId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="panel mt-2 grid gap-2 p-3 sm:mt-4 sm:gap-4 sm:p-4 md:mt-3 md:gap-2 md:p-3">
          <div>
            <p className="text-xs font-bold tracking-widest text-smoke uppercase sm:hidden">{ch.style}</p>
            <h2 className="hidden font-display text-4xl tiny:text-3xl leading-none tracking-wide text-chalk uppercase md:block">{ch.name}</h2>
            <p className="hidden text-chalk italic sm:block short:md:hidden">"{ch.tagline}"</p>
            <dl className="mt-1 flex gap-5 sm:mt-3 sm:gap-6">
              <div>
                <dt className="text-xs tracking-widest text-smoke uppercase">HP</dt>
                <dd className="flex items-center gap-1 font-display text-xl text-blood sm:text-2xl md:text-xl">
                  <Icon name="Heart" /> {ch.hp}
                </dd>
              </div>
              <div>
                <dt className="text-xs tracking-widest text-smoke uppercase">Cash</dt>
                <dd className="flex items-center gap-1 font-display text-xl text-cash sm:text-2xl md:text-xl">
                  <Icon name="DollarSign" /> {ch.cash}
                </dd>
              </div>
            </dl>
            <div className="mt-2 flex items-start gap-3 rounded-lg border border-gold/40 bg-gold/10 p-2 sm:mt-3 sm:p-3">
              <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-gold bg-night text-gold sm:size-11">
                <ArtOrIcon art={gear.art} icon={gear.icon} className="size-6" />
              </span>
              <p className="text-sm">
                <b className="text-gold">{gear.name}.</b> {gear.text}
              </p>
            </div>
          </div>
          <details className="group">
            <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-smoke">
              <Icon name="Layers" className="size-4" /> See the {deckSize}-card starting deck
              <Icon name="ChevronRight" className="size-4 transition-transform group-open:rotate-90" />
            </summary>
            <div className="pt-3">{deckList}</div>
          </details>
        </motion.div>

        <fieldset className="panel mt-2 p-3 sm:mt-4 sm:p-4 md:mt-3 md:p-3">
          <legend className="px-2 text-xs font-bold tracking-widest text-smoke uppercase">Heat level</legend>
          <div className="grid grid-cols-6 gap-1.5 sm:flex sm:flex-wrap sm:gap-2" role="radiogroup" aria-label="Heat level">
            {HEAT_LEVELS.map((h) => {
              const locked = h.level > profile.maxHeat
              return (
                <button
                  key={h.level}
                  role="radio"
                  aria-checked={heat === h.level}
                  disabled={locked}
                  onClick={() => setHeat(h.level)}
                  className={`flex min-h-10 items-center justify-center gap-1 rounded-lg border-2 px-1 font-display text-lg sm:min-h-11 sm:px-3 ${
                    heat === h.level ? 'border-blood bg-blood/20 text-blood' : 'border-curb text-smoke hover:border-smoke'
                  } disabled:opacity-40`}
                  aria-label={`Heat ${h.level}, ${h.name}${locked ? ', locked' : ''}`}
                >
                  {locked ? <Icon name="Lock" className="size-4" /> : <Icon name="Flame" className="size-4" />}
                  {h.level}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-smoke sm:text-sm">
            <b className="text-chalk">{HEAT_LEVELS[heat].name}:</b> {heat === 0 ? HEAT_LEVELS[0].text : HEAT_LEVELS.slice(1, heat + 1).map((h) => h.text).join(' ')}
            {profile.maxHeat < HEAT_LEVELS.length - 1 && <span className="block text-xs short:hidden">Beat the Kingpin to unlock the next Heat level.</span>}
          </p>
        </fieldset>
      </div>

      <div className="relative flex shrink-0 justify-between gap-3 border-t border-curb/60 bg-night/90 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:border-0 sm:bg-transparent sm:px-4 sm:pb-6 tiny:sm:pb-3">
        <button className="btn-ghost" onClick={onBack}>
          Back
        </button>
        <button className="btn-primary flex-1 font-display text-xl tracking-wider uppercase sm:max-w-72 sm:min-w-48 sm:flex-none" onClick={() => onStart(charId, heat)}>
          Hit the streets <Icon name="ChevronRight" />
        </button>
      </div>
    </section>
  )
}
