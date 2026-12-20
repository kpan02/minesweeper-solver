# Minesweeper Solver

Hint-only helper for [Minesweeper.online](https://minesweeper.online/). Paste a live board, review suggested safe clicks and mines, then make the moves yourself.

## Run locally

Backend (Python 3.9+; use a supported Python version for new installs):

```bash
cd backend
python3 -m venv venv
source venv/bin/activate  # Windows cmd: venv\Scripts\activate
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Frontend (Node.js 22.13+ or 24 LTS, in a second terminal):

```bash
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The backend health check is [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health).

## Deploy on Vercel

Import the repository as one project. Keep the root directory as `./` and use the Services preset so the Vite frontend and FastAPI backend deploy together.

`vercel.json` sends `/api/*` to the backend and every other path to the frontend. No environment variables are required. After the first deploy, open `/api/health` on the Vercel URL and confirm it returns `{"ok":true}`.

## Copy a board

The game builds the board in the browser, so View Source will not work. Start a game, then copy the page HTML. Inspecting the page and copying the outer HTML works, or run this in the DevTools console:

```js
copy(document.body.outerHTML)
```

Paste that HTML into the app, or use **Paste from clipboard**. Copy a fresh snapshot after each move. You can also copy just `#game` if it contains the board and mine counter. A grid alone (`#AreaBlock` or `#CellsBlock`) still gives logical hints, but not percentages.

Numbers on raised gray cells are the percentage chance of a mine, rounded to whole numbers. Hover for more precision. The solver treats all placements matching the clues, flags and remaining mine count as equally likely. Only exact certainties get green checks or solid red tiles. If counting exceeds the work limit, the solver omits percentages and tries to verify the logical hints alone.

Hints assume your flags are correct. The solver checks that the visible clues and flags admit a mine placement. It rejects contradictions, but a misplaced flag can still be consistent with the visible clues. If verification reaches its search limit, the app returns an error instead of partial hints.

## Checks

From the repository root with the backend environment activated:

```bash
python -m unittest discover -s backend -v
npm --prefix frontend run lint
npm --prefix frontend run build
```
