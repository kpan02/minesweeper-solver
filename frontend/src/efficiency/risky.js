import { solver } from './vendor.js'

// These are PB-hunting preferences, not estimates of the chance of winning.
// On larger boards repeated optional gambles compound over many more moves.
function policy(size) {
  if (size <= 81) return { minSurvival: 0.60, margin: 0.20, lossCost: 1 }
  if (size <= 256) return { minSurvival: 0.70, margin: 0.30, lossCost: 1.5 }
  return { minSurvival: 0.78, margin: 0.40, lossCost: 2 }
}

// Condition on the entire set being safe. Multiplying individual probabilities
// would be wrong even for two squares sharing a simple 1 clue.
function jointSafety(board) {
  const total = solver.countSolutions(board).finalSolutionsCount
  const cache = new Map()
  return cells => {
    const unknown = cells.filter(t => t.probability < 1)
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

function chords(board, minSurvival) {
  const guaranteed = []
  const gambles = []
  for (const clue of board.tiles) {
    if (clue.isCovered() || !clue.getValue()) continue
    const adjacent = board.getAdjacent(clue)
    const hidden = adjacent.filter(t => t.isCovered() && !t.isFlagged())
    const needed = clue.getValue() - adjacent.filter(t => t.isFlagged()).length
    const gain = hidden.length - needed - (needed + 1)
    if (gain < 0 || needed < 0) continue

    // Since the survival floor exceeds 50%, there can be at most one
    // qualifying flag set: every proposed mine must itself clear the floor.
    const flags = hidden.filter(t => 1 - t.probability >= minSurvival)
    if (flags.length !== needed) continue
    const clears = hidden.filter(t => !flags.includes(t))
    const move = { target: clue, flags, clears, gain }
    if (flags.every(t => t.isSolverFoundBomb())) guaranteed.push(move)
    else if (gain > 0) gambles.push(move)
  }
  return { guaranteed, gambles }
}

function bestChord(moves) {
  // Prefer covering squares unique to one chord and reusing a flag next.
  const frequency = new Map()
  for (const { clears, flags } of moves) {
    for (const tile of [...clears, ...flags]) {
      frequency.set(tile, (frequency.get(tile) ?? 0) + 1)
    }
  }
  for (const move of moves) {
    move.keys = move.clears.filter(t => frequency.get(t) === 1).length
    move.shared = move.flags.filter(t => frequency.get(t) > 1).length
  }
  return moves.sort((a, b) => b.gain - a.gain || b.keys - a.keys || b.shared - a.shared)[0]
}

function clickCandidate(board, target) {
  const adjacent = board.getAdjacent(target)
  const mines = adjacent.filter(t => t.isSolverFoundBomb())
  const clears = adjacent.filter(t => t.isCovered() && !t.isSolverFoundBomb())
  const flags = mines.filter(t => !t.isFlagged()).length
  // A zero flood is just one unit of 3BV. Cap its local value so eight
  // floating neighbors don't routinely beat a real flag-and-chord setup.
  const gain = mines.length ? clears.length - flags - 1 : Math.min(2, clears.length / 2)
  return { target, clears, value: mines.length, gain, survival: target.probability }
}

export function chooseRiskyMove(board) {
  const { minSurvival, margin, lossCost } = policy(board.tiles.length)
  const { guaranteed, gambles } = chords(board, minSurvival)
  const chord = bestChord(guaranteed)
  if (chord?.gain > 0) return { ...chord, survival: 1 }

  const safe = board.safeTiles
  const candidates = board.tiles
    .filter(t => t.isCovered() && !t.isFlagged() && !t.isSolverFoundBomb())
    .map(t => clickCandidate(board, t))
  const possibleFollowUps = new Set()
  for (const { gain, clears } of candidates) {
    if (gain > 0) for (const t of clears) possibleFollowUps.add(t)
  }

  let bestSafe = chord && { ...chord, survival: 1, score: 0 }
  let bestRisk
  const consider = (move, expected) => {
    // Expected gain already includes the probability of surviving. Penalize
    // blasts separately, without multiplying by safety a second time.
    const score = expected - lossCost * (1 - move.survival)
    if (move.survival === 1) {
      if (!bestSafe || score > bestSafe.score) bestSafe = { ...move, score }
    } else if (!bestRisk || score > bestRisk.score ||
        (score === bestRisk.score && move.survival > bestRisk.survival)) {
      bestRisk = { ...move, score }
    }
  }

  const deadline = performance.now() + 1200
  const probability = jointSafety(board)
  for (const move of gambles) {
    if (performance.now() >= deadline) break
    // The clue fixes the mine count, so all clears safe iff all flags correct.
    const survival = probability(move.clears)
    if (survival >= minSurvival) consider({ ...move, survival }, move.gain * survival)
  }

  // Evaluate safe setups first, then the highest-upside gambles. When a
  // guess is forced we also compare useful guesses below the optional floor.
  candidates.sort((a, b) => Number(b.survival === 1) - Number(a.survival === 1)
    || b.gain * b.survival - a.gain * a.survival)
  for (const move of candidates) {
    if (performance.now() >= deadline) break
    const { target, survival, gain, clears, value } = move
    if (gain <= 0 || survival <= 0 || (safe.length && survival < minSurvival)) continue
    // The desired number is the count of known adjacent mines. Revealing
    // that value enables an immediate chord (or a flood for zero).
    const hit = probability([target, ...clears])
    if (!hit) continue
    if (!value && hit === 1) return move
    consider(move, gain * hit)
  }
  if (bestRisk && bestRisk.score > (bestSafe?.score ?? 0) + margin) return bestRisk
  if (bestSafe) return bestSafe
  // Defer cleanup that could be included in a later opening or chord.
  const target = safe.find(t => !possibleFollowUps.has(t)) ?? safe[0]
  return target ? { target, survival: 1 } : null
}
