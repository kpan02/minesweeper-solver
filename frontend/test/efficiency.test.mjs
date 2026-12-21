import test from 'node:test'
import assert from 'node:assert/strict'
import { analyse, continueChord } from '../src/efficiency/analyse.js'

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

const risky = board => analyse(board, false, true)

test('Risky takes a profitable guaranteed chord before gambling', async () => {
  const { tiles, survival } = await risky(position(['.....', '1F...', '.....'], 4))
  assert.equal(survival, 1)
  assert.equal(tiles[5].hint, 'chord')
  assert.equal(tiles[6].hint, null)
  assert.ok(!tiles.some(t => t.hint?.startsWith('risk-')))
})

test('Risky can fish for a 1 while a safe click exists without changing Efficiency', async () => {
  const board = position(['....1', '..1..', '....1', '..F..'], 3)
  const original = structuredClone(board)
  const { tiles, survival } = await risky(board)
  assert.equal(tiles[11].hint, 'risk-clear')
  assert.match(tiles[11].tooltip, /Fish for a 1.*91\.7% survival/)
  assert.ok(Math.abs(survival - 11 / 12) < 1e-7)
  assert.equal(tiles[13].hint, 'safe')
  assert.equal((await analyse(board)).tiles[13].hint, 'clear')
  assert.deepEqual(board, original)
})

test('Risky can hunt an opening and labels forced guesses as gambles too', async () => {
  const hunt = await risky(position(['.1...', '.....', '..2..', '..2.1'], 4))
  assert.equal(hunt.tiles[2].hint, 'risk-clear')
  assert.match(hunt.tiles[2].tooltip, /opening/)
  const forced = await risky(position(['.1.'], 1))
  assert.equal(forced.survival, 0.5)
  assert.equal(forced.tiles.filter(t => t.hint === 'risk-clear').length, 1)
  assert.ok(!forced.tiles.some(t => t.hint === 'risk-flag' || t.hint === 'clear'))
})

test('guess-chord uses joint odds and keeps its warning through live flag updates', async () => {
  const rows = ['.....', '1...1', '1.2.1', '1...1', '.....', '.....', '.....', '.....']
  const result = position(rows, 3)
  const analysis = await risky(result)
  // Each flag is right in 21/25 layouts, but only 17/25 have both correct.
  assert.equal(analysis.survival, 17 / 25)
  assert.equal(analysis.tiles[12].hint, 'risk-chord')
  for (const i of [11, 13]) {
    assert.equal(analysis.tiles[i].hint, 'risk-flag')
    assert.ok(Math.abs(analysis.tiles[i].safety - 4 / 25) < 1e-7)
    assert.match(analysis.tiles[i].tooltip, /68\.0% survival/)
  }
  rows[2] = '1F2.1'
  const partial = position(rows, 3)
  const next = continueChord({ result, analysis }, partial)
  assert.equal(next.tiles[11].hint, null)
  assert.equal(next.tiles[13].hint, 'risk-flag')
  rows[2] = '1F2F1'
  const pending = continueChord({ result: partial, analysis: next }, position(rows, 3))
  assert.equal(pending.tiles[12].hint, 'risk-chord')
  assert.match(pending.message, /Gamble: 68\.0% survival/)
  rows[1] = '11111'
  assert.equal(continueChord({ result, analysis }, position(rows, 3)), null)
})

test('Risky does not assume a low-confidence flag or fabricate grid-only odds', async () => {
  const uncertain = await risky(position(['.....', '..1..', '.....'], 2))
  assert.ok(!uncertain.tiles.some(t => t.hint === 'risk-flag'))
  const grid = position(['1F', '..'], null)
  grid.cells[1][0].hint = 'safe'
  assert.deepEqual(await risky(grid), await analyse(grid))
})

// Only the visible rows from the replay snapshots go into the solver.
function expert(rows) {
  return position(Array.from({ length: 16 }, (_, y) => (rows[y] ?? '').padEnd(30, '.')), 99)
}

test('Risky continues a corner flood but does not restart the opening midgame', async () => {
  const rows = { 0: '01', 1: '01', 2: '13' }
  const opening = await risky(expert(rows))
  assert.equal(opening.tiles[29].hint, 'risk-clear')
  assert.match(opening.tiles[29].tooltip, /Four-corner opening.*survival/)
  assert.ok(opening.survival < 1)
  const later = await risky(expert({ ...rows, 9: '..............1' }))
  assert.ok(!later.tiles.some(t => t.tooltip?.includes('Four-corner opening')))
})

test('Lazy 4582904554: keep a break-even chord that sets up flag reuse', async () => {
  const rows = {
    0: '01...........................1',
    1: '01',
    2: '13',
    15: '1............................1',
  }
  const board = expert(rows)
  const first = await risky(board)
  assert.equal(first.survival, 1)
  assert.equal(first.tiles[32].hint, 'flag')
  assert.equal(first.tiles[31].hint, 'chord')
  assert.deepEqual(first.tiles.map(t => t.hint), (await analyse(board)).tiles.map(t => t.hint))
  const second = await risky(expert({ ...rows, 0: '011..........................1', 1: '01F', 2: '134' }))
  assert.equal(second.tiles[2].hint, 'chord')
  assert.equal(second.tiles[32].hint, null)
})

test('haru. 5296589456: choose the reusable 50/50 flag and re-evaluate after the chord', async () => {
  const rows = {
    0: '1............................2',
    14: '1111........................21',
    15: '0001........................10',
  }
  const first = await risky(expert(rows))
  assert.equal(first.survival, 0.5)
  assert.equal(first.tiles[424].hint, 'risk-flag')
  assert.equal(first.tiles[423].hint, 'risk-chord')
  assert.match(first.message, /50\.0% survival/)
  const second = await risky(expert({
    ...rows,
    13: '..223',
    14: '1111F.......................21',
    15: '00011.......................10',
  }))
  assert.equal(second.survival, 1)
  assert.equal(second.tiles[454].hint, 'chord')
})

test('SilentSlendy 4812073712: seek a flood covering three known rim cells', async () => {
  const board = expert({
    0: '1............................1',
    13: '22',
    14: '01',
    15: '01...........................1',
  })
  const { tiles } = await risky(board)
  assert.equal(tiles[393].hint, 'risk-clear')
  assert.match(tiles[393].tooltip, /Seek an opening.*79\.6% survival/)
  assert.equal((await analyse(board)).tiles[392].hint, 'clear')
})
