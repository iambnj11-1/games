import { useState } from 'react'
import Icon, { ArtOrIcon } from './Icon.jsx'
import { enterFullscreen, exitFullscreen, fullscreenSupported, useIsFullscreen } from '../utils/fullscreen.js'
import { Cash, Tip } from './ui.jsx'
import { CHARACTERS } from '../data/characters.js'
import { GEAR } from '../data/gear.js'
import { floorsFor } from '../game/map.js'

function FullscreenToggle({ phoneHidden = false }) {
  const on = useIsFullscreen()
  if (!fullscreenSupported()) return null
  return (
    <button
      className={`btn-icon ${phoneHidden ? 'max-sm:hidden' : ''}`}
      onClick={() => (on ? exitFullscreen() : enterFullscreen())}
      aria-pressed={on}
      aria-label={on ? 'Exit fullscreen' : 'Go fullscreen'}
      title={on ? 'Exit fullscreen' : 'Fullscreen'}
    >
      <Icon name={on ? 'Minimize' : 'Maximize'} className={on ? 'text-gold' : ''} />
    </button>
  )
}

export function SoundToggles({ profile, onToggleMute, inHud = false }) {
  return (
    <>
      {/* In a run on phones, fullscreen comes on by itself (Codex settings), so the button makes room for HP, cash and floor */}
      <FullscreenToggle phoneHidden={inHud} />
      <button className="btn-icon" onClick={onToggleMute} aria-pressed={!profile.muted} aria-label={profile.muted ? 'Turn sound on' : 'Turn sound off'} title={profile.muted ? 'Sound: off (volume in Codex, Settings)' : 'Sound: on (volume in Codex, Settings)'}>
        <Icon name={profile.muted ? 'VolumeX' : 'Volume2'} className={profile.muted ? 'text-smoke opacity-60' : 'text-gold'} />
      </button>
    </>
  )
}

/** On phones, gear collapses into one button that opens a list. */
function GearMenu({ gear }) {
  const [open, setOpen] = useState(false)
  if (!gear.length) return null
  return (
    <div className="relative sm:hidden [&_.btn-icon]:size-8">
      <button className="btn-icon relative" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`Your gear: ${gear.length} items`}>
        <span className="flex size-6 items-center justify-center overflow-hidden rounded-full border border-gold/60">
          <ArtOrIcon art={GEAR[gear[0]].art} icon={GEAR[gear[0]].icon} className="size-3.5" />
        </span>
        {gear.length > 1 && <span className="absolute -top-1 -right-1 rounded-full bg-gold px-1 text-[10px] font-bold text-asphalt">{gear.length}</span>}
      </button>
      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default" aria-label="Close gear list" onClick={() => setOpen(false)} />
          <ul className="absolute top-full left-0 z-50 mt-2 w-64 rounded-xl border border-gold/40 bg-night/95 p-2 shadow-2xl">
            {gear.map((id) => (
              <li key={id} className="flex items-start gap-2 p-1.5">
                <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gold/60 text-gold">
                  <ArtOrIcon art={GEAR[id].art} icon={GEAR[id].icon} className="size-4" />
                </span>
                <span className="text-sm">
                  <b className="text-gold">{GEAR[id].name}</b>
                  <br />
                  <span className="text-smoke">{GEAR[id].text}</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

export default function Hud({ run, hp, maxHp, cash, profile, onCodex, onToggleMute, onQuit }) {
  const ch = CHARACTERS[run.character]
  return (
    <header className="sticky top-0 z-30 border-b border-curb/60 bg-night/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-x-1.5 px-2 py-1.5 sm:gap-x-4 sm:px-3 sm:py-2">
        <div className="flex items-center gap-2">
          <span className="hidden size-9 items-center justify-center overflow-hidden rounded-full border-2 border-gold/70 bg-night text-gold sm:flex" aria-hidden>
            <ArtOrIcon art={ch.art} icon={ch.icon} className="size-5" />
          </span>
          <span className="hidden font-display text-lg tracking-wide text-gold uppercase sm:inline">{ch.name}</span>
        </div>
        <dl className="flex shrink-0 items-center gap-1.5 text-sm font-bold tabular-nums sm:gap-4">
          <div className="flex items-center gap-0.5 sm:gap-1 text-blood" aria-label={`HP ${hp} of ${maxHp}`}>
            <dt className="sr-only">HP</dt>
            <Icon name="Heart" className="size-4" />
            <dd>
              {hp}/{maxHp}
            </dd>
          </div>
          <div aria-label={`Cash ${cash}`}>
            <dt className="sr-only">Cash</dt>
            <dd>
              <Cash amount={cash} />
            </dd>
          </div>
          <div className="flex items-center gap-0.5 sm:gap-1 text-smoke" aria-label={`Floor ${Math.max(0, run.floor + 1)} of ${floorsFor(run.act || 1)}`}>
            <dt className="sr-only">Floor</dt>
            <Icon name="MapPin" className="size-4" />
            <dd>
              {(run.act || 1) > 1 ? `Act ${run.act} · ` : ''}{Math.max(0, run.floor + 1)}/{floorsFor(run.act || 1)}
            </dd>
          </div>
          {run.heat > 0 && (
            <div className="flex items-center gap-0.5 sm:gap-1 text-blood" aria-label={`Heat ${run.heat}`}>
              <dt className="sr-only">Heat</dt>
              <Icon name="Flame" className="size-4" />
              <dd>{run.heat}</dd>
            </div>
          )}
        </dl>

        <GearMenu gear={run.gear} />
        <ul className="hidden flex-1 flex-wrap items-center gap-1 sm:flex" aria-label="Your Gear">
          {run.gear.map((id) => (
            <li key={id}>
              <Tip
                side="bottom"
                content={
                  <>
                    <b className="text-gold">{GEAR[id].name}</b>
                    <br />
                    {GEAR[id].text}
                  </>
                }
              >
                <span className="flex size-7 items-center justify-center rounded-full border border-gold/60 bg-gold/10 text-gold sm:size-8 overflow-hidden" aria-label={`${GEAR[id].name}: ${GEAR[id].text}`}>
                  <ArtOrIcon art={GEAR[id].art} icon={GEAR[id].icon} className="size-4" />
                </span>
              </Tip>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-1 max-sm:[&_.btn-icon]:size-8">
          <button className="btn-ghost min-h-9 px-2 sm:min-h-11 sm:px-3" onClick={onCodex} aria-label={`Codex: deck of ${run.deck.length} cards, gear and rules`} aria-keyshortcuts="C">
            <Icon name="BookOpen" />
            <span className="hidden sm:inline">Codex</span>
            <span className="hidden rounded bg-black/40 px-1.5 text-xs sm:inline">{run.deck.length}</span>
          </button>
          <SoundToggles profile={profile} onToggleMute={onToggleMute} inHud />
          <button className="btn-icon" onClick={onQuit} aria-label="Save and quit to title" title="Save and quit">
            <Icon name="Archive" />
          </button>
        </div>
      </div>
    </header>
  )
}
