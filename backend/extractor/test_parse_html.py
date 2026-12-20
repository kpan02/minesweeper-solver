import unittest
from pathlib import Path

from .parse_html import parse_board, parse_game

EXAMPLE_HTML = Path(__file__).with_name("example_html.txt").read_text(encoding="utf-8")


class ParserTests(unittest.TestCase):
    def test_example_board(self):
        grid = parse_board(EXAMPLE_HTML)
        self.assertEqual((len(grid), len(grid[0])), (16, 30))
        self.assertEqual((grid[0][0].state, grid[0][0].value), ("number", 0))
        self.assertEqual(grid[1][17].state, "flag")
        self.assertEqual(grid[0][2].state, "closed")

    def test_fragment_without_area_block(self):
        grid = parse_board("""
            <div id="cell_1_0" class="hd_closed"></div>
            <div id="cell_0_0" class="hd_opened hd_type1"></div>
        """)
        self.assertEqual(grid[0][0].value, 1)
        self.assertEqual(grid[0][1].state, "closed")

    def test_full_page_uses_only_area_block(self):
        grid = parse_board("""
            <div id="cell_0_0" class="hd_closed"></div>
            <div id="AreaBlock"><div id="cell_0_0" class="hd_closed hd_flag"></div></div>
        """)
        self.assertEqual(grid[0][0].state, "flag")

    def test_unrelated_html(self):
        with self.assertRaisesRegex(ValueError, "No Minesweeper cells"):
            parse_board("<div>not a board</div>")

    def test_missing_duplicate_and_invalid_coordinates(self):
        first = '<div id="cell_0_0" class="hd_closed"></div>'
        for attrs in ('id="cell_2_0"', 'id="cell_0_0"', 'id="cell_1_0" data-x="bad"',
                      'id="cell_1_0" data-y="-1"', 'id="cell_999999999_0"'):
            with self.subTest(attrs=attrs), self.assertRaises(ValueError):
                parse_board(first + f'<div {attrs} class="hd_closed"></div>')

    def test_full_page_reads_remaining_mines(self):
        game = parse_game("""
            <div id="top_area_mines_100" class="hd_top-area-num0"></div>
            <div id="top_area_mines_10" class="top-area-num hd_top-area-num8"></div>
            <div id="top_area_mines_1" class="hd_top-area-num1"></div>
            <div id="CellsBlock">
                <div id="cell_0_0" class="hd_opened hd_type1"></div>
                <div id="cell_1_0" class="hd_closed hd_flag"></div>
            </div>
        """)
        self.assertEqual(game.remaining_mines, 81)
        self.assertEqual(game.cells[0][1].state, "flag")

    def test_area_block_without_counter_has_no_remaining_mines(self):
        game = parse_game(EXAMPLE_HTML)
        self.assertIsNone(game.remaining_mines)

    def test_bad_counter_cannot_turn_into_a_smaller_total(self):
        units = '<div id="top_area_mines_1" class="hd_top-area-num0"></div>'
        for extra in (
            units,
            '<div id="top_area_mines_10" class="unreadable"></div>',
            '<div id="top_area_mines_100" class="hd_top-area-num1"></div>',
        ):
            with self.subTest(extra=extra), self.assertRaisesRegex(ValueError, "mine counter"):
                parse_game(units + extra + '<div id="cell_0_0" class="hd_closed"></div>')

    def test_negative_mine_counter(self):
        game = parse_game("""
            <div id="top_area_mines_100" class="hd_top-area-num-"></div>
            <div id="top_area_mines_10" class="hd_top-area-num0"></div>
            <div id="top_area_mines_1" class="hd_top-area-num2"></div>
            <div id="cell_0_0" class="hd_closed"></div>
        """)
        self.assertEqual(game.remaining_mines, -2)

    def test_full_page_prefers_cells_block(self):
        grid = parse_board("""
            <div id="cell_0_0" class="hd_closed"></div>
            <div id="CellsBlock"><div id="cell_0_0" class="hd_closed hd_flag"></div></div>
        """)
        self.assertEqual(grid[0][0].state, "flag")

    def test_unusable_cell_states(self):
        for classes in ("", "hd_opened hd_type9", "hd_opened hd_type1 hd_type2",
                        "hd_opened hd_mine", "hd_opened", "hd_flag hd_opened"):
            with self.subTest(classes=classes), self.assertRaises(ValueError):
                parse_board(f'<div id="cell_0_0" class="{classes}"></div>')
