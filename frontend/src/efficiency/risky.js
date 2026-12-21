import { ACTION_CHORD, solver } from './vendor.js'

// Progress is observable even on the first snapshot of a game. It isn't a
// score estimate: the board doesn't tell us how many clicks were spent.
function policy(board) {
  const size = board.tiles.length
  const progress = board.tiles.filter(t => !t.isCovered()).length / (size - board.num_bombs)
  const scale = size <= 81 ? 0.5 : size <= 256 ? 0.75 : 1
  return {
    progress,
    minSurvival: 0.5 + scale * (0.25 + 0.16 * progress),
    // A crowded frontier offers more chances to revisit a gamble safely.
    margin: 0.2 + scale * progress * 0.6 + Math.min(1, Math.max(0, board.safeTiles.length - 6) / 10),
    lossCost: 0.8 + scale * progress * 3,
  }
}

// Only continue an opening consistent with corner clicks and their floods.
// Never redirect a midgame import to a distant, untouched corner.
function openingCorner(board, minSurvival) {
  const { width, height, tiles } = board
  if (Math.min(width, height) < 9 || tiles.some(t => t.isFlagged())) return
  const corners = [tiles[0], tiles[width - 1], tiles[tiles.length - width], tiles.at(-1)]
  const candidates = corners.filter(t => t.isCovered() && !t.isOnEdge()
    && !t.isSolverFoundBomb() && t.probability >= minSurvival)
  if (!candidates.length) return
  const opened = new Set(corners.filter(t => !t.isCovered()))
  for (const tile of opened) {
    if (tile.getValue() === 0) {
      for (const t of board.getAdjacent(tile)) if (!t.isCovered()) opened.add(t)
    }
  }
  if (tiles.some(t => !t.isCovered() && !opened.has(t))) return
  const target = candidates[0]
  return { target, survival: target.probability, corner: true }
}

// Condition on the entire set being safe. Multiplying individual probabilities
// would be wrong even for two squares sharing a simple 1 clue.
function jointSafety(board) {
  const total = solver.countSolutions(board).finalSolutionsCount
  const cache = new Map()
  return cells => {
    const unknown = [...new Set(cells)].filter(t => t.probability < 1)
    if (!unknown.length) return 1
    if (unknown.length === 1) return unknown[0].probability
    // Unconstrained squares are interchangeable under the global mine count.
    const edge = unknown.filter(t => t.isOnEdge()).map(t => t.index)
    const key = `${unknown.length}:${edge.sort().join(',')}`
    if (!cache.has(key)) {
      const count = solver.countSolutions(board, unknown).finalSolutionsCount
      cache.set(key, Number(count * 100000000n / total) / 100000000)
    }
    return cache.get(key)
  }
}

// At >=50% joint survival all >50% mines must be flagged and all <50%
// mines must be cleared. Only exact ties can produce multiple flag sets.
function* flagSets(ties, needed, flags) {
  if (!needed) {
    yield flags
    return
  }
  for (let i = 0; i <= ties.length - needed; i++) {
    yield* flagSets(ties.slice(i + 1), needed - 1, [...flags, ties[i]])
  }
}

function* chords(board) {
  for (const clue of board.tiles) {
    if (clue.isCovered() || !clue.getValue()) continue
    const adjacent = board.getAdjacent(clue)
    const hidden = adjacent.filter(t => t.isCovered() && !t.isFlagged())
    const needed = clue.getValue() - adjacent.filter(t => t.isFlagged()).length
    const gain = hidden.length - needed - (needed + 1)
    if (gain < 0 || needed < 0) continue

    const likely = hidden.filter(t => t.probability < 0.5)
    if (likely.length > needed) continue
    const ties = hidden.filter(t => t.probability === 0.5)
    for (const flags of flagSets(ties, needed - likely.length, likely)) {
      const clears = hidden.filter(t => !flags.includes(t))
      yield { target: clue, flags, clears, gain }
    }
  }
}

// Look one chord ahead, including numbers the first chord could expose.
// A paid flag is free the second time; an overlapping clear is worth nothing.
function followUp(board, { target, flags, clears }, probability) {
  const next = new Set(clears)
  for (const flag of flags) {
    for (const t of board.getAdjacent(flag)) {
      if (!t.isCovered() && t !== target) next.add(t)
    }
  }
  let best = { score: 0, clears: [], reusesFlag: false }
  for (const clue of next) {
    const adjacent = board.getAdjacent(clue)
    const mines = adjacent.filter(t => t.isSolverFoundBomb() || flags.includes(t))
    if (!clue.isCovered() && clue.getValue() !== mines.length) continue
    const extra = adjacent.filter(t => t.isCovered() && !mines.includes(t) && !clears.includes(t))
    const newFlags = mines.filter(t => !t.isFlagged() && !flags.includes(t))
    const gain = mines.length ? extra.length - newFlags.length - 1 : Math.min(2, extra.length)
    if (gain <= best.score) continue
    // Joint event: the first chord survives AND the second clue is usable.
    const score = gain * probability([...clears, ...extra])
    if (score > best.score) {
      best = { score, clears: extra, reusesFlag: mines.some(t => flags.includes(t)) }
    }
  }
  return best
}

function clickCandidate(board, target) {
  const adjacent = board.getAdjacent(target)
  const mines = adjacent.filter(t => t.isSolverFoundBomb())
  const clears = adjacent.filter(t => t.isCovered() && !t.isSolverFoundBomb())
  const flags = mines.filter(t => !t.isFlagged()).length
  // Prefer floods that absorb known safe rim clicks over isolated zeros.
  // A rim tile beside a mine cannot start a flood of its own.
  const rim = clears.filter(t => t.probability === 1 && t.adjacentMine).length
  const flood = Math.min(2, clears.length / 2) + (rim >= 2 ? 2 * rim : 0)
  const gain = mines.length ? clears.length - flags - 1 : flood
  return { target, clears, value: mines.length, gain, survival: target.probability }
}

export function chooseRiskyMove(board) {
  const { progress, minSurvival, margin, lossCost } = policy(board)
  const corner = openingCorner(board, minSurvival)
  if (corner) return corner

  const deadline = performance.now() + 1200
  const probability = jointSafety(board)
  const baseline = board.nextMoves.find(m => m.action === ACTION_CHORD || m.prob === 1)
  const preferred = baseline && board.getTileXY(baseline.x, baseline.y)
  let bestSafe
  if (baseline?.prob === 1) {
    const click = clickCandidate(board, preferred)
    const hit = probability([preferred, ...click.clears])
    if (!click.value && hit === 1) return click
    bestSafe = { ...click, score: Math.max(0, click.gain * hit) }
  }

  const gambles = []
  for (const move of chords(board)) {
    if (!move.flags.every(t => t.isSolverFoundBomb())) {
      if (move.gain > 0) gambles.push(move)
      continue
    }
    if (performance.now() >= deadline) break
    const next = followUp(board, move, probability)
    const score = move.gain + next.score
    if (!bestSafe || score > bestSafe.score || (score === bestSafe.score && move.target === preferred)) {
      bestSafe = { ...move, survival: 1, score, next }
    }
  }
  // Keep the engine's proven move if planning ran out of time. In particular
  // don't replace a profitable chain with a speculative fishing click.
  if (performance.now() >= deadline) return null
  if (bestSafe?.flags && bestSafe.gain > 0) return bestSafe

  let bestRisk
  const consider = (move, expected) => {
    const score = expected - lossCost * (1 - move.survival)
    if (!bestRisk || score > bestRisk.score ||
        (score === bestRisk.score && move.survival > bestRisk.survival)) {
      bestRisk = { ...move, score }
    }
  }
  for (const move of gambles) {
    if (performance.now() >= deadline) break
    // The clue fixes the mine count, so all clears safe iff all flags correct.
    const survival = probability(move.clears)
    if (survival < 0.5) continue
    const next = followUp(board, move, probability)
    const chain = move.gain >= 2 && next.reusesFlag
    if (survival < minSurvival && (!chain || progress >= 0.5)) continue
    // Early in a PB attempt, value a strong chain by the savings on a
    // surviving run. Fade back to unconditional savings by midgame.
    const expected = move.gain * survival + next.score
    const upside = chain ? Math.max(0, 1 - 2 * progress) : 0
    consider({ ...move, survival }, expected * (1 + upside * (1 / survival - 1)))
  }

  const forced = !board.safeTiles.length
  for (const target of board.tiles) {
    if (performance.now() >= deadline) break
    if (!target.isCovered() || target.isFlagged() || target.probability <= 0 || target.probability >= 1) continue
    if (!forced && target.probability < minSurvival) continue
    const move = clickCandidate(board, target)
    // Don't fish for a number the safe chain can expose using its paid flag.
    if (bestSafe?.next?.reusesFlag && bestSafe.next.clears.includes(target)) continue
    const { gain, clears } = move
    if (gain <= 0 || gain * move.survival <= (bestSafe?.score ?? 0) + margin) continue
    const hit = probability([target, ...clears])
    if (hit) consider(move, gain * hit)
  }
  if (bestRisk && bestRisk.score > (bestSafe?.score ?? 0) + margin) return bestRisk
  return bestSafe
}
