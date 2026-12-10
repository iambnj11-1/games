import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion'
import Card from './Card.jsx'
import Icon, { ArtOrIcon } from './Icon.jsx'
import { HpBar, Modal, StatusBadges, Tip } from './ui.jsx'
import { cardInfo } from '../data/cards.js'
import { STATUSES } from '../data/statuses.js'
import { CHARACTERS } from '../data/characters.js'
import { BASE, spriteFlip } from '../data/art.js'
import {
  canPlay, endTurn, enemiesEndTurn, enemiesStartTurn, enemyAct, intentPreview, liveCardValues, livingEnemies, playCard, startPlayerTurn,
} from '../game/combat.js'
import { sfx } from '../utils/sound.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------- piles + small helpers

/** True on screens 640px and wider (fanned hand there; phones scroll the hand instead). */
function useWide() {
  const q = '(min-width: 640px)'
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

/** Key hints on buttons only show when turned on in Codex settings. */
function keyHintsOn() {
  try {
    return JSON.parse(localStorage.getItem('ck.profile.v1') || '{}').keyHints === true
  } catch {
    return false
  }
}

const PILE_TONE = {
  gold: 'border-gold/60 from-amber-900/80 to-night text-gold',
  cover: 'border-cover/60 from-sky-900/80 to-night text-cover',
  smoke: 'border-curb from-slab to-night text-smoke',
}

/** Draw / discard pile shown as a little stack of card backs with a count badge. */
function PileButton({ icon, label, count, onClick, tone = 'gold' }) {
  return (
    <button onClick={onClick} aria-label={`${label}, ${count} cards`} title={label} className="group relative h-14 w-11 shrink-0 sm:h-16 sm:w-12">
      <span className={`absolute inset-0 translate-x-1 -translate-y-0.5 rotate-6 rounded-md border bg-gradient-to-b opacity-60 ${PILE_TONE[tone]}`} aria-hidden />
      <span className={`absolute inset-0 -rotate-3 rounded-md border bg-gradient-to-b opacity-80 ${PILE_TONE[tone]}`} aria-hidden />
      <span className={`absolute inset-0 flex items-center justify-center rounded-md border-2 bg-gradient-to-b shadow-lg transition-transform group-hover:-translate-y-1 ${PILE_TONE[tone]}`}>
        <Icon name={icon} className="size-5" />
      </span>
      <span className="absolute -right-2 -bottom-2 flex size-6 items-center justify-center rounded-full border-2 border-asphalt bg-chalk font-display text-sm text-asphalt tabular-nums" aria-hidden>
        {count}
      </span>
    </button>
  )
}

// ---------------------------------------------------------------- intents

const INTENT_STYLE = {
  attack: { icon: 'Swords', word: 'Attack', cls: 'text-white border-blood bg-blood-deep' },
  defend: { icon: 'Shield', word: 'Block', cls: 'text-white border-cover bg-cover-deep' },
  buff: { icon: 'ArrowBigUp', word: 'Buff', cls: 'text-asphalt border-gold bg-gold' },
  debuff: { icon: 'Skull', word: 'Debuff', cls: 'text-white border-power bg-power-deep' },
  drain: { icon: 'BatteryLow', word: 'Drain', cls: 'text-white border-power bg-power-deep' },
  summon: { icon: 'Users', word: 'Backup', cls: 'text-asphalt border-gold bg-gold' },
  steal: { icon: 'Wallet', word: 'Steal', cls: 'text-asphalt border-cash bg-cash' },
  heal: { icon: 'HeartPulse', word: 'Heal', cls: 'text-asphalt border-cash bg-cash' },
  junk: { icon: 'Weight', word: 'Junk', cls: 'text-white border-smoke bg-curb' },
}

export function describeIntent(p) {
  switch (p.kind) {
    case 'attack':
      return p.hits > 1 ? `Attack for ${p.value} damage, ${p.hits} times (${p.value * p.hits} total)` : `Attack for ${p.value} damage`
    case 'defend':
      return `Gain ${p.value} Cover`
    case 'buff':
      return `Gain ${p.value} ${STATUSES[p.status]?.name}`
    case 'debuff':
      return `Give you ${p.value} ${STATUSES[p.status]?.name}`
    case 'drain':
      return `You get ${p.value} less Hustle next turn`
    case 'summon':
      return `Call in a ${p.value}`
    case 'steal':
      return `Steal up to $${p.value}`
    case 'heal':
      return `Heal ${p.value} HP`
    case 'junk':
      return `Add ${p.value} ${p.name} to your discard pile for this fight`
    default:
      return ''
  }
}

function IntentBadge({ preview, moveName }) {
  const text = preview.map(describeIntent).join('. ')
  return (
    <Tip
      content={
        <>
          <b className="text-gold">Next: {moveName}</b>
          <br />
          {text}.
        </>
      }
    >
      <span className="flex flex-col items-center gap-1" aria-label={`Intent: ${moveName}. ${text}`}>
        <span className="text-[10px] font-bold tracking-widest text-smoke uppercase">Next: {moveName}</span>
        <span className="flex flex-wrap items-center justify-center gap-1">
          {preview.map((p, i) => {
            const st = INTENT_STYLE[p.kind]
            const num =
              p.kind === 'attack' ? (p.hits > 1 ? `${p.value}×${p.hits}` : p.value) : p.kind === 'summon' ? '' : p.kind === 'steal' ? `$${p.value}` : p.kind === 'buff' || p.kind === 'debuff' ? `${p.value} ${STATUSES[p.status]?.name || ''}` : p.value
            return (
              <motion.span
                key={i}
                className={`flex items-center gap-1 rounded-lg border-2 px-2 py-0.5 shadow-md ${st.cls}`}
                animate={p.kind === 'attack' && p.value * p.hits >= 15 ? { scale: [1, 1.08, 1] } : {}}
                transition={{ repeat: Infinity, duration: 1.4 }}
              >
                <Icon name={st.icon} className="size-5" />
                {num !== '' && <span className="font-display text-xl leading-none tabular-nums">{num}</span>}
                <span className="text-[10px] font-bold tracking-wider uppercase opacity-90">{st.word}</span>
              </motion.span>
            )
          })}
        </span>
      </span>
    </Tip>
  )
}

// ---------------------------------------------------------------- floating numbers

function fxToFloater(f) {
  switch (f.kind) {
    case 'dmg':
      if (f.amount > 0) return { text: `-${f.amount}`, cls: f.big ? 'text-4xl text-blood' : 'text-3xl text-blood' }
      if (f.blocked > 0) return { text: 'Blocked', cls: 'text-xl text-cover' }
      return null
    case 'bleed':
      return f.amount > 0 ? { text: `-${f.amount}`, cls: 'text-2xl text-rose-400', icon: 'Droplet' } : null
    case 'cover':
      return { text: `+${f.amount}`, cls: 'text-2xl text-cover', icon: 'Shield' }
    case 'heal':
      return f.amount > 0 ? { text: `+${f.amount}`, cls: 'text-2xl text-cash', icon: 'Heart' } : null
    case 'status':
      return { text: `${f.amount > 0 ? '+' : ''}${f.amount} ${STATUSES[f.status]?.name || ''}`, cls: `text-base ${STATUSES[f.status]?.good ? 'text-gold' : 'text-power'}` }
    case 'cash':
      return { text: `${f.amount > 0 ? '+' : '-'}$${Math.abs(f.amount)}`, cls: 'text-2xl text-cash' }
    case 'hustle':
      return { text: `+${f.amount} Hustle`, cls: 'text-lg text-gold' }
    case 'drainNext':
      return { text: `-${f.amount} Hustle next turn`, cls: 'text-base text-power' }
    case 'junk':
      return { text: `+${f.amount} ${f.name}`, cls: 'text-lg text-smoke', icon: 'Weight' }
    default:
      return null
  }
}

function Floaters({ items }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/3 z-30 flex justify-center" aria-hidden>
      <AnimatePresence>
        {items.map((f, i) => (
          <motion.div
            key={f.id}
            className={`absolute font-display whitespace-nowrap drop-shadow-[0_2px_2px_black] ${f.cls}`}
            initial={{ opacity: 0, y: 10, scale: 0.6, x: (i % 3) * 18 - 18 }}
            animate={{ opacity: 1, y: -50, scale: 1 }}
            exit={{ opacity: 0, y: -80 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <span className="flex items-center gap-1">
              {f.icon && <Icon name={f.icon} className="size-5" />}
              {f.text}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

// ---------------------------------------------------------------- units

// ---------------------------------------------------------------- sprites
// Drop-in standing figures: public/art/sprites/<id>.webp (transparent). Facing is set in SPRITE_FACING (art.js).
// Missing file -> the round portrait is used.
const spriteState = {}
function useSprite(id) {
  const src = id ? `${BASE}art/sprites/${id}.webp` : null
  const [ok, setOk] = useState(() => (src ? spriteState[src] : false))
  useEffect(() => {
    if (!src || spriteState[src] !== undefined) return
    const img = new Image()
    img.onload = () => { spriteState[src] = true; setOk(true) }
    img.onerror = () => { spriteState[src] = false; setOk(false) }
    img.src = src
  }, [src])
  return ok ? src : null
}

function SpriteFigure({ src, flip, cover, glow }) {
  return (
    <div className="relative mb-1 flex h-28 items-end justify-center tall-sm:h-48 short:h-24 tiny:h-20" aria-hidden>
      <span className="absolute bottom-0 left-1/2 h-3 w-24 -translate-x-1/2 rounded-[50%] bg-black/70 blur-[3px] tall-sm:h-4 tall-sm:w-32" />
      <img
        src={src}
        alt=""
        draggable={false}
        style={{ filter: `drop-shadow(0 0 1px rgb(255 255 255 / 0.55)) drop-shadow(0 0 2px rgb(186 230 253 / 0.35)) ${glow}` }}
        className={`relative h-full w-auto max-w-[9rem] object-contain object-bottom tall-sm:max-w-[13rem] ${flip ? '-scale-x-100' : ''}`}
      />
      {cover > 0 && (
        <span className="absolute right-0 bottom-0 flex items-center gap-0.5 rounded-full border-2 border-asphalt bg-cover px-2 py-0.5 text-sm font-black text-asphalt">
          <Icon name="Shield" className="size-3.5" />
          {cover}
        </span>
      )}
    </div>
  )
}

function EnemyUnit({ enemy, combat, targeting, aimed, number, onTarget, floaters, acting, hit, dropHint, dropOver }) {
  const preview = intentPreview(combat, enemy)
  const intentText = preview.map(describeIntent).join('. ')
  const reduce = useReducedMotion()
  const Wrapper = targeting ? 'button' : 'div'
  const sprite = useSprite(enemy.id)
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.8, y: -20 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0,
        x: acting && !reduce ? [0, -28, 0] : hit && !reduce ? [0, 8, -6, 4, 0] : 0,
      }}
      exit={{ opacity: 0, scale: 0.6, rotate: -8, filter: 'grayscale(1)' }}
      transition={{ duration: acting || hit ? 0.35 : 0.3 }}
      className="relative flex w-36 flex-col items-center sm:w-48"
      data-enemy-uid={enemy.hp > 0 ? enemy.uid : undefined}
    >
      <div className="mb-1 flex min-h-14 items-end">
        <IntentBadge preview={preview} moveName={enemy.intent.name} />
      </div>
      <Wrapper
        {...(targeting
          ? {
              type: 'button',
              onClick: () => onTarget(enemy.uid),
              'aria-label': `Target ${enemy.name}, ${enemy.hp} of ${enemy.maxHp} HP. Press ${number}.`,
            }
          : { 'aria-label': `${enemy.name}, ${enemy.hp} of ${enemy.maxHp} HP${enemy.cover ? `, ${enemy.cover} Cover` : ''}. ${intentText}.`, role: 'group' })}
        className={`relative flex w-full flex-col items-center rounded-2xl border-2 p-2 transition-all ${
          dropOver || aimed
            ? 'scale-105 border-blood bg-blood/20 shadow-[0_0_30px_rgb(244_63_94/0.5)]'
            : targeting || dropHint
              ? 'animate-pulse border-gold bg-gold/10 hover:bg-gold/20 focus-visible:animate-none'
              : 'border-transparent'
        }`}
      >
        {targeting && (
          <span className="absolute -top-2 -left-2 z-10 flex size-7 items-center justify-center rounded-full bg-gold font-display text-asphalt" aria-hidden>
            {number}
          </span>
        )}
        {sprite ? (
          <SpriteFigure
            src={sprite}
            flip={spriteFlip(enemy.id, true)}
            cover={enemy.cover}
            glow={enemy.boss ? 'drop-shadow(0 0 18px rgb(251 191 36 / 0.45))' : enemy.elite ? 'drop-shadow(0 0 14px rgb(244 63 94 / 0.4))' : 'drop-shadow(0 6px 8px rgb(0 0 0 / 0.6))'}
          />
        ) : (
        <div
          className={`relative mb-1 flex size-16 items-center justify-center rounded-full border-4 bg-gradient-to-b sm:mb-2 tall-sm:size-28 ${
            enemy.boss
              ? 'border-gold from-gold-deep/50 to-night shadow-[0_0_40px_rgb(251_191_36/0.35)]'
              : enemy.elite
                ? 'border-blood from-blood-deep/50 to-night shadow-[0_0_30px_rgb(244_63_94/0.3)]'
                : 'border-curb from-slab to-night'
          }`}
          aria-hidden
        >
          <ArtOrIcon
            art={enemy.art}
            icon={enemy.icon}
            imgClassName="rounded-full"
            className={`size-9 tall-sm:size-14 ${enemy.boss ? 'text-gold' : enemy.elite ? 'text-blood' : 'text-smoke'}`}
          />
          {enemy.cover > 0 && (
            <span className="absolute -right-1 -bottom-1 flex items-center gap-0.5 rounded-full border-2 border-asphalt bg-cover px-2 py-0.5 text-sm font-black text-asphalt">
              <Icon name="Shield" className="size-3.5" />
              {enemy.cover}
            </span>
          )}
        </div>
        )}
        <p className="mb-1 flex items-center gap-1 text-center font-display text-base tracking-wide uppercase">
          {enemy.elite && <span className="rounded bg-blood px-1 text-[10px] text-white">Elite</span>}
          {enemy.boss && <span className="rounded bg-gold px-1 text-[10px] text-asphalt">Boss</span>}
          {enemy.name}
        </p>
        <HpBar hp={enemy.hp} maxHp={enemy.maxHp} cover={enemy.cover} label={`${enemy.name} HP`} />
      </Wrapper>
      <div className="mt-1">
        <StatusBadges st={enemy.st} side="bottom" />
      </div>
      <Floaters items={floaters} />
    </motion.div>
  )
}

function PlayerUnit({ combat, run, floaters }) {
  const ch = CHARACTERS[run.character]
  const p = combat.player
  const sprite = useSprite(run.character)
  return (
    <div className="relative flex w-full max-w-xs flex-col items-center" role="group" aria-label={`You: ${p.hp} of ${p.maxHp} HP, ${p.cover} Cover`}>
      {sprite ? (
        <SpriteFigure src={sprite} flip={spriteFlip(run.character, false)} cover={p.cover} glow="drop-shadow(0 0 16px rgb(251 191 36 / 0.3))" />
      ) : (
      <div className="relative mb-1 flex size-16 items-center justify-center rounded-full border-4 border-gold/70 bg-gradient-to-b from-gold-deep/40 to-night shadow-[0_0_30px_rgb(251_191_36/0.25)] sm:mb-2 tall-sm:size-28" aria-hidden>
        <span className="flex size-full items-center justify-center overflow-hidden rounded-full">
          <ArtOrIcon art={ch.art} icon={ch.icon} className="size-9 text-gold sm:size-14" />
        </span>
        {p.cover > 0 && (
          <motion.span
            key={p.cover}
            initial={{ scale: 1.4 }}
            animate={{ scale: 1 }}
            className="absolute -right-1 -bottom-1 flex items-center gap-0.5 rounded-full border-2 border-asphalt bg-cover px-2 py-0.5 text-sm font-black text-asphalt"
          >
            <Icon name="Shield" className="size-3.5" />
            {p.cover}
          </motion.span>
        )}
      </div>
      )}
      <p className="mb-1 font-display text-base tracking-wide text-gold uppercase">{ch.name}</p>
      <div className="w-40 sm:w-48">
        <HpBar hp={p.hp} maxHp={p.maxHp} cover={p.cover} size="lg" label="Your HP" />
      </div>
      <div className="mt-1">
        <StatusBadges st={p.st} side="bottom" />
      </div>
      <Floaters items={floaters} />
    </div>
  )
}

// ---------------------------------------------------------------- battle

export default function Battle({ run, combat, setCombat, fast, onWin, onLose }) {
  const [selected, setSelected] = useState(null)
  const [aim, setAim] = useState(0) // which rival the keyboard is pointing at while targeting
  // Keyboard mode: once you use keys, mouse-hover pop-ups are switched off until the mouse moves,
  // so a card under a resting mouse never looks selected.
  const [kbMode, setKbMode] = useState(false)
  const lastPlayedIdx = useRef(0)
  useEffect(() => {
    const onKeyDown = () => setKbMode(true)
    const onMove = (e) => {
      if (e.movementX || e.movementY) setKbMode(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('pointermove', onMove)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])
  // Enter ends the turn, but asks twice if you still have Hustle and a card you can play
  const [confirmEnd, setConfirmEnd] = useState(false)
  useEffect(() => {
    if (!confirmEnd) return
    const t = setTimeout(() => setConfirmEnd(false), 3000)
    return () => clearTimeout(t)
  }, [confirmEnd])
  useEffect(() => setAim(0), [selected])
  const [busy, setBusy] = useState(false)
  const [floaters, setFloaters] = useState({})
  const [acting, setActing] = useState(null)
  const [hitUnits, setHitUnits] = useState({})
  const [pile, setPile] = useState(null)
  const [banner, setBanner] = useState(combat.kind === 'boss' ? combat.enemies.find((e) => e.boss)?.name || 'Boss' : combat.kind === 'elite' ? 'Elite Ambush' : 'Street Fight')
  const [announce, setAnnounce] = useState('')
  // Drag to play: { inst, x, y, over } while a card is being dragged
  const [drag, setDrag] = useState(null)
  const dragStart = useRef(null)
  const justDragged = useRef(0)
  const handRef = useRef(null)
  const shake = useAnimationControls()
  const reduce = useReducedMotion()
  const wide = useWide()
  const combatRef = useRef(combat)
  combatRef.current = combat
  const speed = fast ? 0.5 : 1

  // Intro banner
  useEffect(() => {
    if (combat.kind === 'boss') sfx.boss()
    const t = setTimeout(() => setBanner(null), 1300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Turn each new batch of effects into sounds, numbers and shakes
  useEffect(() => {
    const fx = combat.fx || []
    if (!fx.length) return
    const add = {}
    const hits = {}
    let bigHitOnPlayer = false
    for (const f of fx) {
      const fl = fxToFloater(f)
      if (fl) (add[f.who] ||= []).push({ ...fl, id: `${f.id}-${Math.random()}` })
      if (f.kind === 'dmg' && f.amount > 0) hits[f.who] = f.id
      if (f.kind === 'dmg' && f.who === 'player' && f.amount >= 10) bigHitOnPlayer = true
    }
    // Sound: pick the most important thing that happened
    const kinds = new Set(fx.map((f) => f.kind))
    if (kinds.has('death')) sfx.death()
    else if (fx.some((f) => f.kind === 'dmg' && (f.big || f.amount >= 12))) sfx.heavy()
    else if (fx.some((f) => f.kind === 'dmg' && f.amount > 0)) sfx.hit()
    else if (fx.some((f) => f.kind === 'dmg' && f.blocked > 0)) sfx.block()
    else if (kinds.has('bleed')) sfx.bleed()
    else if (kinds.has('cover')) sfx.cover()
    else if (kinds.has('heal')) sfx.heal()
    else if (kinds.has('status')) (fx.find((f) => f.kind === 'status')?.who === 'player' && STATUSES[fx.find((f) => f.kind === 'status').status]?.good ? sfx.buff : sfx.debuff)()
    if (kinds.has('cash')) sfx.cash()
    if (kinds.has('play') && !kinds.has('dmg')) sfx.card()

    if (bigHitOnPlayer && !reduce) shake.start({ x: [0, -12, 10, -8, 6, -3, 0], y: [0, 6, -4, 3, 0], transition: { duration: 0.4 } })
    if (Object.keys(add).length) {
      setFloaters((prev) => {
        const next = { ...prev }
        for (const k of Object.keys(add)) next[k] = [...(next[k] || []), ...add[k]].slice(-6)
        return next
      })
      const ids = Object.values(add).flat().map((a) => a.id)
      setTimeout(() => {
        setFloaters((prev) => {
          const next = {}
          for (const k of Object.keys(prev)) next[k] = prev[k].filter((a) => !ids.includes(a.id))
          return next
        })
      }, 900)
    }
    if (Object.keys(hits).length) {
      setHitUnits(hits)
      setTimeout(() => setHitUnits({}), 350)
    }
    // Screen reader summary of what just happened
    const dmgToPlayer = fx.filter((f) => f.who === 'player' && (f.kind === 'dmg' || f.kind === 'bleed')).reduce((t, f) => t + f.amount, 0)
    const dmgDealt = fx.filter((f) => f.who !== 'player' && (f.kind === 'dmg' || f.kind === 'bleed')).reduce((t, f) => t + f.amount, 0)
    const parts = []
    if (dmgDealt) parts.push(`You dealt ${dmgDealt} damage.`)
    if (dmgToPlayer) parts.push(`You took ${dmgToPlayer} damage.`)
    if (parts.length) setAnnounce(parts.join(' '))
  }, [combat.fx, reduce, shake])

  // Fight over
  useEffect(() => {
    if (combat.phase === 'won') {
      sfx.victory()
      const t = setTimeout(onWin, 900 * speed)
      return () => clearTimeout(t)
    }
    if (combat.phase === 'lost') {
      sfx.defeat()
      const t = setTimeout(onLose, 1300 * speed)
      return () => clearTimeout(t)
    }
  }, [combat.phase, onWin, onLose, speed])

  const living = livingEnemies(combat)
  const selectedInst = combat.hand.find((c) => c.uid === selected)
  const targeting = selectedInst && cardInfo(selectedInst).needsTarget && living.length > 1

  const tryPlay = useCallback(
    (inst, targetUid) => {
      const s = combatRef.current
      const check = canPlay(s, inst)
      if (!check.ok || busy) {
        sfx.error()
        setAnnounce(check.reason || 'Wait for your turn')
        return
      }
      const info = cardInfo(inst)
      if (info.needsTarget && livingEnemies(s).length > 1 && !targetUid) {
        setSelected(inst.uid)
        sfx.click()
        setAnnounce(`${info.displayName} selected. Choose a target.`)
        return
      }
      setSelected(null)
      // Nothing stays highlighted after a card is played; arrows pick up near where you were
      lastPlayedIdx.current = Math.max(0, s.hand.findIndex((c) => c.uid === inst.uid))
      if (handRef.current?.contains(document.activeElement)) document.activeElement.blur()
      setCombat(playCard(s, inst.uid, targetUid))
    },
    [busy, setCombat],
  )

  const onCardClick = (inst) => {
    if (Date.now() - justDragged.current < 300) return
    if (selected === inst.uid) {
      setSelected(null)
      return
    }
    tryPlay(inst)
  }

  const onTarget = (uid) => {
    if (selectedInst) tryPlay(selectedInst, uid)
  }

  // ---- Drag a card from the hand onto a rival (or anywhere above the hand) to play it.
  const dropInfo = (x, y, inst) => {
    const el = document.elementFromPoint(x, y)
    const enemyEl = el?.closest?.('[data-enemy-uid]')
    const handTop = handRef.current?.getBoundingClientRect().top ?? Infinity
    const info = cardInfo(inst)
    const liv = livingEnemies(combatRef.current)
    if (info.needsTarget) {
      if (enemyEl) return { ok: true, target: enemyEl.dataset.enemyUid }
      if (liv.length === 1 && y < handTop) return { ok: true, target: liv[0].uid }
      return { ok: false }
    }
    return { ok: y < handTop - 10 }
  }

  const onCardPointerDown = (e, inst) => {
    if (e.button !== 0 || busy) return
    dragStart.current = { inst, x: e.clientX, y: e.clientY, active: false }
  }

  useEffect(() => {
    const move = (e) => {
      const d = dragStart.current
      if (!d) return
      if (!d.active) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) return
        // Mostly sideways on a touch screen = scrolling the hand, not dragging
        if (e.pointerType === 'touch' && Math.abs(e.clientX - d.x) > 2 * Math.abs(e.clientY - d.y)) {
          dragStart.current = null
          return
        }
        d.active = true
        setSelected(null)
      }
      const info = dropInfo(e.clientX, e.clientY, d.inst)
      setDrag({ inst: d.inst, x: e.clientX, y: e.clientY, over: info.ok ? info.target || 'board' : null })
    }
    const up = (e) => {
      const d = dragStart.current
      dragStart.current = null
      if (!d?.active) return
      justDragged.current = Date.now()
      setDrag(null)
      const info = dropInfo(e.clientX, e.clientY, d.inst)
      if (info.ok) tryPlay(d.inst, info.target)
    }
    const cancel = () => {
      dragStart.current = null
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tryPlay])

  const dragInfo = drag ? cardInfo(drag.inst) : null

  const doEndTurn = useCallback(async () => {
    if (busy || combatRef.current.phase !== 'player') return
    setBusy(true)
    setSelected(null)
    setConfirmEnd(false)
    sfx.turn()
    let s = endTurn(combatRef.current)
    setCombat(s)
    setBanner('Their Move')
    await wait(500 * speed)
    setBanner(null)
    s = enemiesStartTurn(s)
    setCombat(s)
    if (s.fx.length) await wait(500 * speed)
    for (const uid of s.enemies.map((e) => e.uid)) {
      if (s.phase !== 'enemy') break
      if (!s.enemies.find((e) => e.uid === uid)) continue
      setActing(uid)
      s = enemyAct(s, uid)
      setCombat(s)
      await wait(650 * speed)
      setActing(null)
    }
    if (s.phase === 'enemy') {
      s = enemiesEndTurn(s)
      s = startPlayerTurn(s)
      setCombat(s)
      if (s.phase === 'player') {
        setBanner('Your Move')
        sfx.draw()
        setTimeout(() => setBanner(null), 650 * speed)
      }
    }
    setBusy(false)
  }, [busy, setCombat, speed])

  // Keyboard controls
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('[role="dialog"]') || pile) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const s = combatRef.current
      const liv = livingEnemies(s)
      const sel = s.hand.find((c) => c.uid === selected)
      const aiming = sel && cardInfo(sel).needsTarget && liv.length > 1
      const k = e.key
      // Step through the hand without playing anything
      const stepCard = (dir) => {
        if (!s.hand.length) return
        const i = s.hand.findIndex((c) => c.uid === selected)
        const next = s.hand[i < 0 ? (dir > 0 ? 0 : s.hand.length - 1) : (i + dir + s.hand.length) % s.hand.length]
        setSelected(next.uid)
        sfx.hover()
      }
      if (k === 'Escape') setSelected(null)
      else if (k.toLowerCase() === 'e') doEndTurn()
      else if (/^[0-9]$/.test(k)) {
        const n = k === '0' ? 10 : Number(k)
        if (aiming) {
          // While picking a target, numbers pick the rival with that badge
          if (liv[n - 1]) tryPlay(sel, liv[n - 1].uid)
          else sfx.error()
        } else if (s.hand[n - 1]) {
          tryPlay(s.hand[n - 1])
        }
      } else if (k === 'ArrowLeft' || k === 'ArrowRight' || ((k === 'ArrowUp' || k === 'ArrowDown') && !aiming)) {
        e.preventDefault()
        const dir = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1
        if (aiming && (k === 'ArrowLeft' || k === 'ArrowRight')) {
          setAim((a) => (a + dir + liv.length) % liv.length)
          sfx.hover()
        } else {
          // Move the highlight through your hand; Enter plays the highlighted card
          if (sel) setSelected(null)
          const cards = [...(handRef.current?.querySelectorAll('li > button') || [])]
          if (!cards.length) return
          const i = cards.indexOf(document.activeElement)
          const from = Math.min(lastPlayedIdx.current, cards.length - 1)
          const next = cards[i < 0 ? (dir > 0 ? from : Math.max(0, from - 1)) : (i + dir + cards.length) % cards.length]
          next.focus()
          next.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
        }
      } else if (k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault()
        stepCard(k === 'ArrowDown' ? 1 : -1)
      } else if (k === 'Enter' && sel) {
        e.preventDefault()
        if (aiming) tryPlay(sel, liv[Math.min(aim, liv.length - 1)].uid)
        else tryPlay(sel, liv.length === 1 ? liv[0].uid : undefined)
      } else if (k === 'Enter') {
        // A highlighted card or button gets the Enter itself
        const a = document.activeElement
        if (a && a !== document.body && a.matches('button, a, [role="button"]') && !a.hasAttribute('data-endturn')) return
        e.preventDefault()
        if (s.phase !== 'player') return
        const canStillPlay = s.player.hustle > 0 && s.hand.some((c) => canPlay(s, c).ok)
        if (canStillPlay && !confirmEnd) {
          setConfirmEnd(true)
          sfx.error()
          setAnnounce(`You still have ${s.player.hustle} Hustle. Press Enter again to end your turn.`)
          return
        }
        setConfirmEnd(false)
        doEndTurn()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doEndTurn, tryPlay, selected, pile, aim, confirmEnd])

  const p = combat.player
  const handCount = combat.hand.length
  // Phones: cards sit side by side in a scrollable row. Bigger screens: a light fan that only overlaps with big hands.
  const overlap = handCount > 8 ? 'ml-2 sm:-ml-12' : handCount > 5 ? 'ml-2 sm:-ml-8' : 'ml-2 sm:-ml-4'
  const sortedDraw = [...combat.draw].sort((a, b) => a.id.localeCompare(b.id))

  return (
    <motion.section animate={shake} className="relative flex min-h-0 flex-1 flex-col" aria-label="Battle">
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {/* Banner */}
      <AnimatePresence>
        {banner && (
          <motion.div
            className="pointer-events-none absolute inset-x-0 top-1/3 z-40 flex justify-center"
            initial={{ opacity: 0, scaleX: 0.4 }}
            animate={{ opacity: 1, scaleX: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            aria-hidden
          >
            <div className="w-full bg-gradient-to-r from-transparent via-black/90 to-transparent py-3 text-center">
              <span className={`font-display text-4xl tracking-widest uppercase sm:text-6xl ${banner === 'Their Move' ? 'text-blood neon-blood' : 'text-gold neon-gold'}`}>{banner}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Arena */}
      <div className="flex flex-1 flex-col-reverse items-center justify-around gap-2 px-2 py-2 short:flex-row short:items-center short:justify-center short:gap-3 md:flex-row md:items-center md:justify-center md:gap-16 lg:gap-32 md:px-10">
        <PlayerUnit combat={combat} run={run} floaters={floaters.player || []} />
        <div className="flex flex-wrap items-start justify-center gap-1 sm:gap-4">
          <AnimatePresence mode="popLayout">
            {combat.enemies.map((e, i) => (
              <EnemyUnit
                key={e.uid}
                enemy={e}
                combat={combat}
                targeting={!!targeting}
                dropHint={!!dragInfo?.needsTarget && e.hp > 0}
                dropOver={drag?.over === e.uid}
                number={i + 1}
                aimed={!!targeting && living[Math.min(aim, living.length - 1)]?.uid === e.uid}
                onTarget={onTarget}
                floaters={floaters[e.uid] || []}
                acting={acting === e.uid}
                hit={!!hitUnits[e.uid]}
              />
            ))}
          </AnimatePresence>
        </div>
      </div>

      {targeting && (
        <p className="sr-only" role="status">
          Pick a target for {cardInfo(selectedInst).displayName}. Press a rival's number, or use left and right arrows and Enter. Escape cancels.
        </p>
      )}

      {/* Controls + hand */}
      <div ref={handRef} className="relative bg-gradient-to-t from-black via-black/70 to-transparent px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" aria-hidden />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className={`relative flex size-16 items-center justify-center rounded-full border-[3px] font-display text-asphalt ring-4 sm:size-20 ${
                p.hustle > 0
                  ? 'border-amber-200 bg-[radial-gradient(circle_at_35%_30%,#fde68a,#f59e0b_45%,#92400e_100%)] shadow-[0_0_28px_rgb(251_191_36/0.6),inset_0_-6px_12px_rgb(0_0_0/0.35)] ring-gold/25'
                  : 'border-curb bg-[radial-gradient(circle_at_35%_30%,#4b5563,#1f2937_70%)] text-smoke ring-curb/30'
              }`}
              role="meter"
              aria-label="Hustle"
              aria-valuenow={p.hustle}
              aria-valuemin={0}
              aria-valuemax={p.maxHustle}
              aria-valuetext={`${p.hustle} of ${p.maxHustle} Hustle`}
            >
              <motion.span key={p.hustle} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="flex items-baseline text-3xl leading-none sm:text-4xl">
                {p.hustle}
                <span className="text-base opacity-70 sm:text-lg">/{p.maxHustle}</span>
              </motion.span>
              <span className="absolute -bottom-2.5 rounded-full border border-gold/50 bg-asphalt px-2 text-[10px] font-sans font-bold tracking-wider text-gold uppercase">Hustle</span>
            </div>
            <PileButton icon="Layers" label="Draw pile" count={combat.draw.length} onClick={() => setPile('draw')} tone="gold" />
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
          {combat.exhaust.length > 0 && (
            <span className="hidden sm:inline-flex">
              <PileButton icon="Flame" label="Burned cards" count={combat.exhaust.length} onClick={() => setPile('exhaust')} tone="smoke" />
            </span>
          )}
          <PileButton icon="RotateCcw" label="Discard pile" count={combat.discard.length} onClick={() => setPile('discard')} tone="cover" />
          <button
            className={`relative inline-flex min-h-12 min-w-32 items-center justify-center gap-2 rounded-xl border-2 border-rose-300/50 bg-gradient-to-b from-rose-500 via-blood to-blood-deep px-5 font-display text-xl tracking-wider text-white uppercase shadow-[0_6px_0_rgb(76_5_25),0_0_24px_rgb(244_63_94/0.45)] transition-[transform,box-shadow,filter] duration-150 select-none hover:brightness-110 active:translate-y-1 active:shadow-[0_2px_0_rgb(76_5_25),0_0_16px_rgb(244_63_94/0.4)] disabled:opacity-50 disabled:active:translate-y-0 sm:min-h-14 sm:min-w-44 sm:text-2xl ${(!busy && p.hustle === 0 && combat.phase === 'player') || confirmEnd ? 'animate-pulse' : ''} ${confirmEnd ? 'ring-4 ring-gold' : ''}`}
            onClick={doEndTurn}
            disabled={busy || combat.phase !== 'player'}
            aria-keyshortcuts="E Enter"
            data-endturn
          >
            {busy ? (
              <>
                <Icon name="Hourglass" className="size-5" /> Their turn
              </>
            ) : (
              <>
                End Turn {keyHintsOn() && <span className="hidden rounded bg-black/30 px-1.5 font-sans text-xs sm:inline">E / Enter</span>}
              </>
            )}
            {confirmEnd && !busy && (
              <span className="absolute right-0 bottom-full mb-2 rounded-lg border border-gold bg-night px-3 py-1.5 font-sans text-sm font-semibold tracking-normal whitespace-nowrap text-gold normal-case shadow-lg" role="status">
                {p.hustle} Hustle left. Press Enter again to end turn.
              </span>
            )}
          </button>
          </div>
        </div>

        <ul className="scrollbar-thin mx-auto flex max-w-full snap-x items-end overflow-x-auto overscroll-x-contain px-4 pt-10 pb-1 short:pt-6 sm:justify-center sm:overflow-visible" aria-label={`Your hand, ${handCount} cards`}>
          <AnimatePresence mode="popLayout">
            {combat.hand.map((inst, i) => {
              const info = cardInfo(inst)
              const check = canPlay(combat, inst)
              const target = living.length === 1 ? living[0] : null
              const center = (handCount - 1) / 2
              const rot = reduce ? 0 : (i - center) * (wide ? 3 : 1.5)
              const lift = reduce ? 0 : (wide ? (i - center) ** 2 * 1.5 : Math.abs(i - center) * 3)
              return (
                <motion.li
                  key={inst.uid}
                  layout
                  className={`${i === 0 ? '' : overlap} relative snap-center hover:z-30 focus-within:z-30 transition-[translate] duration-150 focus-within:-translate-y-5`}
                  style={{ touchAction: 'pan-x' }}
                  onPointerDown={(e) => onCardPointerDown(e, inst)}
                  initial={{ opacity: 0, y: 80, rotate: 0 }}
                  animate={{ opacity: 1, y: selected === inst.uid ? -28 : lift, rotate: selected === inst.uid ? 0 : rot }}
                  exit={{ opacity: 0, y: -120, scale: 0.7, transition: { duration: 0.25 } }}
                  whileHover={reduce || kbMode ? {} : { y: -36, rotate: 0, scale: 1.12, zIndex: 30, transition: { duration: 0.12 } }}
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                >
                  <Card
                    inst={inst}
                    values={liveCardValues(combat, info, target)}
                    playable={check.ok && !busy}
                    reason={!check.ok ? check.reason : undefined}
                    selected={selected === inst.uid}
                    hotkey={i < 10 && !targeting ? (i + 1) % 10 : undefined}
                    onClick={() => onCardClick(inst)}
                    className={drag?.inst.uid === inst.uid ? 'opacity-30' : ''}
                    onFocus={() => sfx.hover()}
                  />
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      </div>

      {drag && (
        <>
          {!dragInfo.needsTarget && (
            <p className={`pointer-events-none fixed inset-x-0 top-24 z-40 text-center font-display text-2xl tracking-wide uppercase ${drag.over ? 'text-gold neon-gold' : 'text-smoke'}`} aria-hidden>
              {drag.over ? 'Let go to play' : 'Drag up to play'}
            </p>
          )}
          <div
            className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-[85%] rotate-3 opacity-90 drop-shadow-[0_10px_25px_rgb(0_0_0/0.7)]"
            style={{ left: drag.x, top: drag.y }}
            aria-hidden
          >
            <Card inst={drag.inst} values={liveCardValues(combat, dragInfo, living.find((x) => x.uid === drag.over) || (living.length === 1 ? living[0] : null))} size="sm" details={false} tabIndex={-1} className={drag.over ? 'ring-4 ring-gold' : ''} />
          </div>
        </>
      )}

      <Modal
        open={!!pile}
        onClose={() => setPile(null)}
        wide
        title={pile === 'draw' ? `Draw pile (${combat.draw.length})` : pile === 'discard' ? `Discard pile (${combat.discard.length})` : `Burned (${combat.exhaust.length})`}
      >
        {pile === 'draw' && <p className="mb-3 text-sm text-smoke">Shown in alphabetical order. The real order is shuffled.</p>}
        <div className="flex flex-wrap justify-center gap-3">
          {(pile === 'draw' ? sortedDraw : pile === 'discard' ? combat.discard : combat.exhaust).map((c) => (
            <Card key={c.uid} inst={c} size="sm" tabIndex={-1} />
          ))}
          {pile && (pile === 'draw' ? combat.draw : pile === 'discard' ? combat.discard : combat.exhaust).length === 0 && <p className="text-smoke">Empty.</p>}
        </div>
      </Modal>
    </motion.section>
  )
}
