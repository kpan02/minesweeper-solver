import test from 'node:test'
import assert from 'node:assert/strict'
import { analyse } from '../src/efficiency/analyse.js'

function position(rows, total_mines) {
  const cells = rows.map((row, y) => Array.from(row, (symbol, x) => {
    if (symbol === 'F') return { x, y, state: 'flag' }
    if (symbol === '.') return { x, y, state: 'closed', hint: null }
    return { x, y, state: 'number', value: Number(symbol) }
  }))
  return { cells, width: rows[0].length, height: rows.length, total_mines }
}

test('flag only for the chosen chord, without modifying standard hints', async () => {
  const board = position(['111', '...'], 1)
  board.cells[1][1].hint = 'mine'
  const original = structuredClone(board)
  const { tiles } = await analyse(board)
  assert.deepEqual(tiles.map(t => t.hint), [null, 'chord', null, 'safe', 'flag', 'safe'])
  assert.deepEqual(board, original)
})

test('existing flags count toward the chord and are never recommended again', async () => {
  const { tiles } = await analyse(position(['111', '.F.'], 1))
  assert.deepEqual(tiles.map(t => t.hint), [null, 'chord', null, 'safe', null, 'safe'])
})

test('unprofitable flags remain small mine markers', async () => {
  const { tiles } = await analyse(position(['121', '...'], 2))
  assert.deepEqual(tiles.map(t => t.hint), [null, null, null, 'mine', 'clear', 'mine'])
})

test('lookahead ranks safe clicks and the zero overlay does not change the choice', async () => {
  const board = position(['....', '.1..', '....'], 1)
  const normal = await analyse(board)
  const zeros = await analyse(board, true)
  assert.equal(normal.tiles.findIndex(t => t.hint === 'clear'), 7)
  assert.deepEqual(zeros.tiles.map(t => t.hint), normal.tiles.map(t => t.hint))
  assert.equal(zeros.tiles[7].zero, 5 / 8)
  assert.equal(zeros.tiles[0].safety, 7 / 8)
})

test('a forced 50/50 is a guess, not a safe click', async () => {
  const { tiles } = await analyse(position(['.1.'], 1))
  assert.deepEqual(tiles.map(t => t.hint), ['dead-guess', null, 'dead'])
  assert.equal(tiles[0].safety, 0.5)
})

test('grid-only snapshots use verified hints and do not invent probabilities', async () => {
  const board = position(['1F', '..'], null)
  board.cells[1][0].hint = 'safe'
  const partial = await analyse(board)
  assert.equal(partial.tiles[2].hint, 'clear')
  assert.ok(partial.tiles.every(tile => tile.safety == null))
  board.cells[1][1].hint = 'safe'
  const complete = await analyse(board)
  assert.equal(complete.tiles[0].hint, 'chord')
  assert.match(complete.message, /mine counter/)
})
