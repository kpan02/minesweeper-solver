from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from extractor.parse_html import parse_board
from solver import solve_board

app = FastAPI(title="Minesweeper Solver")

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


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/solve")
def solve(payload: SolveRequest):
    try:
        return solve_board(parse_board(payload.html))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
