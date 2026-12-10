// Non-combat screens: fight rewards, Safe House, Black Market, Street Events,
// and the card picker used for upgrades and removals.
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import Card from './Card.jsx'
import Icon, { ArtOrIcon } from './Icon.jsx'
import { Cash, KeyBadge, KeyHint, Modal, ScreenTitle } from './ui.jsx'
import { CARDS, cardInfo, isJunk } from '../data/cards.js'
import { outcomeArtPath } from '../data/art.js'
import { GEAR } from '../data/gear.js'
import { JUNK_CLEAN_PRICE, restAmount } from '../game/run.js'
import { sfx } from '../utils/sound.js'

function GearTile({ id, children, className = '' }) {
  const g = GEAR[id]
  return (
    <div className={`flex items-start gap-3 rounded-xl border border-gold/40 bg-gold/10 p-3 ${className}`}>
      <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-gold bg-night text-gold">
        <ArtOrIcon art={g.art} icon={g.icon} className="size-6" />
      </span>
      <div className="flex-1">
        <p className="font-display text-lg tracking-wide text-gold uppercase">{g.name}</p>
        <p className="text-sm">{g.text}</p>
        {children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- card picker

/** Lets the player pick one card from the deck (to upgrade or remove). */
export function CardPicker({ open, deck, mode, onPick, onClose }) {
  const [preview, setPreview] = useState(null)
  const confirmRef = useRef(null)
  useEffect(() => {
    if (preview) confirmRef.current?.focus()
  }, [preview])
  const cards = mode === 'upgrade' ? deck.filter((c) => !c.up && !isJunk(c)) : mode === 'junk' ? deck.filter(isJunk) : deck
  const sorted = [...cards].sort((a, b) => isJunk(b) - isJunk(a) || CARDS[a.id].type.localeCompare(CARDS[b.id].type) || a.id.localeCompare(b.id))
  return (
    <Modal open={open} onClose={onClose} wide title={mode === 'upgrade' ? 'Upgrade a card' : mode === 'junk' ? 'Throw out junk' : 'Remove a card'}>
      <p className="mb-4 text-sm text-smoke">
        {mode === 'upgrade'
          ? 'Pick a card to see its upgrade, then confirm.'
          : mode === 'junk'
            ? 'Pick a junk card to get rid of for good.'
            : 'Pick a card to cut from your deck for good. Thinner decks draw your best cards more often. Junk cards are listed first.'}
      </p>
      {preview && (
        <div className="mb-5 flex flex-wrap items-center justify-center gap-4 rounded-xl border border-gold/40 bg-gold/5 p-4">
          <Card inst={preview} size="md" tabIndex={-1} />
          {mode === 'upgrade' && (
            <>
              <Icon name="ChevronRight" className="size-8 text-gold" />
              <Card inst={{ ...preview, up: true }} size="md" tabIndex={-1} />
            </>
          )}
          <div className="flex w-full justify-center gap-3 sm:w-auto sm:flex-col">
            <button ref={confirmRef} data-continue className={mode === 'upgrade' ? 'btn-primary' : 'btn-danger'} onClick={() => onPick(preview)}>
              <Icon name={mode === 'upgrade' ? 'Hammer' : 'Trash2'} /> {mode === 'upgrade' ? 'Upgrade' : 'Remove'}
            </button>
            <button className="btn-ghost" onClick={() => setPreview(null)}>
              Pick another
            </button>
          </div>
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        {sorted.map((c, i) => (
          <Card key={c.uid} inst={c} size="sm" data-choice={i + 1} hotkey={i < 10 ? (i + 1) % 10 : undefined} selected={preview?.uid === c.uid} onClick={() => setPreview(c)} />
        ))}
        {sorted.length === 0 && <p className="text-smoke">No cards left to {mode}.</p>}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- rewards

export function RewardScreen({ run, rewards, kind, onTakeCard, onTakeGear, onDone }) {
  const [cardTaken, setCardTaken] = useState(false)
  const [gearTaken, setGearTaken] = useState(false)
  const cardBase = rewards.gear.length > 0 ? 1 : 0
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center px-4 py-6">
      <ScreenTitle kicker={kind === 'elite' ? 'Elite down' : 'Fight won'} title="Collect" />
      <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="panel flex items-center gap-2 px-4 py-2 text-lg" role="status">
          <Icon name="Coins" className="text-cash" /> <Cash amount={rewards.cash} /> picked up
        </motion.div>
        {rewards.heal > 0 && (
          <div className="panel flex items-center gap-2 px-4 py-2 text-lg">
            <Icon name="HeartPulse" className="text-cash" /> Healed {rewards.heal} HP
          </div>
        )}
      </div>

      {rewards.gear.length > 0 && (
        <div className="mb-6 w-full max-w-md">
          <GearTile id={rewards.gear[0]}>
            <button data-choice={1} className="btn-primary relative mt-2 min-h-9 text-sm" disabled={gearTaken} onClick={() => (setGearTaken(true), sfx.buff(), onTakeGear(rewards.gear[0]))}>
              {gearTaken ? (
                <>
                  <Icon name="Check" className="size-4" /> Taken
                </>
              ) : (
                'Take Gear'
              )}
              <KeyBadge n={1} />
            </button>
          </GearTile>
        </div>
      )}

      {rewards.cards.length > 0 && (
        <>
          <h2 className="mb-3 font-display text-2xl tracking-wide uppercase">{cardTaken ? 'Card added' : 'Add a card to your deck'}</h2>
          <div className="flex flex-wrap justify-center gap-4">
            {rewards.cards.map((id, i) => (
              <motion.div key={id} initial={{ opacity: 0, y: 30, rotate: -4 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.1 + i * 0.1 }}>
                <Card
                  inst={{ id, uid: `r${i}`, up: false }}
                  data-choice={cardBase + i + 1}
                  hotkey={cardBase + i + 1}
                  size="lg"
                  playable={!cardTaken}
                  onClick={() => {
                    if (cardTaken) return
                    document.activeElement?.blur?.() // so Enter goes straight to "Back to the map"
                    setCardTaken(true)
                    sfx.card()
                    onTakeCard(id)
                  }}
                  whileHover={{ y: -8 }}
                />
              </motion.div>
            ))}
          </div>
        </>
      )}

      <button data-continue data-skip className="btn-primary mt-8 min-w-48 font-display text-xl tracking-wider uppercase" onClick={onDone}>
        {cardTaken || rewards.cards.length === 0 ? 'Back to the map' : 'Skip card'} <Icon name="ChevronRight" />
      </button>
      <KeyHint cont={cardTaken || rewards.cards.length === 0 ? 'back to the map' : 'skip card'} skip={cardTaken || rewards.cards.length === 0 ? null : 'skip card'} />
      <p className="mt-2 text-xs text-smoke">Deck: {run.deck.length} cards</p>
    </section>
  )
}

// ---------------------------------------------------------------- Safe House

export function SafeHouse({ run, onRest, onUpgrade, onCleanJunk, initialDone, onLeave }) {
  const [picker, setPicker] = useState(false)
  const [done, setDone] = useState(initialDone || null)
  const amount = restAmount(run)
  const canUpgrade = run.deck.some((c) => !c.up && !isJunk(c))
  const junk = run.deck.filter(isJunk)
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center px-4 py-6">
      <ScreenTitle kicker="Safe House" title="Lay low for a minute" sub="Doors locked, blinds down. You have time for one thing." />
      {!done ? (
        <div className={`grid w-full gap-4 ${junk.length ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          <button data-choice={1} className="panel relative flex flex-col items-center gap-2 border-2 border-cash/50 p-6 text-center hover:border-cash" onClick={() => (onRest(amount), setDone('rest'), sfx.heal())}>
            <KeyBadge n={1} />
            <Icon name="Bed" className="size-12 text-cash" />
            <span className="font-display text-2xl tracking-wide uppercase">Rest</span>
            <span className="text-smoke">
              Heal {amount} HP ({run.hp}/{run.maxHp} now)
            </span>
          </button>
          <button data-choice={2} className="panel relative flex flex-col items-center gap-2 border-2 border-gold/50 p-6 text-center hover:border-gold disabled:opacity-40" disabled={!canUpgrade} onClick={() => setPicker(true)}>
            <KeyBadge n={2} />
            <Icon name="Hammer" className="size-12 text-gold" />
            <span className="font-display text-2xl tracking-wide uppercase">Sharpen up</span>
            <span className="text-smoke">{canUpgrade ? 'Upgrade a card' : 'Every card is already upgraded'}</span>
          </button>
          {junk.length > 0 && (
            <button data-choice={3} className="panel relative flex flex-col items-center gap-2 border-2 border-smoke/50 p-6 text-center hover:border-smoke" onClick={() => (onCleanJunk(), setDone('clean'), sfx.buff())}>
              <KeyBadge n={3} />
              <Icon name="Eraser" className="size-12 text-smoke" />
              <span className="font-display text-2xl tracking-wide uppercase">Clean house</span>
              <span className="text-smoke">
                Throw out all {junk.length} junk card{junk.length > 1 ? 's' : ''}
              </span>
            </button>
          )}
        </div>
      ) : (
        <p className="panel px-6 py-4 text-lg" role="status">
          {done === 'rest' ? 'You sleep like a baby. HP restored.' : done === 'clean' ? 'Junk gone. Your deck feels lighter.' : 'Card upgraded.'}
        </p>
      )}
      <button data-continue data-skip className="btn-primary mt-8 min-w-48 font-display text-xl tracking-wider uppercase" onClick={() => onLeave(done)}>
        {done ? 'Back to the map' : 'Leave'} <Icon name="ChevronRight" />
      </button>
      <KeyHint cont="leave" skip="leave" />
      {!done && <p className="mt-1 text-xs text-smoke">You can come back before you pick your next stop.</p>}
      <CardPicker
        open={picker}
        deck={run.deck}
        mode="upgrade"
        onClose={() => setPicker(false)}
        onPick={(c) => {
          onUpgrade(c.uid)
          sfx.buff()
          setPicker(false)
          setDone('upgrade')
        }}
      />
    </section>
  )
}

// ---------------------------------------------------------------- Black Market

export function BlackMarket({ run, shop, onBuyCard, onBuyGear, onRemove, onCleanJunk, onHeal, onLeave }) {
  const [picker, setPicker] = useState(false)
  const [junkPicker, setJunkPicker] = useState(false)
  const junk = run.deck.filter(isJunk)
  const removePrice = Math.round(run.removeCost * (run.gear.includes('fake_id') ? 0.75 : 1))
  const gearBase = shop.cards.length
  const removeKey = gearBase + shop.gear.length + 1
  const healKey = removeKey + 1
  const junkKey = healKey + 1
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center px-4 py-6">
      <ScreenTitle kicker="Black Market" title="Everything's for sale" sub="Cash only. No refunds. Right-click or hold a card to read the fine print." />
      <p className="mb-4 text-lg">
        You have <Cash amount={run.cash} />
      </p>

      <h2 className="mb-2 self-start font-display text-xl tracking-wide text-smoke uppercase">Cards</h2>
      <ul className="mb-6 flex flex-wrap justify-center gap-4">
        {shop.cards.map((item, i) => {
          const afford = run.cash >= item.price
          return (
            <li key={i} className="flex flex-col items-center gap-2">
              <Card
                inst={{ id: item.id, uid: `s${i}`, up: false }}
                data-choice={i + 1}
                hotkey={i + 1}
                size="md"
                playable={!item.sold && afford}
                reason={item.sold ? 'Sold' : !afford ? `Costs $${item.price}, you have $${run.cash}` : `Buy for $${item.price}`}
                onClick={() => {
                  if (item.sold) return
                  if (!afford) return sfx.error()
                  sfx.cash()
                  onBuyCard(i)
                }}
                className={item.sold ? 'invisible' : ''}
              />
              <span className={`font-bold ${item.sold ? 'text-smoke' : afford ? 'text-cash' : 'text-blood'}`}>{item.sold ? 'Sold' : `$${item.price}`}</span>
            </li>
          )
        })}
      </ul>

      <h2 className="mb-2 self-start font-display text-xl tracking-wide text-smoke uppercase">Gear</h2>
      <ul className="mb-6 grid w-full gap-3 sm:grid-cols-3">
        {shop.gear.map((item, i) => {
          const afford = run.cash >= item.price
          return (
            <li key={item.id}>
              <GearTile id={item.id} className={item.sold ? 'opacity-40' : ''}>
                <button
                  data-choice={gearBase + i + 1}
                  className="btn-primary relative mt-2 min-h-9 text-sm"
                  disabled={item.sold || !afford}
                  onClick={() => {
                    sfx.cash()
                    onBuyGear(i)
                  }}
                >
                  {item.sold ? 'Sold' : `Buy $${item.price}`}
                  <KeyBadge n={gearBase + i + 1} />
                </button>
              </GearTile>
            </li>
          )
        })}
        {shop.gear.length === 0 && <li className="text-smoke">Sold out. You already own everything.</li>}
      </ul>

      <div className="panel flex w-full flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <Icon name="Trash2" className="size-8 text-blood" />
          <div>
            <p className="font-display text-lg tracking-wide uppercase">Make a card disappear</p>
            <p className="text-sm text-smoke">Remove one card from your deck. Once per visit.</p>
          </div>
        </div>
        <button data-choice={removeKey} className="btn-danger relative" disabled={shop.removeUsed || run.cash < removePrice} onClick={() => setPicker(true)}>
          <KeyBadge n={removeKey} />
          {shop.removeUsed ? 'Done' : `Remove $${removePrice}`}
        </button>
      </div>

      <div className="panel mt-3 flex w-full flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <Icon name="Stethoscope" className="size-8 text-cash" />
          <div>
            <p className="font-display text-lg tracking-wide uppercase">Back-room doc</p>
            <p className="text-sm text-smoke">
              Heal 20 HP ({run.hp}/{run.maxHp} now). Once per visit.
            </p>
          </div>
        </div>
        <button
          data-choice={healKey}
          className="btn relative bg-cash text-asphalt shadow-lg shadow-cash/20 hover:bg-emerald-300"
          disabled={shop.healUsed || run.cash < shop.healPrice || run.hp >= run.maxHp}
          onClick={() => {
            sfx.heal()
            onHeal(shop.healPrice)
          }}
        >
          <KeyBadge n={healKey} />
          {shop.healUsed ? 'Done' : `Heal $${shop.healPrice}`}
        </button>
      </div>

      {junk.length > 0 && (
        <div className="panel mt-3 flex w-full flex-wrap items-center justify-between gap-3 border-smoke/50 p-4">
          <div className="flex items-center gap-3">
            <Icon name="Eraser" className="size-8 text-smoke" />
            <div>
              <p className="font-display text-lg tracking-wide uppercase">Take out the trash</p>
              <p className="text-sm text-smoke">
                Throw out a junk card for ${JUNK_CLEAN_PRICE}. As many as you want. You have {junk.length}.
              </p>
            </div>
          </div>
          <button data-choice={junkKey} className="btn-ghost relative" disabled={run.cash < JUNK_CLEAN_PRICE} onClick={() => setJunkPicker(true)}>
            <KeyBadge n={junkKey} />
            {`Clean up $${JUNK_CLEAN_PRICE}`}
          </button>
        </div>
      )}

      <button data-continue data-skip className="btn-primary mt-8 min-w-48 font-display text-xl tracking-wider uppercase" onClick={onLeave}>
        Leave <Icon name="ChevronRight" />
      </button>
      <KeyHint cont="leave" skip="leave" />
      <p className="mt-1 text-xs text-smoke">Forgot something? You can walk back in from the map until you pick your next stop.</p>
      <CardPicker
        open={junkPicker}
        deck={run.deck}
        mode="junk"
        onClose={() => setJunkPicker(false)}
        onPick={(c) => {
          sfx.cash()
          onCleanJunk(c.uid, JUNK_CLEAN_PRICE)
          setJunkPicker(false)
        }}
      />

      <CardPicker
        open={picker}
        deck={run.deck}
        mode="remove"
        onClose={() => setPicker(false)}
        onPick={(c) => {
          sfx.cash()
          onRemove(c.uid, removePrice)
          setPicker(false)
        }}
      />
    </section>
  )
}

// ---------------------------------------------------------------- Street Event

/** Tries each picture in order (outcome art, then the event's main art), then the icon. */
function EventPicture({ srcs, icon }) {
  const list = srcs.filter(Boolean)
  const [i, setI] = useState(0)
  if (i >= list.length) return <span className="flex h-full w-full items-center justify-center text-power"><Icon name={icon} className="size-10" /></span>
  return (
    <motion.img
      key={list[i]}
      src={list[i]}
      alt=""
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="h-full w-full object-cover"
      onError={() => setI((n) => n + 1)}
      draggable={false}
    />
  )
}

const CHIP = { good: 'border-cash/50 bg-cash/10 text-cash', bad: 'border-blood/50 bg-blood/10 text-blood' }

/** What an event choice did, spelled out: plain HP/cash lines, real cards and gear. */
function EventOutcome({ items, notes }) {
  if (!items) {
    // Older saves: plain text notes
    return notes?.length ? (
      <ul className="mt-2 flex flex-wrap gap-2">
        {notes.map((n, i) => (
          <li key={i} className="rounded-md border border-curb bg-slab px-2 py-1 text-sm font-semibold">
            {n}
          </li>
        ))}
      </ul>
    ) : null
  }
  const stats = items.filter((it) => ['hp', 'cash', 'maxHp'].includes(it.kind) && it.n !== 0)
  const cards = items.filter((it) => ['card', 'junk', 'upgrade', 'removed'].includes(it.kind) && it.id)
  const gear = items.filter((it) => it.kind === 'gear')
  const line = (it) =>
    it.kind === 'hp'
      ? it.n > 0 ? `Healed ${it.n} HP` : `Lost ${-it.n} HP`
      : it.kind === 'cash'
        ? it.n > 0 ? `Gained $${it.n}` : `Paid $${-it.n}`
        : it.n > 0 ? `Max HP up by ${it.n}` : `Max HP down by ${-it.n}`
  const CARD_LABEL = { card: 'New card added to your deck', junk: 'Junk added to your deck', upgrade: 'Card upgraded', removed: 'Card removed from your deck' }
  return (
    <div className="mt-3 flex flex-col gap-3">
      {stats.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {stats.map((it, i) => (
            <li key={i} className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-semibold ${CHIP[it.n > 0 ? 'good' : 'bad']}`}>
              <Icon name={it.kind === 'cash' ? 'Coins' : 'Heart'} className="size-4" /> {line(it)}
            </li>
          ))}
        </ul>
      )}
      {gear.map((it, i) => (
        <div key={i}>
          <p className="mb-1 text-xs font-bold tracking-widest text-smoke uppercase">New gear</p>
          <GearTile id={it.id} />
        </div>
      ))}
      {cards.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-4">
          {cards.map((it, i) => (
            <li key={i} className="flex flex-col items-center gap-1">
              <span className={`text-xs font-bold tracking-widest uppercase ${it.kind === 'card' || it.kind === 'upgrade' ? 'text-cash' : 'text-blood'}`}>{CARD_LABEL[it.kind]}</span>
              <Card inst={{ id: it.id, uid: `ev${i}`, up: it.kind === 'upgrade' || !!it.up }} size="sm" tabIndex={-1} className={it.kind === 'removed' ? 'opacity-50 grayscale' : ''} />
            </li>
          ))}
        </ul>
      )}
      {cards.length > 0 && <p className="text-center text-xs text-smoke">Right-click or hold a card to read the details.</p>}
    </div>
  )
}

export function EventScreen({ run, event, result, onChoose, onRemovePick, needsRemove, onLeave }) {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-4 py-6">
      <ScreenTitle kicker="Street Event" title={event.title} />
      <div className="panel w-full p-5">
        <div className="mb-4 flex justify-center">
          {event.art || result?.outcome ? (
            <span className="block aspect-[16/9] w-full overflow-hidden rounded-xl border-2 border-power/60 short:aspect-[21/9]">
              <EventPicture key={result?.outcome || 'intro'} srcs={[outcomeArtPath(event.id, result?.outcome), event.art]} icon={event.icon} />
            </span>
          ) : (
            <span className="flex size-20 items-center justify-center rounded-full border-2 border-power bg-power-deep/30 text-power">
              <Icon name={event.icon} className="size-10" />
            </span>
          )}
        </div>
        <p className="text-lg leading-relaxed">{event.text}</p>

        {!result ? (
          <ul className="mt-5 flex flex-col gap-3">
            {event.choices.map((c, i) => {
              const locked = c.require?.cash && run.cash < c.require.cash
              return (
                <li key={i}>
                  <button data-choice={i + 1} className="btn-ghost relative w-full flex-col items-start py-3 text-left" disabled={locked} onClick={() => onChoose(c)}>
                    <KeyBadge n={i + 1} />
                    <span className="font-display text-lg tracking-wide text-gold uppercase">{c.label}</span>
                    <span className="text-sm font-normal text-smoke">
                      {c.detail}
                      {locked && ` (You need $${c.require.cash}.)`}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <div className="mt-5" role="status">
            <p className="text-lg text-gold italic">{result.text}</p>
            <EventOutcome items={result.items} notes={result.notes} />
          </div>
        )}
      </div>
      {result && (
        <button data-continue className="btn-primary mt-8 min-w-48 font-display text-xl tracking-wider uppercase" onClick={onLeave}>
          {result.fight ? 'Fight' : 'Continue'} <Icon name="ChevronRight" />
        </button>
      )}
      <KeyHint skip={null} cont={result ? (result.fight ? 'fight' : 'continue') : 'pick'} />
      <CardPicker open={needsRemove} deck={run.deck} mode="remove" onPick={(c) => onRemovePick(c.uid)} />
    </section>
  )
}

export { GearTile, cardInfo }
