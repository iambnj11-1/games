import { forwardRef, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import Icon from './Icon.jsx'
import { cardInfo } from '../data/cards.js'
import { GLOSSARY, KEYWORD_RE } from '../data/statuses.js'
import { openCardDetails } from './cardDetailsEvent.js'

const TYPE_STYLE = {
  attack: { label: 'Attack', icon: 'Swords', ring: 'border-blood/80', band: 'from-blood-deep to-blood/70', glow: 'shadow-blood/30', text: 'text-blood' },
  skill: { label: 'Skill', icon: 'Shield', ring: 'border-cover/80', band: 'from-cover-deep to-cover/60', glow: 'shadow-cover/30', text: 'text-cover' },
  junk: { label: 'Junk', icon: 'Skull', ring: 'border-smoke/70', band: 'from-curb to-slab', glow: 'shadow-black/40', text: 'text-smoke' },
  power: { label: 'Power', icon: 'Sparkles', ring: 'border-power/80', band: 'from-power-deep to-power/60', glow: 'shadow-power/30', text: 'text-power' },
}

const RARITY_DOT = { junk: 'bg-blood', starter: 'bg-smoke', common: 'bg-chalk', uncommon: 'bg-cover', rare: 'bg-gold' }

const SIZES = {
  sm: 'w-32 h-44 text-[11px]',
  md: 'w-32 h-44 text-[11px] tall-sm:w-40 tall-sm:h-56 tall-sm:text-[13px]',
  lg: 'w-44 h-60 text-[13px] sm:w-48 sm:h-64 sm:text-sm',
}

// Game words get bold in rules text so they're easy to scan. Hover shows what they mean.
function RulesText({ text }) {
  return text.split(KEYWORD_RE).map((part, i) =>
    i % 2 ? (
      <b key={i} className="cursor-help text-white underline decoration-white/30 decoration-dotted underline-offset-2" title={GLOSSARY[part]}>
        {part}
      </b>
    ) : (
      part
    ),
  )
}

/** Card art: uses `art` from the card data if set (an image in /public), otherwise the icon. */
function CardArt({ info, t }) {
  const [broken, setBroken] = useState(false)
  if (info.art && !broken) {
    return <img src={info.art} alt="" className="absolute inset-0 h-full w-full object-cover" onError={() => setBroken(true)} draggable={false} />
  }
  return (
    <>
      <span className={`absolute inset-0 bg-gradient-to-br opacity-25 ${t.band}`} />
      <span className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_8px,rgb(255_255_255/0.025)_8px_9px)]" />
      <Icon name={info.icon} className={`relative size-10 drop-shadow-[0_0_10px_currentColor] sm:size-12 ${t.text} transition-transform duration-200 group-hover:scale-110`} strokeWidth={1.6} />
    </>
  )
}

/**
 * A playing card. Renders as a real <button> so it works with keyboard
 * and screen readers. `values` lets combat pass live numbers (with Rep etc.).
 */
const Card = forwardRef(function Card(
  { inst, values, size = 'md', playable = true, selected = false, onClick, reason, hotkey, layoutId, className = '', children, details = true, ...rest },
  ref,
) {
  // Right-click, or press and hold on touch screens, opens the card details popup.
  const hold = useRef({ timer: null, fired: false })
  const showDetails = () => openCardDetails(inst, values)
  const detailProps = details
    ? {
        onContextMenu: (e) => {
          e.preventDefault()
          if (!hold.current.fired) showDetails()
        },
        onPointerDown: (e) => {
          hold.current.fired = false
          hold.current.x = e.clientX
          hold.current.y = e.clientY
          if (e.pointerType !== 'touch') return
          clearTimeout(hold.current.timer)
          // Moving the finger means a drag or scroll, not a long-press
          const onMove = (ev) => {
            if (Math.hypot(ev.clientX - hold.current.x, ev.clientY - hold.current.y) > 10) stop()
          }
          const stop = () => {
            clearTimeout(hold.current.timer)
            window.removeEventListener('pointermove', onMove)
          }
          window.addEventListener('pointermove', onMove)
          hold.current.timer = setTimeout(() => {
            stop()
            hold.current.fired = true
            showDetails()
          }, 450)
        },
        onPointerUp: () => clearTimeout(hold.current.timer),
        onPointerLeave: () => clearTimeout(hold.current.timer),
        onPointerCancel: () => clearTimeout(hold.current.timer),
      }
    : {}
  const handleClick = (e) => {
    // A long-press already opened details: don't also play/buy the card.
    if (hold.current.fired) {
      hold.current.fired = false
      return
    }
    onClick?.(e)
  }
  const info = cardInfo(inst)
  const t = TYPE_STYLE[info.type]
  const v = values || info.v
  const text = info.text(v, info.up)
  const changed = values && Object.keys(values).some((k) => values[k] !== info.v[k])
  const label = `${info.displayName}. ${t.label}, ${info.unplayable ? 'unplayable' : `costs ${info.cost} Hustle`}. ${text}${reason ? ` ${reason}.` : ''}`

  return (
    <motion.button
      ref={ref}
      layoutId={layoutId}
      type="button"
      onClick={handleClick}
      aria-label={label}
      aria-description={details ? 'Right-click or press and hold for details' : undefined}
      aria-disabled={!playable || undefined}
      aria-pressed={selected || undefined}
      className={`group relative flex shrink-0 flex-col overflow-hidden rounded-xl select-none border-2 bg-gradient-to-b from-slab to-night text-left shadow-lg ${t.ring} ${t.glow} ${
        SIZES[size]
      } ${playable ? '' : 'opacity-55 saturate-50'} ${selected ? 'ring-4 ring-gold ring-offset-2 ring-offset-asphalt' : 'focus-visible:ring-4 focus-visible:ring-chalk focus-visible:ring-offset-2 focus-visible:ring-offset-asphalt'} ${className}`}
      style={{ WebkitTouchCallout: 'none' }}
      {...detailProps}
      {...rest}
    >
      {/* Cost */}
      <span
        className={`absolute top-1 left-1 z-10 flex size-8 items-center justify-center rounded-full border-2 border-asphalt font-display text-lg shadow-md sm:size-9 sm:text-xl ${
          playable ? 'bg-gold text-asphalt' : 'bg-curb text-chalk'
        }`}
        aria-hidden
      >
        {info.unplayable ? '–' : info.cost}
      </span>
      {hotkey !== undefined && (
        <span className="absolute top-1.5 right-1.5 z-10 hidden rounded bg-black/70 px-1.5 text-[10px] font-bold text-chalk sm:block" aria-hidden>
          {hotkey}
        </span>
      )}

      {/* Name */}
      <span className={`flex min-h-[2.9em] items-center bg-gradient-to-r ${t.band} py-1 pr-6 pl-10 sm:pl-11`}>
        <span
          className={`line-clamp-2 font-display leading-[1.05] tracking-wide uppercase drop-shadow-[0_1px_1px_black] ${info.up ? 'text-gold' : 'text-white'}`}
          style={{ fontSize: '1.15em' }}
        >
          {info.displayName}
        </span>
      </span>

      {/* Art slot */}
      <span className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden" aria-hidden>
        <CardArt info={info} t={t} />
      </span>

      {/* Type line */}
      <span className="flex items-center justify-between border-y border-curb/70 bg-black/60 px-2 py-0.5 text-[0.82em] font-bold tracking-wider text-chalk/85 uppercase" aria-hidden>
        <span className={`flex items-center gap-1 ${t.text}`}>
          <Icon name={t.icon} className="size-3.5" /> {t.label}
        </span>
        <span className="flex items-center gap-1 text-[0.9em] text-smoke normal-case">
          {info.rarity}
          <span className={`size-2 rounded-full ${RARITY_DOT[info.rarity]}`} />
        </span>
      </span>

      {/* Rules text */}
      <span
        className={`flex min-h-[4.4em] items-center justify-center bg-night/80 px-2 py-1.5 text-center text-[1.02em] leading-snug font-medium ${changed ? 'text-gold' : 'text-chalk'}`}
        aria-hidden
      >
        <span>
          <RulesText text={text} />
        </span>
      </span>
      {children}
    </motion.button>
  )
})

export default Card
export { TYPE_STYLE }
