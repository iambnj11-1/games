// The game's "director": decides which screen is showing and moves the run
// forward. Game rules live in src/game/, content lives in src/data/.
import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import Battle from './components/Battle.jsx'
import Codex from './components/Codex.jsx'
import CardDetailsHost from './components/CardDetails.jsx'
import Hud, { SoundToggles } from './components/Hud.jsx'
import { enterFullscreen } from './utils/fullscreen.js'
import { feedbackLink } from './utils/feedback.js'
import Icon, { ArtOrIcon } from './components/Icon.jsx'
import MapScreen from './components/MapScreen.jsx'
import { BlackMarket, EventScreen, RewardScreen, SafeHouse } from './components/Stops.jsx'
import { CharacterSelect, TitleScreen } from './components/TitleScreen.jsx'
import { Cash, KeyBadge, ScreenTitle } from './components/ui.jsx'
import { useChoiceKeys } from './utils/choiceKeys.js'
import { CHARACTERS } from './data/characters.js'
import { MAX_HEAT } from './data/heat.js'
import { createCombat } from './game/combat.js'
import {
  migrateRun, addCard, addGear, applyOps, gainCash, heal, makeShop, moveTo, newRun, pickEncounter, pickEvent, removeCard, rollRewards, upgradeCard,
  startNextAct, removeAllJunk,
} from './game/run.js'
import { addHistory, clearRun, historyEntry, loadProfile, loadRun, saveProfile, saveRun } from './utils/storage.js'
import Stats from './components/Stats.jsx'
import Tutorial from './components/Tutorial.jsx'
import Backdrop, { backdropFiles } from './components/Backdrop.jsx'
import { setMusic, setMuted, setVolume, sfx, startMusic, stopMusic } from './utils/sound.js'

export default function App() {
  const [profile, setProfile] = useState(loadProfile)
  const [screen, setScreen] = useState('title')
  const [run, setRun] = useState(null)
  const [combat, setCombat] = useState(null)
  const [stop, setStop] = useState(null) // data for the current non-map screen
  const [codex, setCodex] = useState(false)
  const [savedRun, setSavedRun] = useState(() => migrateRun(loadRun()))
  const [tutorial, setTutorial] = useState(false)

  // Keep sound settings and the profile in sync
  useEffect(() => {
    setMuted(profile.muted)
    setMusic(true) // one sound switch now: music follows it
    setVolume(profile.volume ?? 0.8)
    saveProfile(profile)
  }, [profile])

  // Save the run whenever you're on the map, so you can close the tab and come back
  useEffect(() => {
    if (run && screen === 'map') {
      saveRun(run)
      setSavedRun(run)
    }
  }, [run, screen])

  // First fight of a new player's first run: show the short tutorial once
  useEffect(() => {
    if (screen === 'battle' && !profile.tutorialSeen && profile.runs <= 1) setTutorial(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen])

  const closeTutorial = () => {
    setTutorial(false)
    if (!profile.tutorialSeen) patchProfile({ tutorialSeen: true })
  }

  const abandonRun = () => {
    clearRun()
    setSavedRun(null)
  }

  // Number keys, arrows, Enter and S/Esc on every choice screen
  useChoiceKeys(['map', 'reward', 'safe', 'market', 'event', 'actclear'].includes(screen))

  // Press C to open the Codex
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('[role="dialog"], input')) setCodex((o) => !o)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const patchProfile = (p) => setProfile((prev) => ({ ...prev, ...p }))
  const go = (s) => {
    setScreen(s)
  }

  // ---------------------------------------------------------------- run flow

  const beginAudio = () => {
    sfx.click()
    startMusic()
  }

  const startRun = (charId, heat) => {
    beginAudio()
    if (profile.fullscreen !== false) enterFullscreen()
    const r = newRun(charId, heat)
    patchProfile({ runs: profile.runs + 1, lastHeat: heat })
    setRun(r)
    go('map')
  }

  const continueRun = () => {
    beginAudio()
    if (profile.fullscreen !== false) enterFullscreen()
    setRun(savedRun)
    // Saved right after the Kingpin fell: pick up at the "continue to the Docks" choice
    const lastFloor = savedRun.map.floors.length - 1
    go((savedRun.act || 1) < 3 && savedRun.floor === lastFloor ? 'actclear' : 'map')
  }

  const startFight = useCallback((r, tier, bonus) => {
    const enemies = pickEncounter(r, tier)
    setCombat(createCombat(r, enemies, tier))
    setStop({ bonus })
    go('battle')
  }, [])

  const pickNode = (node) => {
    sfx.click()
    const r = moveTo(run, node)
    setRun(r)
    if (node.type === 'fight' || node.type === 'elite' || node.type === 'boss') {
      startFight(r, node.type === 'fight' ? 'normal' : node.type)
    } else if (node.type === 'safe') {
      go('safe')
    } else if (node.type === 'market') {
      setStop({ shop: makeShop(r) })
      go('market')
    } else if (node.type === 'event') {
      const ev = pickEvent(r)
      setRun({ ...r, seenEvents: [...r.seenEvents, ev.id] })
      setStop({ event: ev, result: null, needsRemove: false })
      go('event')
    }
  }

  const endRun = (wonFinal) => {
    // Beating the Kingpin counts as a win even if the Docks take you out later.
    const won = wonFinal || !!run.actCleared
    const earned = run.stats.cashEarned
    const next = { totalCash: profile.totalCash + earned }
    if (won) {
      next.wins = profile.wins + 1
      next.maxHeat = Math.max(profile.maxHeat, Math.min(MAX_HEAT, run.heat + 1))
      next.bestHeatCleared = Math.max(profile.bestHeatCleared, run.heat)
    }
    patchProfile(next)
    addHistory(historyEntry(run, won, wonFinal))
    clearRun()
    setSavedRun(null)
    stopMusic()
  }

  const onWin = useCallback(() => {
    setCombat((c) => {
      if (!c) return c
      setRun((prev) => {
        let r = { ...prev, hp: c.player.hp }
        r = c.cashDelta >= 0 ? gainCash(r, c.cashDelta) : { ...r, cash: Math.max(0, r.cash + c.cashDelta) }
        const rewards = rollRewards(r, c.kind)
        r = gainCash(r, rewards.cash)
        if (rewards.heal) r = heal(r, rewards.heal)
        const bonus = stop?.bonus
        if (bonus === 'cash') r = gainCash(r, 60)
        if (bonus === 'gear') rewards.gear = rewards.gear.length ? rewards.gear : rollRewards({ ...r, gear: r.gear }, 'elite').gear
        r = { ...r, stats: { ...r.stats, fights: r.stats.fights + 1, elites: r.stats.elites + (c.kind === 'elite' ? 1 : 0) } }
        if (c.kind === 'boss' && (r.act || 1) < 3) {
          go('actclear')
        } else if (c.kind === 'boss') {
          setStop({ final: r })
          go('victory')
        } else {
          setStop({ rewards, kind: c.kind, bonus })
          go('reward')
        }
        return r
      })
      return null
    })
  }, [stop])

  // Victory/defeat bookkeeping runs once when we land on those screens
  useEffect(() => {
    if (screen === 'victory' && run) endRun(true)
    if (screen === 'defeat' && run) endRun(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen])

  const onLose = useCallback(() => {
    setCombat((c) => {
      setRun((prev) => ({ ...prev, hp: 0, cash: Math.max(0, prev.cash + (c?.cashDelta || 0)), killedBy: c ? [...new Set(c.enemies.filter((e) => e.hp > 0).map((e) => e.name))].join(' and ') || null : null }))
      return null
    })
    go('defeat')
  }, [])

  const quitToTitle = () => {
    if (screen === 'battle' || screen === 'reward' || screen === 'event' || screen === 'safe' || screen === 'market') {
      // Mid-stop: the last map save is kept, so you resume from the map.
    }
    stopMusic()
    setRun(null)
    setCombat(null)
    setStop(null)
    setCodex(false)
    setSavedRun(migrateRun(loadRun()))
    go('title')
  }

  // ---------------------------------------------------------------- render

  const inRun = run && !['title', 'select', 'victory', 'defeat'].includes(screen)
  const hp = combat ? combat.player.hp : run?.hp
  const cash = run ? run.cash + (combat?.cashDelta || 0) : 0
  const toggles = {
    onToggleMute: () => {
      const muted = !profile.muted
      patchProfile({ muted })
      setMuted(muted)
      if (!muted && run) startMusic()
    },
  }

  let content = null
  if (screen === 'title') {
    content = <TitleScreen profile={profile} savedRun={savedRun} onContinue={continueRun} onAbandon={abandonRun} onNew={() => (sfx.click(), go('select'))} onCodex={() => setCodex(true)} onStats={() => (sfx.click(), go('stats'))} />
  } else if (screen === 'stats') {
    content = <Stats profile={profile} onBack={() => go('title')} />
  } else if (screen === 'select') {
    content = <CharacterSelect profile={profile} onStart={startRun} onBack={() => go('title')} />
  } else if (screen === 'map' && run) {
    content = (
      <MapScreen
        run={run}
        onPick={pickNode}
        onRevisit={() => {
          sfx.click()
          if (run.revisit.type === 'market') setStop({ shop: run.revisit.shop })
          go(run.revisit.type)
        }}
      />
    )
  } else if (screen === 'battle' && combat) {
    content = <Battle key={combat.kind + run.path.length} run={run} combat={combat} setCombat={setCombat} fast={profile.fastMode} onWin={onWin} onLose={onLose} />
  } else if (screen === 'reward' && stop?.rewards) {
    content = (
      <RewardScreen
        run={run}
        rewards={stop.rewards}
        kind={stop.kind}
        onTakeCard={(id) => setRun((r) => addCard(r, id))}
        onTakeGear={(id) => setRun((r) => addGear(r, id))}
        onDone={() => go('map')}
      />
    )
  } else if (screen === 'safe') {
    content = (
      <SafeHouse
        run={run}
        onRest={(n) => setRun((r) => heal(r, n))}
        onUpgrade={(uid) => setRun((r) => upgradeCard(r, uid))}
        onCleanJunk={() => setRun((r) => removeAllJunk(r))}
        initialDone={run.revisit?.type === 'safe' ? run.revisit.done : null}
        onLeave={(done) => {
          setRun((r) => ({ ...r, revisit: { id: r.path[r.path.length - 1], type: 'safe', done } }))
          go('map')
        }}
      />
    )
  } else if (screen === 'market' && stop?.shop) {
    const shop = stop.shop
    content = (
      <BlackMarket
        run={run}
        shop={shop}
        onBuyCard={(i) => {
          const item = shop.cards[i]
          setRun((r) => addCard({ ...r, cash: r.cash - item.price }, item.id))
          setStop({ shop: { ...shop, cards: shop.cards.map((c, j) => (j === i ? { ...c, sold: true } : c)) } })
        }}
        onBuyGear={(i) => {
          const item = shop.gear[i]
          setRun((r) => addGear({ ...r, cash: r.cash - item.price }, item.id))
          setStop({ shop: { ...shop, gear: shop.gear.map((g, j) => (j === i ? { ...g, sold: true } : g)) } })
        }}
        onRemove={(uid, price) => {
          setRun((r) => removeCard({ ...r, cash: r.cash - price, removeCost: r.removeCost + 25 }, uid))
          setStop({ shop: { ...shop, removeUsed: true } })
        }}
        onCleanJunk={(uid, price) => setRun((r) => removeCard({ ...r, cash: r.cash - price }, uid))}
        onHeal={(price) => {
          setRun((r) => heal({ ...r, cash: r.cash - price }, 20))
          setStop({ shop: { ...shop, healUsed: true } })
        }}
        onLeave={() => {
          setRun((r) => ({ ...r, revisit: { id: r.path[r.path.length - 1], type: 'market', shop } }))
          go('map')
        }}
      />
    )
  } else if (screen === 'event' && stop?.event) {
    content = (
      <EventScreen
        run={run}
        event={stop.event}
        result={stop.result}
        needsRemove={stop.needsRemove}
        onChoose={(choice) => {
          sfx.click()
          const res = applyOps(run, choice.ops)
          const text = res.won === null ? choice.result : res.won ? choice.win : choice.lose
          if (res.won !== null) (res.won ? sfx.cash : sfx.debuff)()
          setRun(res.run)
          const outcome = res.won !== null ? (res.won ? 'win' : 'lose') : `c${stop.event.choices.indexOf(choice) + 1}`
          setStop({ ...stop, result: { text, notes: res.notes, items: res.items, fight: res.fight, outcome }, needsRemove: res.remove })
        }}
        onRemovePick={(uid) => {
          const gone = run.deck.find((c) => c.uid === uid)
          setRun((r) => removeCard(r, uid))
          setStop({ ...stop, needsRemove: false, result: { ...stop.result, notes: [...stop.result.notes, 'Card removed'], items: [...(stop.result.items || []), { kind: 'removed', id: gone?.id, up: gone?.up }] } })
        }}
        onLeave={() => {
          const f = stop.result?.fight
          if (f) startFight(run, f.tier, f.bonus)
          else go('map')
        }}
      />
    )
  } else if (screen === 'actclear' && run) {
    const ch = CHARACTERS[run.character]
    content = (
      <section className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-10 text-center">
        <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring' }}>
          <Icon name="Crown" className="mb-4 size-24 text-gold" />
        </motion.div>
        {(run.act || 1) === 1 ? (
          <>
            <ScreenTitle
              kicker={`Heat ${run.heat} cleared`}
              title="The Kingpin is done"
              sub={`${ch.name} took the block. But the Kingpin's money came in through the waterfront, and somebody down there is still running it.`}
            />
            <p className="panel w-full p-4 text-left text-sm">
              <b className="text-gold">Act 2: The Docks.</b> Keep your deck, gear and cash, and heal half your max HP right now. 10 floors of tougher rivals, then the Harbormaster. The win already counts, even if the Docks take you out.
            </p>
          </>
        ) : (
          <>
            <ScreenTitle
              kicker="The Docks are yours"
              title="The Harbormaster sinks"
              sub={`In his safe: shipping manifests. Every container was signed off by the same man. Councilman Victor Crane built the Kingpin, owned the Docks, and runs it all from the top of Crane Tower.`}
            />
            <p className="panel w-full p-4 text-left text-sm">
              <b className="text-gold">Act 3: The Tower.</b> Heal half your max HP and climb 8 floors, garage to penthouse. In the Tower you build <b>Evidence</b> every turn: at 5, your next attack card deals double damage.
            </p>
          </>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <button data-choice={1} data-continue className="btn-primary relative font-display text-xl tracking-wider uppercase" onClick={() => (sfx.click(), setRun((r) => startNextAct(r)), go('map'))}>
            <KeyBadge n={1} />
            <Icon name="Play" /> Continue to {(run.act || 1) === 1 ? 'the Docks' : 'the Tower'}
          </button>
          <button data-choice={2} className="btn-ghost relative" onClick={() => go('victory')}>
            <KeyBadge n={2} />
            Cash out and end the run
          </button>
        </div>
      </section>
    )
  } else if ((screen === 'victory' || screen === 'defeat') && run) {
    const won = screen === 'victory'
    const ch = CHARACTERS[run.character]
    content = (
      <section className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 py-10 text-center">
        <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring' }}>
          <span className={`relative mb-4 flex size-28 items-center justify-center rounded-full border-4 bg-night ${won ? 'border-gold text-gold' : 'border-blood text-blood'}`}>
            <span className={`flex size-full items-center justify-center overflow-hidden rounded-full ${won ? '' : 'grayscale'}`}>
              <ArtOrIcon art={ch.art} icon={won ? 'Crown' : 'Skull'} className="size-16" />
            </span>
            <span className={`absolute -right-2 -bottom-2 flex size-10 items-center justify-center rounded-full border-2 bg-night ${won ? 'border-gold' : 'border-blood'}`}>
              <Icon name={won ? 'Crown' : 'Skull'} className="size-6" />
            </span>
          </span>
        </motion.div>
        <ScreenTitle
          kicker={won ? `Heat ${run.heat} cleared` : `${run.actCleared ? `Kingpin beaten · ${(run.act || 1) === 3 ? 'Tower' : 'Docks'} floor` : 'Floor'} ${run.floor + 1}`}
          title={won ? ({ 2: 'Owner of the waterfront', 3: 'The concrete answers to you' }[run.act || 1] || 'King of the city') : 'Taken out'}
          tone={won ? 'gold' : 'blood'}
          sub={
            won
              ? (run.act || 1) === 3
                ? `Councilman Crane goes through his own penthouse window into a wall of camera flashes. Your evidence is on every channel by sunrise. ${ch.name} watches the city wake up from the Tower roof.`
                : (run.act || 1) === 2
                  ? `${ch.name} sank the Harbormaster. Every container that comes into this city pays you first.`
                  : `${ch.name} took down the Kingpin. The whole city knows your name now.`
              : run.actCleared
                ? `${ch.name} took the Kingpin's crown, but ${(run.act || 1) === 3 ? 'the Tower' : 'the Docks'} took ${ch.name} down. The win still counts.`
                : `${ch.name} went down on the turf. The streets don't forget, and neither do you.`
          }
        />
        <dl className="panel grid w-full grid-cols-3 gap-2 p-4">
          <div>
            <dt className="text-xs tracking-widest text-smoke uppercase">Fights</dt>
            <dd className="font-display text-3xl">{run.stats.fights}</dd>
          </div>
          <div>
            <dt className="text-xs tracking-widest text-smoke uppercase">Elites</dt>
            <dd className="font-display text-3xl text-blood">{run.stats.elites}</dd>
          </div>
          <div>
            <dt className="text-xs tracking-widest text-smoke uppercase">Earned</dt>
            <dd className="font-display text-3xl">
              <Cash amount={run.stats.cashEarned} />
            </dd>
          </div>
        </dl>
        {(won || run.actCleared) && run.heat < MAX_HEAT && <p className="mt-4 font-semibold text-blood">Heat {run.heat + 1} unlocked.</p>}
        <div className="mt-8 flex gap-3">
          <button className="btn-primary font-display text-xl tracking-wider uppercase" onClick={() => (setRun(null), go('select'))}>
            Run it back
          </button>
          <button className="btn-ghost" onClick={quitToTitle}>
            Title
          </button>
        </div>
      </section>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex h-dvh flex-col overflow-hidden pt-[env(safe-area-inset-top)]">
        <Backdrop {...backdropFiles(screen, run?.act, stop?.event?.id)} />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-gold focus:px-3 focus:py-2 focus:text-asphalt">
          Skip to game
        </a>
        {inRun ? (
          <Hud run={run} hp={hp} maxHp={combat ? combat.player.maxHp : run.maxHp} cash={cash} profile={profile} onCodex={() => setCodex(true)} onQuit={quitToTitle} {...toggles} />
        ) : (
          <div className="absolute top-2 right-2 z-30 flex gap-1.5">
            <SoundToggles profile={profile} {...toggles} />
          </div>
        )}
        <main id="main" className="relative z-10 flex min-h-0 flex-1 flex-col">
          <AnimatePresence mode="wait">
            <motion.div
              key={screen}
              className={`flex min-h-0 flex-1 flex-col ${screen === 'battle' || screen === 'map' || screen === 'select' ? '' : 'overflow-y-auto overscroll-contain'}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              {content}
            </motion.div>
          </AnimatePresence>
        </main>
        <CardDetailsHost />
        <Tutorial open={tutorial} onClose={closeTutorial} />
        <Codex
          open={codex}
          onClose={() => setCodex(false)}
          run={inRun ? run : null}
          profile={profile}
          settings={
            <section>
              <h3 className="mb-1 font-display text-xl tracking-wide text-gold uppercase">Settings</h3>
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-5 accent-amber-400" checked={profile.fastMode} onChange={(e) => patchProfile({ fastMode: e.target.checked })} />
                Fast enemy turns
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-5 accent-amber-400" checked={profile.fullscreen !== false} onChange={(e) => patchProfile({ fullscreen: e.target.checked })} />
                Go fullscreen when a run starts
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <span className="shrink-0">Volume</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  className="w-full max-w-60 accent-amber-400"
                  value={Math.round((profile.volume ?? 0.8) * 100)}
                  onChange={(e) => patchProfile({ volume: Number(e.target.value) / 100 })}
                  aria-label="Volume"
                />
                <span className="w-10 text-right tabular-nums text-smoke">{Math.round((profile.volume ?? 0.8) * 100)}%</span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input type="checkbox" className="size-5 accent-amber-400" checked={profile.keyHints === true} onChange={(e) => patchProfile({ keyHints: e.target.checked })} />
                Show keyboard hints under menus
              </label>
              <button className="btn-ghost mt-1" onClick={() => (setCodex(false), setTutorial(true))}>
                <Icon name="BookOpen" /> Show the fight tutorial
              </button>
              <a className="btn-ghost mt-1" href={feedbackLink(screen)} target="_blank" rel="noopener noreferrer">
                <Icon name="MessageSquareWarning" /> Send feedback (something broke?)
              </a>
              <p className="mt-2 text-smoke">Animations also calm down automatically if your device has Reduce Motion turned on.</p>
            </section>
          }
        />
      </div>
    </MotionConfig>
  )
}
