// Saves progress in the browser (localStorage). Everything is wrapped in
// try/catch because private browsing modes can block storage.

const PROFILE_KEY = 'ck.profile.v1'
const RUN_KEY = 'ck.run.v1'

const DEFAULT_PROFILE = {
  maxHeat: 0, // highest Heat level unlocked
  runs: 0,
  wins: 0,
  bestHeatCleared: -1,
  totalCash: 0,
  muted: false,
  music: true,
  fastMode: false,
  fullscreen: true,
}

function read(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or blocked. The game still works, it just won't remember.
  }
}

export function loadProfile() {
  return { ...DEFAULT_PROFILE, ...(read(PROFILE_KEY) || {}) }
}

export function saveProfile(profile) {
  write(PROFILE_KEY, profile)
}

/** The raw saved run. Pass it through migrateRun() before using it. */
export function loadRun() {
  return read(RUN_KEY)
}

export function saveRun(run) {
  write(RUN_KEY, run)
}

export function clearRun() {
  write(RUN_KEY, null)
}

// ---------------------------------------------------------------- run history

const HISTORY_KEY = 'ck.history.v1'
const HISTORY_MAX = 50

/** Finished runs, newest first. */
export function loadHistory() {
  const h = read(HISTORY_KEY)
  return Array.isArray(h) ? h : []
}

/** Save a finished run. Keeps the newest 50. */
export function addHistory(entry) {
  const h = [entry, ...loadHistory()].slice(0, HISTORY_MAX)
  write(HISTORY_KEY, h)
  return h
}

/** Turn a finished run into a small history entry. */
export function historyEntry(run, won, wonFinal = won) {
  return {
    date: new Date().toISOString(),
    character: run.character,
    heat: run.heat,
    won,
    act: run.act || 1,
    beatFinal: wonFinal,
    floor: run.floor + 1,
    fights: run.stats.fights,
    elites: run.stats.elites,
    cashEarned: run.stats.cashEarned,
    maxHp: run.maxHp,
    deck: run.deck.map((c) => ({ id: c.id, up: !!c.up })),
    gear: [...run.gear],
    killedBy: wonFinal ? null : run.killedBy || null,
  }
}
