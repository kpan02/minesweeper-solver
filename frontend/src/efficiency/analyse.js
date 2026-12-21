import {
  ACTION_CHORD, ACTION_FLAG, Board, message, PLAY_STYLE_EFFICIENCY, solver,
} from './vendor.js'

// Only the imported position is input to the analyser. Passing the standard
// solver's deductions as flags would change the cost of every chord.
export async function analyse(result, calculateZeros = false) {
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
