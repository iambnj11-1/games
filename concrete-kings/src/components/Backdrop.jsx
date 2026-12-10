// Full-screen background art behind every screen.
//
// Drop-in: put a 1920x1080 .webp in public/art/backgrounds/ with one of the
// names in backdropFiles() below and it shows up, no code change needed.
// Until then a blurred, darkened stand-in from existing art is used, and if
// that is missing too, just the dark gradient.
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BASE, artPath } from '../data/art.js'

const bg = (name) => `${BASE}art/backgrounds/${name}.webp`
const ev = (file) => `${BASE}art/events/${file}`

// Stand-ins built from art we already have (blurred and darkened).
const STAND_IN = {
  title: ev('outcomes/checkpoint_c1.webp'),
  select: null,
  map1: ev('outcomes/checkpoint_c1.webp'),
  map2: ev('outcomes/fish_market_c2.webp'),
  map3: ev('the_elevator.webp'),
  battle1: ev('outcomes/checkpoint_c1.webp'),
  battle2: ev('outcomes/night_ferry_c2.webp'),
  battle3: ev('the_elevator.webp'),
  market: ev('corner_store.webp'),
  safe: ev('doc.webp'),
  reward: null,
}

/** Which background files to try, most specific first, plus the stand-in. */
export function backdropFiles(screen, act = 1, eventId) {
  const a = Math.min(3, Math.max(1, act || 1))
  switch (screen) {
    case 'title':
    case 'stats':
      return { files: [bg('title')], standIn: STAND_IN.title }
    case 'select':
      return { files: [bg('select')], standIn: null }
    case 'map':
    case 'actclear':
      return { files: [bg(`map_act${a}`), bg('map')], standIn: STAND_IN[`map${a}`] }
    case 'battle':
      return { files: [bg(`battle_act${a}`), bg('battle')], standIn: STAND_IN[`battle${a}`] }
    case 'market':
      return { files: [bg('market')], standIn: STAND_IN.market }
    case 'safe':
      return { files: [bg('safe')], standIn: STAND_IN.safe }
    case 'event':
      return { files: [bg('event')], standIn: eventId ? artPath('events', eventId) : null }
    case 'reward':
    case 'victory':
    case 'defeat':
      return { files: [bg('reward')], standIn: STAND_IN[`battle${a}`] }
    default:
      return { files: [], standIn: null }
  }
}

export default function Backdrop({ files, standIn }) {
  const list = [...files.map((src) => ({ src, real: true })), ...(standIn ? [{ src: standIn, real: false }] : [])]
  const key = list.map((x) => x.src).join('|')
  // Which candidate we're on; resets whenever the screen's list changes
  const [st, setSt] = useState({ key, i: 0 })
  const i = st.key === key ? st.i : 0
  const cur = list[i]

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      <AnimatePresence>
        {cur && (
          <motion.img
            key={cur.src}
            src={cur.src}
            alt=""
            draggable={false}
            onError={() => setSt((prev) => ({ key, i: (prev.key === key ? prev.i : 0) + 1 }))}
            initial={{ opacity: 0 }}
            animate={{ opacity: cur.real ? 0.6 : 0.35 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
            className={`absolute inset-0 h-full w-full object-cover ${cur.real ? '' : 'scale-110 blur-md saturate-150'}`}
          />
        )}
      </AnimatePresence>
      {/* Keep text readable: darker at the edges and toward the bottom where the buttons and cards are */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgb(11_12_16/0.6)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-asphalt/25 via-transparent to-asphalt/70" />
    </div>
  )
}
