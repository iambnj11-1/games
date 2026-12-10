// Small shared pieces: icons (simple line drawings) and health bars.
const PATHS = {
  target: <><circle cx="12" cy="12" r="7" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></>,
  reload: <><path d="M20 12a8 8 0 1 1-2.3-5.6" /><path d="M20 4v5h-5" /></>,
  shield: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />,
  next: <path d="M6 5l7 7-7 7M13 5l7 7-7 7" />,
  end: <><path d="M5 12h12" /><path d="M13 6l6 6-6 6" /><path d="M21 5v14" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  eyeoff: <><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a15 15 0 0 1-3 3.4M6.6 6.6C4.3 8.2 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 4.2-1.1" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  aim: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>,
  charge: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  sprint: <><path d="M4 17l5-5-5-5" /><path d="M11 17l5-5-5-5" /><path d="M18 6v12" /></>,
  patch: <><rect x="3" y="7" width="18" height="10" rx="5" /><path d="M12 9.5v5M9.5 12h5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M15 5l-7 7 7 7" />,
  cash: <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>,
  skull: <><path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.2 4 2 5v3h10v-3c.8-1 2-2.5 2-5a7 7 0 0 0-7-7z" /><circle cx="9.5" cy="10.5" r="1.3" /><circle cx="14.5" cy="10.5" r="1.3" /></>,
  flower: <><circle cx="12" cy="9" r="3" /><path d="M12 12v9M12 17c-2-2-4-2-5-1M12 15c2-2 4-2 5-1" /></>,
}

export function Icon({ name, className = '' }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}

export function Hp({ hp, max }) {
  const pct = Math.max(0, hp / max) * 100
  return (
    <span className="hp" aria-hidden="true">
      <span style={{ width: `${pct}%` }} className={pct <= 34 ? 'low' : ''} />
    </span>
  )
}

export function Risk({ n }) {
  return <span className="risk">{[0, 1, 2].map(i => <i key={i} className={i < n ? 'on' : ''} />)}</span>
}
