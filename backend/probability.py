"""Count mine layouts compatible with the clues and the remaining mine count."""

from collections import Counter, defaultdict
from fractions import Fraction
from math import comb
from typing import Iterable, Optional

Coord = tuple[int, int]
Constraint = tuple[frozenset[Coord], int]
# Mines left to place, followed by one small residual count per clue.
State = tuple[int, bytes]
MAX_STATES = 80_000


class ProbabilityLimit(Exception):
    """Counting would exceed the per-board work budget."""


def _frontier_order(region: set[Constraint], reverse: bool) -> list[Coord]:
    """Finish one clue at a time, sweeping along the longer board dimension."""
    cells = {cell for group, _ in region for cell in group}
    xs, ys = zip(*cells)
    vertical = max(ys) - min(ys) > max(xs) - min(xs)

    def position(cell: Coord) -> Coord:
        x, y = cell[::-1] if vertical else cell
        return (-x, -y) if reverse else (x, y)

    ordered = []
    seen = set()
    for group, _ in sorted(region, key=lambda rule: max(map(position, rule[0]))):
        ordered.extend(sorted(group - seen, key=position))
        seen.update(group)
    return ordered


def mine_probabilities(
    unknown: frozenset[Coord], regions: Iterable[set[Constraint]], remaining: int
) -> Optional[dict[Coord, Fraction]]:
    """Return exact risks, or None if there is no valid placement."""
    # Count the largest regions first, before earlier choices have created
    # many different possible values of the remaining mine count.
    ordered = sorted(regions, key=len, reverse=True)
    try:
        return _count(unknown, ordered, remaining, reverse=False)
    except ProbabilityLimit:
        # The opposite end may have tighter clues that prune branches earlier.
        pass
    return _count(unknown, ordered, remaining, reverse=True)


def _count(
    unknown: frozenset[Coord], regions: list[set[Constraint]], remaining: int, reverse: bool
) -> Optional[dict[Coord, Fraction]]:
    # Finish each connected region before starting the next. Only the mine
    # budget links separate regions, so their layouts merge at the boundary.
    clues = []
    adjacent = defaultdict(list)
    frontier = []
    for region in regions:
        for cells, count in region:
            for cell in cells:
                adjacent[cell].append(len(clues))
            clues.append((cells, count))
        frontier.extend(_frontier_order(region, reverse))

    free = unknown.difference(frontier)
    if not frontier:
        return dict.fromkeys(free, Fraction(remaining, len(free))) if free else {}

    # Cells touching identical clues are interchangeable. Try how many are
    # mined once per group, weighting each choice by its multiplicity.
    groups = defaultdict(list)
    for cell in frontier:
        groups[tuple(adjacent[cell])].append(cell)

    slots = [len(cells) for cells, _ in clues]
    start = (remaining, bytes(count for _, count in clues))
    prefixes = Counter({start: 1})
    layers = []
    # Each stored state also carries one byte per clue on large custom boards.
    budget = min(MAX_STATES, 16_000_000 // len(clues))

    # Merge partial layouts with the same requirements. Keep the transitions
    # so a reverse pass can count how often each cell was a mine.
    unassigned = len(unknown)
    for touching, group in groups.items():
        budget -= len(prefixes)
        if budget < 0:
            raise ProbabilityLimit()
        size = len(group)
        unassigned -= size
        for i in touching:
            slots[i] -= size
        next_prefixes: Counter[State] = Counter()
        transitions = []
        for state, ways in prefixes.items():
            left, needs = state
            lower = max(0, left - unassigned)
            upper = min(size, left)
            for i in touching:
                lower = max(lower, needs[i] - slots[i])
                upper = min(upper, needs[i])
            for mines in range(lower, upper + 1):
                updated = bytearray(needs)
                for i in touching:
                    updated[i] -= mines
                target = (left - mines, bytes(updated))
                choices = comb(size, mines)
                next_prefixes[target] += ways * choices
                transitions.append((state, target, ways, choices))
        if not next_prefixes:
            return None
        layers.append((group, transitions))
        prefixes = next_prefixes

    # Each frontier layout can be completed in C(free cells, mines left)
    # ways. Counting each frontier layout just once would bias every risk.
    suffixes = {state: comb(len(free), state[0]) for state in prefixes}
    total = sum(ways * suffixes[state] for state, ways in prefixes.items())
    if not total:
        return None
    risks = {}
    if free:
        mines = sum(state[0] * ways * suffixes[state] for state, ways in prefixes.items())
        risks = dict.fromkeys(free, Fraction(mines, len(free) * total))

    for group, transitions in reversed(layers):
        previous: Counter[State] = Counter()
        mined = 0
        for state, target, ways, choices in transitions:
            completions = choices * suffixes.get(target, 0)
            previous[state] += completions
            mined += (state[0] - target[0]) * ways * completions
        risks.update(dict.fromkeys(group, Fraction(mined, len(group) * total)))
        suffixes = previous
    return risks
