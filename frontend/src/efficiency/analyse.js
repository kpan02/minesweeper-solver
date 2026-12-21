import {
  ACTION_CHORD, ACTION_FLAG, Board, message, PLAY_STYLE_EFFICIENCY, solver,
} from './vendor.js'
import { chooseRiskyMove } from './risky.js'

// Only the imported position is input to the analyser. Passing the standard
// solver's deductions as flags would change the cost of every chord.
export async function analyse(result, calculateZeros = false, risky = false) {
  const { width, height, total_mines: mines, cells } = result
  if (mines == null) return withoutCounter(result)
  const board = new Board(1, width, height, mines, '', 'safe')
  for (const cell of cells.flat()) {
    const tile = board.getTileXY(cell.x, cell.y)
    if (cell.state === 'number') tile.setValue(cell.value)
    if (cell.state === 'flag') {
      tile.toggleFlag()
      board.bombs_left--
    }
  }

  await solver() // Register the engine's solution-counting helpers.
  board.resetForAnalysis(true, true)
  if (!solver.countSolutions(board).finalSolutionsCount) throw Error('Invalid position')
  await solver(board, {
    playStyle: PLAY_STYLE_EFFICIENCY, fullProbability: true,
    fullBFDA: true, hardcore: false, calculateZeros, verbose: false,
  })

  const tiles = board.tiles.map(tile => ({
    hint: null,
    tooltip: `${tile.asText()} ${tile.getHintText()}`.trim(),
    safety: tile.getHasHint() && tile.isCovered() && !tile.isFlagged()
      ? tile.probability : null,
    zero: tile.zeroProbability,
  }))
  for (const tile of board.safeTiles) tiles[tile.index].hint = 'safe'
  for (const tile of board.unflaggedMines) tiles[tile.index].hint = 'mine'
  for (const tile of board.considered) tiles[tile.index].hint = 'considered'
  for (const tile of board.deadTiles) tiles[tile.index].hint = 'dead'
  if (risky) {
    const move = chooseRiskyMove(board)
    if (move) return highlight(tiles, move)
    // No click-saving setup: keep the engine's win-oriented forced guess.
    const guess = board.nextMoves[0]
    if (guess && guess.prob > 0 && guess.prob < 1) {
      return highlight(tiles, { target: board.getTileXY(guess.x, guess.y), survival: guess.prob })
    }
  }
  for (const [i, move] of board.nextMoves.entries()) {
    const tile = tiles[move.y * width + move.x]
    if (move.action === ACTION_CHORD) tile.hint = 'chord'
    else if (move.action === ACTION_FLAG || move.prob === 0) tile.hint = 'flag'
    else if (move.prob === 1) tile.hint = 'clear'
    else if (i === 0) tile.hint = move.dead ? 'dead-guess' : 'guess'
    else tile.hint = 'alternative'
  }
  return { tiles, message }
}

function highlight(tiles, { target, flags, survival, value, corner }) {
  const gamble = survival < 1
  const action = flags ? 'chord' : 'clear'
  const tile = tiles[target.index]
  tile.hint = gamble ? `risk-${action}` : action
  const percent = survival > 0.9995 ? '>99.9' : (survival * 100).toFixed(1)
  const warning = gamble ? `Gamble: ${percent}% survival` : ''
  if (gamble) {
    const reason = flags ? 'Guess-chord' : corner ? 'Four-corner opening' : value === 0 ? 'Seek an opening'
      : value ? `Fish for a ${value}` : 'Forced guess'
    tile.tooltip += `\n${reason}. ${warning}`
  }
  for (const flag of flags ?? []) {
    const mark = tiles[flag.index]
    if (flag.isSolverFoundBomb()) mark.hint = 'flag'
    else {
      mark.hint = 'risk-flag'
      mark.tooltip += `\nUnproven flag. ${warning} for the entire chord`
    }
  }
  return { tiles, message: warning, survival }
}

// Live sync can send a snapshot between placing a speculative flag and
// chording. Don't reinterpret that flag as proof the chord is safe.
export function continueChord(previous, result) {
  if (!previous?.analysis?.tiles.some(t => t.hint === 'risk-chord')) return null
  const { result: before, analysis } = previous
  if (before.width !== result.width || before.height !== result.height ||
      before.total_mines !== result.total_mines) return null
  const tiles = analysis.tiles.slice()
  for (const cell of result.cells.flat()) {
    const old = before.cells[cell.y][cell.x]
    if (cell.state === old.state && cell.value === old.value) continue
    const i = cell.y * result.width + cell.x
    if (cell.state !== 'flag' || !['flag', 'risk-flag'].includes(tiles[i].hint)) return null
    tiles[i] = { hint: null }
  }
  return { ...analysis, tiles }
}

// A grid-only paste has no global mine budget. Rank guaranteed moves by
// immediate clicks saved, without inventing probabilities for unknown cells.
function withoutCounter({ cells, width }) {
  const flat = cells.flat()
  const tiles = flat.map(cell => ({ hint: cell.hint }))
  let best = null
  let saved = 0
  for (const clue of flat) {
    if (clue.state !== 'number' || !clue.value) continue
    const adjacent = []
    for (let y = clue.y - 1; y <= clue.y + 1; y++) {
      for (let x = clue.x - 1; x <= clue.x + 1; x++) {
        const cell = cells[y]?.[x]
        if (cell?.state === 'closed') adjacent.push(cell)
      }
    }
    if (adjacent.some(cell => !cell.hint)) continue
    const flags = adjacent.filter(cell => cell.hint === 'mine')
    const gain = adjacent.length - flags.length - (flags.length + 1)
    if (gain > saved) {
      best = { clue, flags }
      saved = gain
    }
  }
  if (best) {
    for (const flag of best.flags) tiles[flag.y * width + flag.x].hint = 'flag'
    tiles[best.clue.y * width + best.clue.x].hint = 'chord'
  } else {
    const first = tiles.find(tile => tile.hint === 'safe')
    if (first) first.hint = 'clear'
  }
  return { tiles, message: 'Include the mine counter for full efficiency analysis.' }
}
