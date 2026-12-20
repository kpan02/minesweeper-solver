import unittest
from itertools import product
from pathlib import Path
from random import Random
from unittest.mock import patch

from fastapi import HTTPException

from extractor.parse_html import Cell, parse_board
from main import SolveRequest, solve
from solver import Contradiction, solve_board

EXAMPLE_HTML = Path(__file__).parent / "extractor" / "example_html.txt"


def board(*rows):
    """Digits are clues, dots are closed cells, and F marks an existing flag."""
    def cell(x, y, symbol):
        if symbol.isdigit():
            return Cell(x, y, "number", int(symbol))
        return Cell(x, y, {".": "closed", "F": "flag"}[symbol])

    return [[cell(x, y, c) for x, c in enumerate(row)] for y, row in enumerate(rows)]


class SolverTests(unittest.TestCase):
    def test_single_cell_mine(self):
        result = solve_board(board("1.", "11"))
        self.assertEqual(result["mines"], [{"x": 1, "y": 0}])
        self.assertEqual(result["safe"], [])

    def test_flag_satisfies_clue_but_is_not_a_hint(self):
        result = solve_board(board("1F", ".1"))
        self.assertEqual(result["safe"], [{"x": 0, "y": 1}])
        self.assertEqual(result["mines"], [])
        self.assertIsNone(result["cells"][0][1]["hint"])

    def test_subset_121(self):
        result = solve_board(board("121", "..."))
        self.assertEqual(result["mines"], [{"x": 0, "y": 1}, {"x": 2, "y": 1}])
        self.assertEqual(result["safe"], [{"x": 1, "y": 1}])

    def test_ambiguous_regions_do_not_generate_guesses(self):
        result = solve_board(board(".1...1."))
        self.assertFalse(result["certain"])
        self.assertEqual(result["mines"], [])
        self.assertEqual(result["safe"], [])

    def test_impossible_boards(self):
        for rows in [
            ("0.1",),             # Same cell would be both safe and a mine.
            ("0F",),              # Too many flags, no unknowns.
            ("2.",),              # Too few unknowns.
            ("12", ".."),         # Different totals for the same neighborhood.
            (".1.", ".6.", "..."),  # Impossible difference between nested clues.
            ("...", "1.4", "..."),  # Overlapping clues, neither a subset.
        ]:
            with self.subTest(rows=rows), self.assertRaises(Contradiction):
                solve_board(board(*rows))

    def test_api_rejects_conflicting_hints(self):
        html = """
            <div id="cell_0_0" class="hd_opened hd_type0"></div>
            <div id="cell_1_0" class="hd_closed"></div>
            <div id="cell_2_0" class="hd_opened hd_type1"></div>
        """
        with self.assertRaises(HTTPException) as error:
            solve(SolveRequest(html=html))
        self.assertEqual(error.exception.status_code, 400)
        self.assertIn("conflict", error.exception.detail)

    def test_budget_exhaustion_does_not_report_a_contradiction_or_partial_hints(self):
        with patch("solver.MAX_VALIDATION_STEPS", 0):
            with self.assertRaisesRegex(ValueError, "too complex"):
                solve_board(board("0..1."))

    def test_hints_match_every_possible_placement_on_two_row_boards(self):
        # Enumerate the hidden row independently of the deduction algorithm.
        placements = {}
        for row in product((0, 1), repeat=4):
            clues = "".join(str(sum(row[max(0, x - 1):x + 2])) for x in range(4))
            placements.setdefault(clues, []).append(row)

        for clues in product("012", "0123", "0123", "012"):
            top = "".join(clues)
            with self.subTest(clues=top):
                if top not in placements:
                    with self.assertRaises(Contradiction):
                        solve_board(board(top, "...."))
                    continue
                result = solve_board(board(top, "...."))
                for row in placements[top]:
                    for move in result["safe"]:
                        self.assertEqual(row[move["x"]], 0)
                    for move in result["mines"]:
                        self.assertEqual(row[move["x"]], 1)

    def test_generated_expert_boards(self):
        rng = Random(42)
        cells = [(x, y) for y in range(16) for x in range(30)]
        neighbors = {
            (x, y): [(i, j) for i, j in cells if max(abs(x - i), abs(y - j)) == 1]
            for x, y in cells
        }
        for index in range(150):
            mines = set(rng.sample(cells, 99))
            opened = rng.sample([c for c in cells if c not in mines], rng.randrange(20, 350))
            grid = board(*(["." * 30] * 16))
            for x, y in opened:
                count = len(mines.intersection(neighbors[x, y]))
                grid[y][x] = Cell(x, y, "number", count)

            with self.subTest(index=index):
                result = solve_board(grid)
                for move in result["safe"]:
                    self.assertNotIn((move["x"], move["y"]), mines)
                for move in result["mines"]:
                    self.assertIn((move["x"], move["y"]), mines)

    def test_remaining_mine_count_finds_endgame_moves(self):
        isolated = board(".")
        self.assertFalse(solve_board(isolated)["certain"])

        safe = solve_board(isolated, remaining_mines=0)
        self.assertEqual(safe["safe"], [{"x": 0, "y": 0}])
        self.assertEqual(safe["mines"], [])
        self.assertEqual((safe["remaining_mines"], safe["total_mines"]), (0, 0))

        mine = solve_board(isolated, remaining_mines=1)
        self.assertEqual(mine["mines"], [{"x": 0, "y": 0}])
        self.assertEqual(mine["safe"], [])
        self.assertEqual((mine["remaining_mines"], mine["total_mines"]), (1, 1))

    def test_remaining_mine_count_rejects_impossible_totals(self):
        with self.assertRaises(Contradiction):
            solve_board(board("."), remaining_mines=2)
        with self.assertRaisesRegex(ValueError, "negative"):
            solve_board(board("."), remaining_mines=-1)

    def test_api_reads_counter_from_full_page_html(self):
        html = """
            <div id="top_area_mines_10" class="hd_top-area-num0"></div>
            <div id="top_area_mines_1" class="hd_top-area-num1"></div>
            <div id="CellsBlock">
                <div id="cell_0_0" class="hd_closed"></div>
            </div>
        """
        result = solve(SolveRequest(html=html))
        self.assertEqual(result["mines"], [{"x": 0, "y": 0}])
        self.assertEqual((result["remaining_mines"], result["total_mines"]), (1, 1))

    def test_expert_fixture(self):
        result = solve_board(parse_board(EXAMPLE_HTML.read_text(encoding="utf-8")))
        self.assertEqual((result["width"], result["height"]), (30, 16))
        self.assertEqual((len(result["safe"]), len(result["mines"])), (13, 16))
        for key, hint in (("safe", "safe"), ("mines", "mine")):
            for move in result[key]:
                cell = result["cells"][move["y"]][move["x"]]
                self.assertEqual((cell["state"], cell["hint"]), ("closed", hint))
