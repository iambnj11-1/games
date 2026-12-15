// Every game the TableRoom (worker/table.js) can host, by the key used in /api/table/new?game=KEY.
// The online/ page games come from online/rules.js. Games played inside their own page add
// their rules here (Dominoes: one key per mode and target, like dom-fives-150; Blackjack; Hold'em; Spades as spades-team or spades-vs; Mini golf).
import { GAMES as BOARD } from '../online/rules.js'
import { MODES as DOM_MODES, tableGame as domTable } from '../dominoes/rules.js'
import { tableGame as blackjack } from '../blackjack/rules.js'
import { tableGame as holdem } from '../holdem/rules.js'
import { tableGame as spades } from '../spades/rules.js'
import { tableGame as golf } from '../mini-golf/rules.js'

export { sameMove } from '../online/rules.js'
export const GAMES = { ...BOARD, blackjack, holdem, 'spades-team': spades('team'), 'spades-vs': spades('vs'), golf }
for (const [mode, m] of Object.entries(DOM_MODES)) for (const t of m.targets) GAMES[`dom-${mode}-${t}`] = domTable(mode, t)
