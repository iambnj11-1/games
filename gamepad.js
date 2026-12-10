// Shared game controller (gamepad) helper for every game on the site.
//
// Add to a game page:   <script src="/gamepad.js" defer></script>
// Options go on that script tag as data- attributes:
//   data-ui="always"    controller moves a gold focus ring around buttons and links (default)
//   data-ui="overlay"   only while an overlay or dialog is showing (menus, pause, game over);
//                       during play the game reads the pad itself (window.Pad.read())
//   data-ui="off"       never move the focus ring
//   data-keys="up:ArrowUp,down:ArrowDown,left:ArrowLeft,right:ArrowRight,a:Space,b:Escape,start:KeyP"
//                       while the focus ring is not in use, controller presses are sent to the
//                       game as these keyboard keys, so games with keyboard controls work as is
//                       d-pad/stick keys repeat while held, like a held keyboard key
//                       (data-repeat-ms="110" sets the speed, data-repeat-ms="0" turns it off)
//   data-start="#pauseBtn"  Start button clicks the first visible match
//   data-board="#board"     outside menus the ring starts in the middle of this element, stays at the
//                           same spot when the board redraws, and hides while nothing can be pressed
// Mark buttons in the page with:
//   data-pad-back       B button clicks it (for example Resume or Back in a menu)
//   data-pad-default    where the focus ring starts in that screen (else .primary, else the first .btn)
//   data-pad-item       makes a non-button (a div with a click handler) reachable by the ring
//   data-pad-key="Enter"  A sends that key to the element instead of a click
// In menus/boards X sends a right-click (contextmenu) to the ringed element, e.g. to flag a mine.
//
// Buttons (standard layout, Xbox names): A = confirm, B = back, Start = pause,
// d-pad or left stick = move. All connected controllers are read, not only the first.
;(() => {
  if (window.Pad) return
  const me = document.currentScript
  const opt = k => me?.dataset[k]
  const uiMode = opt('ui') || 'always'
  const keyMap = {}
  for (const part of (opt('keys') || '').split(',')) {
    const [btn, code] = part.split(':').map(s => s && s.trim())
    if (btn && code) keyMap[btn] = code
  }
  const BTN = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 }
  const DEAD = 0.5

  const style = document.createElement('style')
  style.textContent = '.pad-focus{outline:3px solid #f2c14e!important;outline-offset:3px!important;box-shadow:0 0 0 6px rgba(242,193,78,.25)!important}' +
    '.pad-focus.pad-inset{outline-offset:-3px!important;box-shadow:inset 0 0 0 6px rgba(242,193,78,.3)!important}' +
    '.pad-badge{position:fixed;left:8px;bottom:8px;z-index:99998;background:rgba(23,19,10,.85);color:#f2c14e;border:1px solid rgba(242,193,78,.5);border-radius:999px;padding:4px 9px;font:600 .72rem/1 system-ui,sans-serif;pointer-events:none}' +
    '.pad-toast{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;background:#17130a;color:#f2c14e;border:1px solid #f2c14e;border-radius:999px;padding:8px 14px;font:600 .85rem/1 system-ui,sans-serif;pointer-events:none;transition:opacity .3s}'
  document.head.appendChild(style)

  // ---------- reading the controllers ----------
  const pads = () => [...(navigator.getGamepads?.() || [])].filter(p => p && p.connected)
  // All connected controllers merged into one: a button is down if it is down on any pad,
  // each stick axis takes the strongest value.
  // Non-"standard" pads (DirectInput/generic USB pads on Windows, some Bluetooth pads) report the
  // d-pad as one "hat" axis instead of buttons 12-15. Find that axis (it rests above 1, e.g. 1.28 or
  // 3.28) and turn it back into d-pad buttons so every game sees the same layout.
  const hatAxis = {}
  function hatDirs(v) {
    if (v > 1.05 || v < -1.05) return null
    const step = Math.round((v + 1) / (2 / 7)) // 0 up, 1 up-right, 2 right, 3 down-right, 4 down, 5 down-left, 6 left, 7 up-left
    return { up: step === 0 || step === 1 || step === 7, right: step >= 1 && step <= 3, down: step >= 3 && step <= 5, left: step >= 5 && step <= 7 }
  }
  function normalize(p) {
    const buttons = p.buttons.map(b => ({ pressed: b.pressed, value: b.value || (b.pressed ? 1 : 0) }))
    while (buttons.length < 17) buttons.push({ pressed: false, value: 0 })
    if (p.mapping !== 'standard') {
      for (let i = 4; i < p.axes.length; i++) if (Math.abs(p.axes[i]) > 1.05) hatAxis[p.index] = i
      if (hatAxis[p.index] == null && p.axes.length >= 10) hatAxis[p.index] = 9 // Chrome on Windows puts the hat on axis 9
      const h = hatAxis[p.index] != null && hatDirs(p.axes[hatAxis[p.index]])
      if (h) [['up', 12], ['down', 13], ['left', 14], ['right', 15]].forEach(([k, i]) => { if (h[k]) buttons[i] = { pressed: true, value: 1 } })
    }
    return { buttons, axes: p.axes.slice(0, 4) }
  }
  // All connected controllers merged into one: a button is down if it is down on any pad,
  // each stick axis takes the strongest value.
  function read() {
    const list = pads()
    if (!list.length) return null
    const buttons = [], axes = []
    for (const raw of list) {
      const p = normalize(raw)
      p.buttons.forEach((b, i) => {
        const cur = buttons[i] || (buttons[i] = { pressed: false, value: 0 })
        cur.pressed = cur.pressed || b.pressed
        cur.value = Math.max(cur.value, b.value)
      })
      p.axes.forEach((v, i) => { if (Math.abs(v) > Math.abs(axes[i] || 0)) axes[i] = v })
    }
    return { buttons, axes, count: list.length, ids: list.map(p => `${p.id} (${p.mapping || 'no mapping'})`) }
  }
  // the 8 named directions/buttons the helper cares about, as booleans
  function named(s) {
    if (!s) return {}
    const b = i => !!s.buttons[i]?.pressed
    const x = s.axes[0] || 0, y = s.axes[1] || 0
    return {
      up: b(BTN.up) || y < -DEAD, down: b(BTN.down) || y > DEAD,
      left: b(BTN.left) || x < -DEAD, right: b(BTN.right) || x > DEAD,
      a: b(BTN.a), b: b(BTN.b), x: b(BTN.x), y: b(BTN.y),
      lb: b(BTN.lb), rb: b(BTN.rb), start: b(BTN.start), back: b(BTN.back),
    }
  }

  // ---------- focus ring navigation ----------
  const visible = el => {
    if (!el.isConnected || el.disabled || el.closest('.hidden,[hidden],[aria-hidden="true"],[inert]')) return false
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return false
    const cs = getComputedStyle(el)
    return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0
  }
  const FOCUSABLE = 'button,a[href],summary,select,input:not([type=hidden]),textarea,[tabindex]:not([tabindex="-1"]),[data-pad-item]'
  // text boxes can be reached (A puts the cursor there, type with a keyboard) but never get the ring by default
  const TYPING = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=password],input[type=number],input[type=tel],input[type=url]'
  // the screen on top: the last visible overlay/dialog, else the whole page
  function scope() {
    const layers = [...document.querySelectorAll('.overlay,[role=dialog],dialog[open],[data-pad-scope]')].filter(el => {
      if (el.closest('.hidden,[hidden]')) return false
      const cs = getComputedStyle(el)
      return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().width > 0
    })
    return layers.length ? layers[layers.length - 1] : null
  }
  function uiActive() {
    if (uiMode === 'off') return false
    if (typeof Pad.uiWhen === 'function') return !!Pad.uiWhen()
    if (uiMode === 'overlay') return !!scope()
    return true
  }
  function items() {
    const root = scope()
    const list = [...(root || document).querySelectorAll(FOCUSABLE)]
    // keep the page's own back link reachable from a menu overlay
    if (root) for (const el of document.querySelectorAll('a.back,[data-pad-always]')) if (!list.includes(el)) list.push(el)
    return list.filter(visible)
  }
  let current = null
  function setFocus(el) {
    if (current && current !== el) current.classList.remove('pad-focus', 'pad-inset')
    current = el
    if (!el) return
    el.classList.add('pad-focus')
    const board = opt('board') && document.querySelector(opt('board'))
    if (board && board.contains(el)) el.classList.add('pad-inset') // boards often clip anything drawn outside a square
    lastPos = center(el.getBoundingClientRect()); lastScope = scope()
    try { el.focus({ preventScroll: true }) } catch {}
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }
  // Where the ring starts: a marked button, else the main (.primary / gold) button, else the first
  // thing on the board. Header buttons (New game, Undo, Back) are never the start, so one stray
  // A press can't wipe a game.
  function pickDefault(list) {
    const body = list.filter(el => !el.matches('a.back,.fb-link') && !el.matches(TYPING) && !el.closest('header,nav'))
    return list.find(el => el.matches('[data-pad-default]')) || list.find(el => el.matches('[autofocus]')) ||
      (!scope() && boardMiddle(list)) ||
      body.find(el => el.matches('.btn.primary,.btn-primary,.primary')) || body.find(el => el.matches('.btn:not(.ghost)')) ||
      body[0] || list.find(el => !el.matches('a.back')) || list[0]
  }
  // data-board="#board" on the script tag: outside menus, start in the middle of the game board
  function boardMiddle(list) {
    const board = opt('board') && document.querySelector(opt('board'))
    if (!board) return null
    const inBoard = list.filter(el => board.contains(el))
    if (!inBoard.length) return null
    const m = center(board.getBoundingClientRect())
    let pick = null, bd = Infinity
    for (const el of inBoard) { const c = center(el.getBoundingClientRect()), d = Math.hypot(c.x - m.x, c.y - m.y); if (d < bd) { bd = d; pick = el } }
    return pick
  }
  // When a board redraws (new buttons after a move), keep the ring at the same spot on screen
  // instead of jumping back to the default button. A new screen/overlay starts at its default.
  let lastPos = null, lastScope = null, autoPicked = false
  function ensureFocus(list) {
    if (current && list.includes(current)) return false
    const sc = scope()
    let pick = null
    const boardGame = !!opt('board') // only board games keep the ring's spot; other pages are separate screens
    if (boardGame && lastPos && sc === lastScope) {
      let bd = Infinity
      for (const el of list) {
        if (el.matches('a.back,.fb-link') || el.matches(TYPING) || el.closest('header,nav')) continue
        const c = center(el.getBoundingClientRect()), d = Math.hypot(c.x - lastPos.x, c.y - lastPos.y)
        if (d < bd) { bd = d; pick = el }
      }
    }
    if (boardGame && !pick && lastPos && sc === lastScope) {
      // nothing on the board can be pressed right now (e.g. the computer is playing):
      // hide the ring instead of parking it on New game, so a stray A does nothing
      if (current) setFocus(null)
      return true
    }
    setFocus(pick || pickDefault(list) || null)
    autoPicked = pick ? 'spot' : 'default'
    return true
  }
  // Until the player moves it, a ring placed on the screen's default button follows the default:
  // screens that slide in (or turn on their buttons a moment later) end up on the right button.
  // A ring parked on a header/footer link also moves back to the board once something can be pressed.
  const parked = el => el && el.matches('a.back,.fb-link,header *,nav *')
  function unpark(list) {
    if (!autoPicked) return
    if (autoPicked === 'spot' && !parked(current)) return
    const better = pickDefault(list)
    if (better && better !== current && (autoPicked === 'default' || !parked(better))) { setFocus(better); autoPicked = 'default' }
  }
  const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
  function move(dir) {
    const list = items()
    if (!list.length) return
    if (ensureFocus(list)) return
    if (current.matches('input[type=range]') && (dir === 'left' || dir === 'right')) {
      dir === 'left' ? current.stepDown() : current.stepUp()
      current.dispatchEvent(new Event('input', { bubbles: true })); current.dispatchEvent(new Event('change', { bubbles: true }))
      return
    }
    const from = center(current.getBoundingClientRect())
    let best = null, bestScore = Infinity
    for (const el of list) {
      if (el === current) continue
      const c = center(el.getBoundingClientRect())
      const dx = c.x - from.x, dy = c.y - from.y
      const main = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy
      const side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx)
      if (main <= 2) continue
      const score = main + side * 2.5
      if (score < bestScore) { bestScore = score; best = el }
    }
    if (best) { setFocus(best); autoPicked = false }
  }
  function press() {
    const list = items()
    if (!list.length) return
    ensureFocus(list)
    if (!current) return
    if (current.matches(TYPING)) { current.focus(); return }
    if (current.matches('select')) { current.selectedIndex = (current.selectedIndex + 1) % current.options.length; current.dispatchEvent(new Event('change', { bubbles: true })); return }
    if (current.dataset.padKey) { // element that reacts to a key instead of a click (e.g. Simon pads)
      const key = current.dataset.padKey
      current.dispatchEvent(new KeyboardEvent('keydown', { key, code: key === ' ' ? 'Space' : key, bubbles: true, cancelable: true }))
      current.dispatchEvent(new KeyboardEvent('keyup', { key, code: key === ' ' ? 'Space' : key, bubbles: true, cancelable: true }))
      return
    }
    current.click()
  }
  // X = the element's second action, like a right-click or long-press (flag a mine, etc.)
  function secondary() {
    if (!current || !items().includes(current)) return
    const r = current.getBoundingClientRect()
    current.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }))
  }
  function clickFirst(sel) {
    if (!sel) return false
    const el = [...document.querySelectorAll(sel)].find(visible)
    if (el) { el.click(); return true }
    return false
  }
  // B: press the screen's [data-pad-back] button, else send Escape (closes most dialogs)
  const back = () => clickFirst('[data-pad-back]') || (current || document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }))

  // ---------- keyboard bridge for games with keyboard controls ----------
  const sentDown = new Set()
  function sendKey(code, down, repeat = false) {
    const key = { Space: ' ', Enter: 'Enter', Escape: 'Escape', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' }[code] ||
      (code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code)
    const keyCode = { Space: 32, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[code] || key.toUpperCase().charCodeAt(0)
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { key, code, keyCode, which: keyCode, repeat, bubbles: true, cancelable: true })
    const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : document
    target.dispatchEvent(ev)
    down ? sentDown.add(code) : sentDown.delete(code)
  }
  function releaseKeys() { for (const c of [...sentDown]) sendKey(c, false) }

  // ---------- loop ----------
  const held = new Set()
  let prev = {}, checkAt = 0, repeatAt = {}, keyRepeatAt = {}, toastShown = false, wasUi = false
  const repeatMs = opt('repeatMs') != null ? +opt('repeatMs') : 110
  const NAV = ['up', 'down', 'left', 'right']
  function toast(text) {
    const t = document.createElement('div')
    t.className = 'pad-toast'; t.textContent = text
    document.body.appendChild(t)
    setTimeout(() => { t.style.opacity = '0' }, 1800)
    setTimeout(() => t.remove(), 2200)
  }
  let badge = null
  function showBadge(on) {
    if (on && !badge) { badge = document.createElement('div'); badge.className = 'pad-badge'; badge.textContent = '🎮 Controller on'; badge.title = (read()?.ids || []).join(', '); document.body.appendChild(badge) }
    if (!on && badge) { badge.remove(); badge = null }
  }
  function tick(now) {
    const s = read()
    if (!!s !== !!badge) showBadge(!!s)
    const n = named(s)
    if (s && !toastShown && Object.values(n).some(Boolean)) { toastShown = true; toast('🎮 Controller ready') }
    const edge = k => n[k] && !prev[k]
    const ui = !!s && uiActive()
    if (ui !== wasUi) {
      if (ui) releaseKeys()
      else {
        const f = current; setFocus(null); if (f && document.activeElement === f) f.blur() // so Space/Enter don't press a hidden menu button
        for (const k in n) if (n[k]) held.add(k) // the A that started the game must not also jump/fire
      }
      wasUi = ui
    }
    if (ui) {
      // show the ring on the main button as soon as a menu opens, so A clearly does something
      if (now >= checkAt) { checkAt = now + 250; const list = items(); if (list.length && !ensureFocus(list)) unpark(list) }
      for (const d of NAV) {
        if (edge(d)) { move(d); repeatAt[d] = now + 380 }
        else if (n[d] && now >= (repeatAt[d] || 0)) { move(d); repeatAt[d] = now + 130 }
      }
      if (edge('a')) press()
      if (edge('b')) back()
      if (edge('x')) secondary()
      if (edge('start')) clickFirst(opt('start'))
    } else if (s) {
      if (edge('start')) clickFirst(opt('start'))
      for (const k of [...held]) if (!n[k]) held.delete(k)
      for (const [btn, code] of Object.entries(keyMap)) {
        if (held.has(btn)) continue
        if (n[btn] && !sentDown.has(code)) { sendKey(code, true); keyRepeatAt[btn] = now + 260 }
        else if (n[btn] && NAV.includes(btn) && repeatMs > 0 && now >= keyRepeatAt[btn]) { sendKey(code, true, true); keyRepeatAt[btn] = now + repeatMs }
        else if (!n[btn] && sentDown.has(code)) {
          // another button may still hold the same key
          if (!Object.entries(keyMap).some(([b2, c2]) => c2 === code && n[b2] && !held.has(b2))) sendKey(code, false)
        }
      }
    } else if (sentDown.size) releaseKeys()
    for (const k in Pad._listeners) if (edge(k)) for (const fn of Pad._listeners[k]) fn()
    prev = n
    requestAnimationFrame(tick)
  }
  // a mouse click or touch hides the focus ring
  addEventListener('pointerdown', () => setFocus(null), { capture: true })
  addEventListener('blur', releaseKeys)
  addEventListener('gamepadconnected', () => { if (!toastShown) { toastShown = true; toast('🎮 Controller ready') } })

  const Pad = window.Pad = {
    BTN, read, named,
    connected: () => pads().length > 0,
    uiWhen: null, // set to () => true/false to decide when the focus ring is used
    _listeners: {},
    on(btn, fn) { (this._listeners[btn] || (this._listeners[btn] = [])).push(fn) },
    focus: setFocus,
  }
  requestAnimationFrame(tick)
})()
