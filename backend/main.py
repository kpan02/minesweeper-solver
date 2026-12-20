from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from extractor.parse_html import parse_game
from solver import solve_board

app = FastAPI(title="Minesweeper Solver")
api = APIRouter(prefix="/api")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SolveRequest(BaseModel):
    html: str = Field(..., min_length=1)


@api.get("/health")
def health():
    return {"ok": True}


@api.post("/solve")
def solve(payload: SolveRequest):
    try:
        game = parse_game(payload.html)
        return solve_board(game.cells, game.remaining_mines)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


app.include_router(api)
