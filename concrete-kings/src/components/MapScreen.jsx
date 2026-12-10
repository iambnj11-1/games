import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import Icon from './Icon.jsx'
import { KeyBadge } from './ui.jsx'
import { ACTS, NODE_TYPES, floorsFor } from '../game/map.js'
import { reachableNodes } from '../game/run.js'

const NODE_STYLE = {
  fight: 'border-smoke text-chalk bg-slab',
  elite: 'border-blood text-blood bg-blood-deep/40',
  event: 'border-power text-power bg-power-deep/30',
  safe: 'border-cash text-cash bg-cash-deep/30',
  market: 'border-gold text-gold bg-gold-deep/30',
  boss: 'border-gold text-gold bg-gradient-to-b from-gold-deep to-blood-deep',
}

const ROW_H = 92

export default function MapScreen({ run, onPick, onRevisit }) {
  const reachable = reachableNodes(run)
  const reachableIds = new Set(reachable.map((n) => n.id))
  // Number keys pick a path, left to right
  const keyOf = new Map([...reachable].sort((a, b) => a.x - b.x).map((n, i) => [n.id, i + 1]))
  const visited = new Set(run.path)
  const scrollRef = useRef(null)
  const reduce = useReducedMotion()
  const act = ACTS[run.act || 1]
  const height = floorsFor(run.act || 1) * ROW_H + 40

  // Scroll so your current spot is in view
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const id = requestAnimationFrame(() => {
      const y = height - (run.floor + 2) * ROW_H - el.clientHeight / 2
      el.scrollTo({ top: Math.max(0, y), behavior: 'auto' })
    })
    return () => cancelAnimationFrame(id)
  }, [run.floor, height])

  const yOf = (floor) => height - 64 - floor * ROW_H
  const { floors } = run.map

  return (
    <section className="flex min-h-0 flex-1 flex-col items-center" aria-label="Turf map">
      <div className="w-full max-w-3xl px-4 pt-3 text-center">
        <h1 className="font-display text-3xl tracking-wide text-gold uppercase neon-gold">{act.name}</h1>
        <p className="text-sm text-smoke">
          {run.floor < 0 ? 'Pick where to start. ' : 'Pick your next stop. '}
          {act.blurb}
        </p>
        <ul className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-smoke" aria-label="Map legend">
          {Object.entries(NODE_TYPES).map(([k, t]) => (
            <li key={k} className="flex items-center gap-1">
              <span className={`flex size-5 items-center justify-center rounded-full border ${NODE_STYLE[k]}`}>
                <Icon name={t.icon} className="size-3" />
              </span>
              {k === 'boss' ? act.boss : t.label}
            </li>
          ))}
        </ul>
        {run.revisit && run.revisit.id === run.path[run.path.length - 1] && (
          <button data-choice={reachable.length + 1} className="btn-ghost relative mt-2 min-h-9 text-sm" onClick={onRevisit}>
            <KeyBadge n={reachable.length + 1} />
            <Icon name={run.revisit.type === 'market' ? 'Store' : 'House'} className="size-4" /> Back to the {run.revisit.type === 'market' ? 'Black Market' : 'Safe House'}
          </button>
        )}
      </div>

      <div ref={scrollRef} className="scrollbar-thin relative mt-2 w-full max-w-3xl flex-1 overflow-y-auto px-2">
        <div className="relative mx-auto w-full max-w-xl" style={{ height }}>
          {/* Street grid lines */}
          <svg className="absolute inset-0 h-full w-full" aria-hidden>
            {floors.slice(0, -1).map((row) =>
              row.map((node) =>
                node.next.map((ni) => {
                  const to = floors[node.floor + 1][ni]
                  const walked = visited.has(node.id) && visited.has(to.id)
                  const open = run.floor === node.floor && run.path[run.path.length - 1] === node.id
                  return (
                    <line
                      key={`${node.id}-${to.id}`}
                      x1={`${node.x}%`}
                      y1={yOf(node.floor)}
                      x2={`${to.x}%`}
                      y2={yOf(to.floor)}
                      stroke={walked ? '#fbbf24' : open ? '#e9eaee' : '#3a4050'}
                      strokeWidth={walked ? 4 : open ? 3 : 2}
                      strokeDasharray={walked || open ? '0' : '6 6'}
                      strokeLinecap="round"
                      opacity={walked || open ? 1 : 0.7}
                    />
                  )
                }),
              ),
            )}
          </svg>

          {floors.map((row) =>
            row.map((node) => {
              const t = node.type === 'boss' ? { ...NODE_TYPES.boss, label: act.boss } : NODE_TYPES[node.type]
              const canGo = reachableIds.has(node.id)
              const isHere = run.path[run.path.length - 1] === node.id
              const wasHere = visited.has(node.id)
              const big = node.type === 'boss'
              return (
                <div key={node.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${node.x}%`, top: yOf(node.floor) }}>
                <motion.button
                  type="button"
                  disabled={!canGo}
                  data-choice={canGo ? keyOf.get(node.id) : undefined}
                  onClick={() => onPick(node)}
                  aria-label={`${t.label}, floor ${node.floor + 1}${isHere ? ', you are here' : wasHere ? ', visited' : canGo ? ', available' : ''}`}
                  className={`relative flex items-center justify-center rounded-full border-2 shadow-lg transition-[filter,opacity] disabled:cursor-default ${
                    NODE_STYLE[node.type]
                  } ${big ? 'size-20' : 'size-12'} ${canGo ? 'ring-4 ring-gold/70 ring-offset-2 ring-offset-asphalt' : ''} ${
                    !canGo && !wasHere ? 'opacity-45 saturate-50' : ''
                  } ${isHere ? 'ring-4 ring-chalk' : ''}`}
                  animate={canGo && !reduce ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                  transition={canGo ? { repeat: Infinity, duration: 1.4 } : {}}
                  whileHover={canGo ? { scale: 1.2 } : {}}
                >
                  <Icon name={wasHere && !isHere ? 'Check' : t.icon} className={big ? 'size-10' : 'size-6'} />
                  {canGo && <KeyBadge n={keyOf.get(node.id)} />}
                  {isHere && (
                    <span className="absolute -top-3 -right-3 flex size-6 items-center justify-center rounded-full bg-chalk text-asphalt">
                      <Icon name="MapPin" className="size-4" />
                    </span>
                  )}
                  {canGo && (
                    <span className="absolute top-full mt-1 rounded bg-black/80 px-1.5 text-[11px] font-bold whitespace-nowrap text-chalk">{t.short}</span>
                  )}
                </motion.button>
                </div>
              )
            }),
          )}
        </div>
      </div>
    </section>
  )
}
