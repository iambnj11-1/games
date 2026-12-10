// Adds a small "Report a problem" link to a game page.
// It opens B's Tally feedback form with the game's folder name filled in (hidden field "screen").
// To switch forms, change FORM below.
;(() => {
  const FORM = 'https://tally.so/r/q5dr1d'
  const game = location.pathname.split('/').filter(Boolean)[0] || 'menu'
  const p = new URLSearchParams({ v: 'games', screen: game, ua: navigator.userAgent.slice(0, 180) })
  const a = document.createElement('a')
  a.href = FORM + '?' + p
  a.target = '_blank'; a.rel = 'noopener'
  a.textContent = 'Report a problem'
  a.className = 'fb-link'
  a.style.cssText = 'display:block;flex:0 0 auto;margin:6px auto 0;font:500 .75rem/1.2 system-ui,sans-serif;color:#9a9890;text-decoration:underline;text-underline-offset:2px;padding:2px 6px'
  const spot = document.querySelector('[data-feedback]')
  if (spot) { a.style.margin = '8px 0 0'; a.style.padding = '0'; a.style.width = 'fit-content'; spot.appendChild(a) } else document.body.appendChild(a)
})()
