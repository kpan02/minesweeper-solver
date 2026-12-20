import re
from dataclasses import dataclass
from typing import List, Literal, Optional

from bs4 import BeautifulSoup, Tag

CELL_ID_PATTERN = re.compile(r"^cell_(\d+)_(\d+)$")


@dataclass
class Cell:
    x: int
    y: int
    state: Literal["closed", "flag", "number"]
    value: Optional[int] = None  # only for numbered cells

    def __repr__(self) -> str:
        return f"{self.state}:{self.value}" if self.value is not None else self.state


def parse_board(html: str) -> List[List[Cell]]:
    """
    Parse a Minesweeper.online board from HTML.

    Prefers cells inside #AreaBlock, then falls back to any cell_* nodes in the
    pasted markup. Coordinates come from data-x/data-y when present, otherwise
    from the cell id. Returns a 2D grid indexed as grid[y][x].
    """
    soup = BeautifulSoup(html, "html.parser")
    area_block = soup.find(id="AreaBlock")
    root = area_block if area_block else soup
    cell_nodes = root.find_all(id=CELL_ID_PATTERN)
    if not cell_nodes:
        raise ValueError("No Minesweeper cells found in HTML")

    board = {}
    for node in cell_nodes:
        cell = _read_cell(node)
        if (cell.x, cell.y) in board:
            raise ValueError("Duplicate cell coordinates. Copy just one board.")
        board[cell.x, cell.y] = cell

    # Check the rectangle before allocating it. A missing square could change a hint.
    width = max(x for x, _ in board) + 1
    height = max(y for _, y in board) + 1
    if width * height != len(board):
        raise ValueError("Incomplete board. Copy the entire AreaBlock element.")
    return [[board[x, y] for x in range(width)] for y in range(height)]


def _read_cell(node: Tag) -> Cell:
    _, id_x, id_y = str(node["id"]).split("_")
    try:
        x = int(str(node.get("data-x", id_x)))
        y = int(str(node.get("data-y", id_y)))
    except ValueError as exc:
        raise ValueError("Invalid cell coordinates.") from exc
    if x < 0 or y < 0:
        raise ValueError("Invalid cell coordinates.")

    classes = node.get_attribute_list("class")
    if "hd_mine" in classes:
        raise ValueError("This board shows revealed mines. Copy a game in progress.")
    if "hd_opened" in classes:
        clues = [c for c in classes if c and c.startswith("hd_type")]
        if (
            "hd_closed" in classes
            or "hd_flag" in classes
            or len(clues) != 1
            or not re.fullmatch(r"hd_type[0-8]", clues[0])
        ):
            raise ValueError(f"Invalid clue at ({x}, {y}). Copy the board again.")
        return Cell(x, y, "number", int(clues[0][-1]))
    if "hd_flag" in classes:
        return Cell(x, y, "flag")
    if "hd_closed" in classes:
        return Cell(x, y, "closed")
    raise ValueError(f"Unrecognized cell at ({x}, {y}). Copy the board again.")
