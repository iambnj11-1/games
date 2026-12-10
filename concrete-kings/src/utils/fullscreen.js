// Fullscreen helpers. Browsers only allow entering fullscreen from a click or
// tap, so call enterFullscreen() inside a click handler.
import { useEffect, useState } from 'react'

const doc = () => document
export const fullscreenSupported = () =>
  typeof document !== 'undefined' && !!(doc().documentElement.requestFullscreen || doc().documentElement.webkitRequestFullscreen)

const current = () => doc().fullscreenElement || doc().webkitFullscreenElement || null

export function enterFullscreen() {
  if (!fullscreenSupported() || current()) return
  const el = doc().documentElement
  try {
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen()
    p?.catch?.(() => {})
  } catch {
    // Not allowed right now (no click, or blocked by the browser). That's fine.
  }
}

export function exitFullscreen() {
  if (!current()) return
  const p = doc().exitFullscreen ? doc().exitFullscreen() : doc().webkitExitFullscreen?.()
  p?.catch?.(() => {})
}

/** True while the game is fullscreen. Updates when the player presses Esc too. */
export function useIsFullscreen() {
  const [on, setOn] = useState(() => typeof document !== 'undefined' && !!current())
  useEffect(() => {
    const update = () => setOn(!!current())
    document.addEventListener('fullscreenchange', update)
    document.addEventListener('webkitfullscreenchange', update)
    return () => {
      document.removeEventListener('fullscreenchange', update)
      document.removeEventListener('webkitfullscreenchange', update)
    }
  }, [])
  return on
}
