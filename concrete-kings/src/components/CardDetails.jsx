// Card details popup: right-click a card (or press and hold on a phone) to see
// it big, with every keyword on it explained in plain English.

import { useEffect, useState } from 'react'
import { Modal } from './ui.jsx'
import Card, { TYPE_STYLE } from './Card.jsx'
import Icon from './Icon.jsx'
import { cardInfo } from '../data/cards.js'
import { GLOSSARY, KEYWORD_RE } from '../data/statuses.js'
import { CARD_DETAILS_EVENT } from './cardDetailsEvent.js'

function keywordsIn(info, text) {
  const found = new Set(text.match(KEYWORD_RE) || [])
  if (info.type === 'power') found.add('Power')
  found.add('Hustle') // every card costs Hustle
  return [...found]
}

export default function CardDetailsHost() {
  const [open, setOpen] = useState(null)
  useEffect(() => {
    const on = (e) => setOpen(e.detail)
    window.addEventListener(CARD_DETAILS_EVENT, on)
    return () => window.removeEventListener(CARD_DETAILS_EVENT, on)
  }, [])

  const info = open ? cardInfo(open.inst) : null
  const v = open?.values || info?.v
  const text = info ? info.text(v, info.up) : ''
  const t = info ? TYPE_STYLE[info.type] : null

  return (
    <Modal open={!!open} onClose={() => setOpen(null)} title={info ? info.displayName : ''}>
      {info && (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <Card inst={open.inst} values={open.values} size="lg" tabIndex={-1} details={false} className="pointer-events-none" />
          <div className="flex-1 text-sm">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-smoke">
              <span className={`flex items-center gap-1 font-bold ${t.text}`}>
                <Icon name={t.icon} className="size-4" /> {t.label}
              </span>
              <span>
                Costs <b className="text-gold">{info.cost}</b> Hustle
              </span>
              <span className="capitalize">{info.rarity}</span>
            </p>
            <p className="mt-2 text-base text-chalk">{text}</p>
            {open.values && Object.keys(open.values).some((k) => open.values[k] !== info.v[k]) && (
              <p className="mt-1 text-smoke">
                <b className="text-chalk">Normally:</b> {info.text(info.v, info.up)} <span className="text-xs">(gold numbers include Rep, Exposed and other effects right now)</span>
              </p>
            )}
            {!info.up && info.vPlus && (
              <p className="mt-1 text-smoke">
                <b className="text-gold">Upgraded:</b> {info.text({ ...info.v, ...info.vPlus }, true)}
              </p>
            )}
            <h3 className="mt-4 mb-1 font-display text-lg tracking-wide text-gold uppercase">What the words mean</h3>
            <dl className="space-y-2">
              {keywordsIn(info, text).map((k) => (
                <div key={k}>
                  <dt className="font-bold text-white">{k}</dt>
                  <dd className="text-chalk/85">{GLOSSARY[k]}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </Modal>
  )
}
