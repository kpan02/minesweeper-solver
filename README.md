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

Open [http://127.0.0.1:5173](http://127.0.0.1:5173).

## Copy a board

The game builds the board in the browser, so View Source will not work. Start a game, then run this in the DevTools console:

```js
copy(document.getElementById('AreaBlock').outerHTML)
```

Paste that HTML into the app, or use **Paste from clipboard**. Copy a fresh snapshot after each move.

Hints assume your flags are correct. The solver checks that the visible clues and flags admit a mine placement. It rejects contradictions, but a misplaced flag can still be consistent with the visible clues. If verification reaches its search limit, the app returns an error instead of partial hints.

## Checks

From the repository root with the backend environment activated:

```bash
python -m unittest discover -s backend -v
npm --prefix frontend run lint
npm --prefix frontend run build
```
