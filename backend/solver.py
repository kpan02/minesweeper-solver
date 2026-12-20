from collections import Counter
from itertools import combinations
from typing import Iterable, List, Optional, Set

from extractor.parse_html import Cell
from probability import Constraint, Coord, ProbabilityLimit, mine_probabilities

MAX_VALIDATION_STEPS = 10_000
MAX_VALIDATION_DEPTH = 200
NEIGHBOR_OFFSETS = (
    (-1, -1), (0, -1), (1, -1),
    (-1, 0),           (1, 0),
    (-1, 1),  (0, 1),  (1, 1),
)


class Contradiction(ValueError):
    def __init__(self):
        super().__init__("The clues and flags conflict. Check your flags and copy the board again.")


def solve_board(grid: List[List[Cell]], remaining_mines: Optional[int] = None) -> dict:
    if not grid or not grid[0]:
        raise ValueError("Board is empty")

    constraints = _build_constraints(grid)
    flag_count = sum(cell.state == "flag" for row in grid for cell in row)
    closed = frozenset(
        (cell.x, cell.y) for row in grid for cell in row if cell.state == "closed"
    )
    if remaining_mines is not None:
        if remaining_mines < 0:
            raise ValueError("The mine counter is negative. Check your flags and copy the board again.")
        # The counter has already excluded flags.
        constraints.add((closed, remaining_mines))

    safes, mines, unresolved = _deduce_moves(constraints)
    probabilities = {}
    if remaining_mines is None:
        _validate_unresolved(unresolved)
    else:
        unknown = closed - safes - mines
        left = remaining_mines - len(mines)
        # Keep the global rule out of the local regions: it would connect
        # every closed cell, including those far away from any clue.
        local = unresolved - {(unknown, left)}
        try:
            risks = mine_probabilities(unknown, _regions(local), left)
        except ProbabilityLimit:
            # A partial count is not a probability. Fall back to verified hints.
            _validate_unresolved(unresolved)
        else:
            if risks is None:
                raise Contradiction()
            for coord, risk in risks.items():
                if risk == 0:
                    safes.add(coord)
                elif risk == 1:
                    mines.add(coord)
                else:
                    probabilities[coord] = float(risk)

    safe_moves = sorted(safes)
    mine_moves = sorted(mines)

    return {
        "width": len(grid[0]),
        "height": len(grid),
        "cells": _annotate_cells(grid, safes, mines, probabilities),
        "safe": [{"x": x, "y": y} for x, y in safe_moves],
        "mines": [{"x": x, "y": y} for x, y in mine_moves],
        "certain": bool(safe_moves or mine_moves),
        "remaining_mines": remaining_mines,
        "total_mines": None if remaining_mines is None else remaining_mines + flag_count,
    }


def _build_constraints(grid: List[List[Cell]]) -> set[Constraint]:
    """Each clue needs exactly N mines among its unflagged, closed neighbors."""
    height = len(grid)
    width = len(grid[0])
    constraints = set()
    if any(len(row) != width for row in grid):
        raise ValueError("Incomplete board.")

    for y, row in enumerate(grid):
        for x, cell in enumerate(row):
            if (cell.x, cell.y) != (x, y) or cell.state not in {"closed", "flag", "number"}:
                raise ValueError("Invalid board cell.")
            if cell.state != "number":
                continue
            if cell.value is None:
                raise ValueError("Missing clue value.")

            unknown: Set[Coord] = set()
            flagged = 0
            for nx, ny in _neighbors(x, y, width, height):
                neighbor = grid[ny][nx]
                if neighbor.state == "flag":
                    flagged += 1
                elif neighbor.state == "closed":
                    unknown.add((nx, ny))
            # Even with no unknowns, the number must match the flags.
            constraints.add((frozenset(unknown), cell.value - flagged))

    return constraints


def _deduce_moves(
    constraints: set[Constraint], *, use_subsets: bool = True
) -> tuple[set[Coord], set[Coord], set[Constraint]]:
    safes: set[Coord] = set()
    mines: set[Coord] = set()

    while constraints:
        previous_count = len(safes) + len(mines)
        for cells, count in constraints:
            if not 0 <= count <= len(cells):
                raise Contradiction()
            if count == 0:
                safes.update(cells)
            elif count == len(cells):
                mines.update(cells)

        if use_subsets and len(safes) + len(mines) == previous_count:
            # Subtract a smaller clue's neighborhood from a larger one.
            for (a, na), (b, nb) in combinations(constraints, 2):
                if len(a) > len(b):
                    a, na, b, nb = b, nb, a, na
                if not a <= b:
                    continue
                if not 0 <= nb - na <= len(b) - len(a):
                    raise Contradiction()
                if nb == na:
                    safes.update(b - a)
                elif nb - na == len(b) - len(a):
                    mines.update(b - a)

        if safes & mines:
            raise Contradiction()
        if len(safes) + len(mines) == previous_count:
            break
        constraints = {
            (cells - safes - mines, count - len(cells & mines))
            for cells, count in constraints
        }
        constraints.discard((frozenset(), 0))
    return safes, mines, constraints


def _regions(constraints: set[Constraint]) -> Iterable[set[Constraint]]:
    """Clues linked by shared cells must be checked together."""
    by_cell: dict[Coord, list[Constraint]] = {}
    for rule in constraints:
        for cell in rule[0]:
            by_cell.setdefault(cell, []).append(rule)

    while by_cell:
        pending = {next(iter(by_cell))}
        region = set()
        while pending:
            for rule in by_cell.pop(pending.pop()):
                if rule not in region:
                    region.add(rule)
                    pending.update(c for c in rule[0] if c in by_cell)
        yield region


def _validate_unresolved(constraints: set[Constraint]) -> None:
    """Require a consistent placement, but never turn trial assignments into hints."""
    budget = MAX_VALIDATION_STEPS

    def possible(rules: set[Constraint], depth: int) -> bool:
        nonlocal budget
        if budget == 0 or depth > MAX_VALIDATION_DEPTH:
            raise ValueError("Board too complex to verify. No hints were returned.")
        budget -= 1
        try:
            _, _, remaining = _deduce_moves(rules, use_subsets=False)
        except Contradiction:
            return False

        # Each trial can split a region. Solving the pieces independently avoids
        # retrying every layout of one piece when a different piece is impossible.
        for region in _regions(remaining):
            # A single rule already passed the bounds check. In particular,
            # don't recurse through every cell covered only by the counter.
            if len(region) == 1:
                continue
            frequency = Counter(c for cells, _ in region for c in cells)
            cell = max(frequency, key=lambda c: (frequency[c], c))
            if not any(possible(region | {(frozenset({cell}), n)}, depth + 1) for n in (0, 1)):
                return False
        return True

    if constraints and not possible(constraints, 0):
        raise Contradiction()


def _neighbors(x: int, y: int, width: int, height: int) -> Iterable[Coord]:
    for dx, dy in NEIGHBOR_OFFSETS:
        nx, ny = x + dx, y + dy
        if 0 <= nx < width and 0 <= ny < height:
            yield nx, ny


def _annotate_cells(
    grid: List[List[Cell]],
    safe_moves: Set[Coord],
    mine_moves: Set[Coord],
    probabilities: dict[Coord, float],
) -> List[List[dict]]:
    payload = []
    for row in grid:
        payload_row = []
        for cell in row:
            coord = (cell.x, cell.y)
            hint = None
            risk = probabilities.get(coord)
            if coord in safe_moves:
                hint = "safe"
                risk = 0.0
            elif coord in mine_moves:
                hint = "mine"
                risk = 1.0
            payload_row.append({
                "x": cell.x,
                "y": cell.y,
                "state": cell.state,
                "value": cell.value,
                "hint": hint,
                "mine_probability": risk,
            })
        payload.append(payload_row)
    return payload
