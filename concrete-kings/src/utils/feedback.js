// Playtester feedback goes to a Tally form (owner gets an email per answer).
// To switch forms, change this one link.
export const FEEDBACK_URL = 'https://tally.so/r/q5dr1d'

// Pre-fills hidden fields so a report says which build and screen it came from.
export function feedbackLink(screen = '') {
  const p = new URLSearchParams({ v: import.meta.env?.VITE_BUILD ?? 'web', screen })
  if (typeof navigator !== 'undefined') p.set('ua', navigator.userAgent.slice(0, 180))
  return `${FEEDBACK_URL}?${p}`
}
