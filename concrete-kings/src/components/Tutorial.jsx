// A short first-fight walkthrough. Shown once on a new player's first fight,
// skippable, and re-openable from Codex settings.
import { useState } from 'react'
import Icon from './Icon.jsx'
import { Modal } from './ui.jsx'

const STEPS = [
  {
    icon: 'Crosshair',
    title: 'Read their move',
    text: 'The badge above each rival is their intent: what they will do on their turn. Red crossed swords with a number is an attack, a blue shield means they are guarding, and the other icons are tricks like buffs or stealing cash. Plan around it.',
  },
  {
    icon: 'Zap',
    title: 'Spend your Hustle',
    text: 'Hustle is your energy each turn, shown in the gold circle by your hand. Every card costs Hustle (the number in its corner). It refills at the start of each turn, so spend it all.',
  },
  {
    icon: 'Shield',
    title: 'Cover soaks hits',
    text: 'Cover blocks damage before it reaches your HP. It wears off at the start of your next turn, so stack it when they are about to hit hard.',
  },
  {
    icon: 'Hand',
    title: 'Playing cards',
    text: 'Drag a card onto a rival, or tap a card and then tap a rival. On a keyboard: press a card\'s number, then the rival\'s number or the arrows and Enter. Press and hold a card (or right-click it) to read it in full.',
  },
  {
    icon: 'Hourglass',
    title: 'End your turn',
    text: 'When you are out of Hustle or good moves, hit End Turn (or Enter). Then they act. Clear every rival to win the fight and pick a reward.',
  },
]

export default function Tutorial({ open, onClose }) {
  const [i, setI] = useState(0)
  const step = STEPS[i]
  const last = i === STEPS.length - 1
  const close = () => {
    setI(0)
    onClose()
  }
  return (
    <Modal open={open} onClose={close} title="How a fight works" see>
      <div className="flex items-start gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-full border-2 border-gold bg-night text-gold">
          <Icon name={step.icon} className="size-7" />
        </span>
        <div aria-live="polite">
          <p className="text-xs font-bold tracking-widest text-smoke uppercase">
            Step {i + 1} of {STEPS.length}
          </p>
          <h3 className="font-display text-2xl tracking-wide text-chalk uppercase">{step.title}</h3>
          <p className="mt-1 text-chalk/90">{step.text}</p>
        </div>
      </div>
      <div className="mt-5 flex items-center justify-between gap-2">
        <button className="btn-ghost" onClick={close}>
          Skip
        </button>
        <div className="flex gap-2">
          {i > 0 && (
            <button className="btn-ghost" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button className="btn-primary min-w-28" onClick={() => (last ? close() : setI(i + 1))}>
            {last ? "Let's go" : 'Next'} {!last && <Icon name="ChevronRight" />}
          </button>
        </div>
      </div>
    </Modal>
  )
}
