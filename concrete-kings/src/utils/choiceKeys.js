// Keyboard controls for every choice screen (rewards, events, shop, Safe House,
// map, act clear). Screens mark their options with data-choice="N" (1-based),
// the main "go on" button with data-continue and the skip/leave button with
// data-skip. Number keys pick option N (0 = 10), arrow keys move focus between
// options, Enter presses the focused option or the continue button, and S or
// Esc presses skip. Inside an open dialog the keys only see that dialog.
import { useEffect } from 'react'

const visible = (el) => el.isConnected && el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden'

export function useChoiceKeys(active) {
  useEffect(() => {
    if (!active) return
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (e.target.closest?.('input, textarea, select')) return
      const dialogs = document.querySelectorAll('[role="dialog"]')
      const inDialog = dialogs.length > 0
      const scope = inDialog ? dialogs[dialogs.length - 1] : document.querySelector('main') || document.body
      const choices = [...scope.querySelectorAll('[data-choice]')].filter(visible).sort((a, b) => a.dataset.choice - b.dataset.choice)
      const key = e.key

      if (/^[0-9]$/.test(key)) {
        const n = key === '0' ? 10 : Number(key)
        const el = choices.find((c) => Number(c.dataset.choice) === n)
        if (!el) return
        e.preventDefault()
        if (!el.disabled) el.focus({ preventScroll: false })
        el.click()
        return
      }
      if (key.startsWith('Arrow')) {
        const nav = choices.filter((c) => !c.disabled)
        if (!nav.length) return
        e.preventDefault()
        const i = nav.indexOf(document.activeElement)
        const back = key === 'ArrowLeft' || key === 'ArrowUp'
        const next = i < 0 ? (back ? nav.length - 1 : 0) : (i + (back ? -1 : 1) + nav.length) % nav.length
        nav[next].focus()
        nav[next].scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
        return
      }
      if (key === 'Enter') {
        const a = document.activeElement
        const usable = a && a !== document.body && scope.contains(a) && a.matches('button, a, [role="button"]') && !a.disabled
        if (usable) return // let the browser press the focused button
        const go = scope.querySelector('[data-continue]')
        if (go && visible(go) && !go.disabled) {
          e.preventDefault()
          go.click()
          return
        }
        // Only one thing to pick? Enter picks it.
        const open = choices.filter((c) => !c.disabled && c.getAttribute('aria-disabled') !== 'true')
        if (open.length === 1) {
          e.preventDefault()
          open[0].click()
        }
        return
      }
      if (key === 'Escape' || key.toLowerCase() === 's') {
        if (inDialog) return // the dialog handles its own Escape
        const skip = scope.querySelector('[data-skip]')
        if (skip && visible(skip) && !skip.disabled) {
          e.preventDefault()
          skip.click()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])
}
