// Small shared building blocks: modal dialog, tooltip, HP bar, status badges.
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Icon from './Icon.jsx'
import { STATUSES } from '../data/statuses.js'

/** Accessible modal: traps focus, closes on Escape, returns focus when closed. */
export function Modal({ open, onClose, title, children, wide = false, see = false }) {
  const ref = useRef(null)
  const titleId = useId()
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement
    const el = ref.current
    const focusables = () => el?.querySelectorAll('button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])') || []
    setTimeout(() => focusables()[0]?.focus(), 30)
    const onKey = (e) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation()
        onClose()
      }
      if (e.key === 'Tab') {
        const f = [...focusables()]
        if (!f.length) return
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      prev?.focus?.()
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={`fixed inset-0 z-50 flex items-end justify-center p-0 sm:p-6 ${see ? 'bg-black/30 sm:items-end' : 'bg-black/75 backdrop-blur-sm sm:items-center'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}
        >
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className={`panel flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-b-none sm:rounded-xl ${wide ? 'sm:max-w-5xl' : 'sm:max-w-lg'}`}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <div className="flex items-center justify-between gap-4 border-b border-curb/60 px-5 py-3">
              <h2 id={titleId} className="font-display text-2xl tracking-wide text-gold uppercase">
                {title}
              </h2>
              {onClose && (
                <button className="btn-icon" onClick={onClose} aria-label="Close">
                  <Icon name="X" />
                </button>
              )}
            </div>
            <div className="scrollbar-thin overflow-y-auto p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Tooltip that works on hover AND keyboard focus AND tap. */
export function Tip({ content, children, className = '', side = 'top' }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span tabIndex={0} aria-describedby={id} className="inline-flex rounded" onClick={() => setOpen((o) => !o)}>
        {children}
      </span>
      <span
        id={id}
        role="tooltip"
        className={`pointer-events-none absolute left-1/2 z-40 w-56 -translate-x-1/2 rounded-lg border border-curb bg-night px-3 py-2 text-left text-xs leading-snug text-chalk shadow-xl transition-opacity duration-150 ${
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
        } ${open ? 'opacity-100' : 'opacity-0'}`}
      >
        {content}
      </span>
    </span>
  )
}

export function HpBar({ hp, maxHp, cover = 0, size = 'md', label = 'HP' }) {
  const pct = Math.max(0, Math.min(100, (hp / maxHp) * 100))
  const h = size === 'lg' ? 'h-5' : 'h-4'
  return (
    <div className="relative w-full">
      {cover > 0 && (
        <span className="absolute top-1/2 -left-3 z-10 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border-2 border-cover bg-cover-deep font-display text-sm text-white shadow-[0_0_12px_rgb(56_189_248/0.6)]" aria-hidden>
          {cover}
        </span>
      )}
      <div
        className={`relative ${h} w-full overflow-hidden rounded-full border-2 bg-black/70 shadow-[inset_0_2px_4px_rgb(0_0_0/0.6)] ${cover > 0 ? 'border-cover shadow-[0_0_10px_rgb(56_189_248/0.45)]' : 'border-black/70'}`}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={maxHp}
        aria-valuenow={hp}
        aria-valuetext={`${hp} of ${maxHp} HP${cover ? `, ${cover} Cover` : ''}`}
      >
        <motion.div
          className="absolute inset-y-0 left-0 bg-blood-deep"
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, delay: 0.15 }}
        />
        <motion.div
          className="absolute inset-y-0 left-0 bg-gradient-to-b from-rose-400 via-blood to-blood-deep"
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.15 }}
        />
        <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/25 to-transparent" />
        <span className="absolute inset-0 flex items-center justify-center text-[11px] leading-none font-bold text-white tabular-nums [text-shadow:0_1px_2px_rgb(0_0_0),0_0_4px_rgb(0_0_0)]" aria-hidden>
          {hp}/{maxHp}
        </span>
      </div>
    </div>
  )
}

export function StatusBadges({ st = {}, side = 'top' }) {
  const entries = Object.entries(st).filter(([, n]) => n > 0)
  if (!entries.length) return <div className="h-7" aria-hidden />
  return (
    <ul className="flex min-h-7 flex-wrap justify-center gap-1" aria-label="Status effects">
      {entries.map(([key, n]) => {
        const def = STATUSES[key]
        if (!def) return null
        return (
          <li key={key}>
            <Tip
              side={side}
              content={
                <>
                  <b className={def.good ? 'text-cash' : 'text-blood'}>
                    {def.name} {n}
                  </b>
                  <br />
                  {def.text}
                </>
              }
            >
              <span
                className={`flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                  def.good ? 'border-cash/50 bg-cash/15 text-cash' : 'border-blood/50 bg-blood/15 text-rose-300'
                }`}
                aria-label={`${def.name} ${n}`}
              >
                <Icon name={def.icon} className="size-3.5" />
                {n}
              </span>
            </Tip>
          </li>
        )
      })}
    </ul>
  )
}

export function Cash({ amount, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 font-bold text-cash tabular-nums ${className}`}>
      <Icon name="DollarSign" className="size-4" />
      {amount}
    </span>
  )
}

export function ScreenTitle({ kicker, title, sub, tone = 'gold' }) {
  return (
    <header className="mb-6 text-center">
      {kicker && <p className="text-xs font-bold tracking-[0.3em] text-smoke uppercase">{kicker}</p>}
      <h1 className={`font-display text-4xl tracking-wide uppercase sm:text-5xl ${tone === 'blood' ? 'text-blood neon-blood' : 'text-gold neon-gold'}`}>{title}</h1>
      {sub && <p className="mx-auto mt-2 max-w-xl text-smoke">{sub}</p>}
    </header>
  )
}

/** Small number badge that shows the keyboard shortcut for an option (mouse/desktop only). */
export function KeyBadge({ n, className = '' }) {
  if (n == null || n > 10) return null
  return (
    <kbd
      className={`pointer-events-none absolute -top-2 -left-2 z-20 hidden size-6 items-center justify-center rounded-md border border-gold/70 bg-black/85 font-sans text-xs font-bold text-gold shadow pointer-fine:flex ${className}`}
      aria-hidden
    >
      {n === 10 ? 0 : n}
    </kbd>
  )
}

/** One-line keyboard legend, shown on desktop only. */
export function KeyHint({ skip = 'skip', cont = 'continue', className = '' }) {
  // Off unless "Show key hints" is on in Codex > Settings
  let on = false
  try {
    on = JSON.parse(localStorage.getItem('ck.profile.v1') || '{}').keyHints === true
  } catch {
    on = false
  }
  if (!on) return null
  return (
    <p className={`mt-3 hidden text-xs text-smoke pointer-fine:block ${className}`} aria-hidden>
      Keys: <b className="text-chalk">1-9</b> pick, <b className="text-chalk">arrows</b> move, <b className="text-chalk">Enter</b> {cont}
      {skip && (
        <>
          , <b className="text-chalk">S</b> or <b className="text-chalk">Esc</b> {skip}
        </>
      )}
    </p>
  )
}
