# Minesweeper Solver

[Open the solver](https://minesolver.vercel.app/) and paste board HTML manually, use **Paste from clipboard**, or import a snapshot with the optional Chrome extension.

## Solver modes

Every page load starts in **Standard**. It shows all certain moves and highlights the lowest mine risk when a guess is necessary. Switch modes without importing the board again. The **Overlay** dropdown shows mine-risk percentages or hides them. With no overlay, Standard still marks the safest click in blue.

**Efficiency** uses [JSMinesweeper’s Safe efficiency analyser](https://github.com/DavidNHill/JSMinesweeper/tree/155a2b573efa5382f1a25b47c65341ae843172e5) to recommend a click or a chord. Flag full red tiles first, then click the full green tile. A green number means to chord it (open all adjacent unflagged tiles). Small squares show other known safe cells and mines. A green center on a shaded tile indicates a guess, not a guaranteed safe move. As in Standard, existing flags are assumed correct.

**Risky** is for efficiency personal bests. It starts from Efficiency's recommendation and looks one chord ahead, accounting for shared flags and overlapping reveals. It favors openings that could absorb multiple safe clicks and can recommend a gamble **even with safe moves available**.

- On boards at least 9×9, Risky tries untouched corners while the visible position still looks like a corner opening. Each additional corner can lose the game.
- Early on, Risky can suggest a 50/50 flag if the chord saves at least two clicks and could set up another chord using that flag. It becomes more conservative as the board opens. These are local estimates, not a prediction of your final score.

- Keep following the usual red and green hints for proven moves. An **amber tile** is a guess. Hover for the reason.
- For an **amber number**, place any red flags and the **striped purple** speculative flags, then chord the number. The legend shows the chance of surviving the whole move, not the chance of winning. Overlay percentages still describe individual mine risks.
- Live sync keeps the gamble warning through those flag placements. A fresh analysis assumes existing flags are correct, so remove any speculative flags before switching modes or starting a separate analysis.

Include the mine counter for full analysis. With only a grid, both efficiency modes compare guaranteed chords by clicks saved and otherwise suggest a known safe click. Live sync updates the recommendations but never plays moves.

The MIT-licensed analysis engine runs locally in a worker. The pinned source and license are bundled in `frontend/src/efficiency/vendor.js`. From `frontend/`, run `node --test` to check the integration or `node scripts/vendor-efficiency.mjs` to regenerate the bundle.

## Chrome extension

The extension targets the production solver only. Deploy the frontend with the import listener to Vercel before using it. No extension build or Chrome Web Store account is needed.

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Click **Load unpacked** and select this repository's `extension/` folder (the one containing `manifest.json`).
3. Pin **Minesweeper Solver Import** from Chrome's puzzle-piece menu.
4. Open or refresh [the solver](https://minesolver.vercel.app/). Leave the tab open.
5. While playing on [Minesweeper.online](https://minesweeper.online/), click the extension icon once per snapshot. Switch to the solver to see the results. If several solver tabs are open, the most recently used one receives the board.

Hover over the extension icon for status details:

- `OK` — the solver accepted the snapshot. Analysis results or errors appear in the solver tab.
- `GRID` — the board was sent without a visible mine counter. Probabilities may be unavailable.
- `OPEN` — open the solver in another tab, then retry.
- `LOAD` — refresh the solver tab, wait for it to load, then retry. Check that the updated frontend is deployed.
- `GAME` or `ERR` — check that you're on a visible game board and that Chrome allows the extension to run.

After editing extension files, click **Reload** on the extension card at `chrome://extensions` and refresh the solver tab.

### Optional live sync

Turn on **Live sync** next to **Board HTML** in the solver. The first time, allow Chrome's request for Minesweeper.online access. The extension remembers your choice until you turn it off.

With one game tab and one solver tab open, the solver updates as you play. When there isn't a single playable board, the display clears and waits. Start a new game or restore the tab pair and analysis resumes automatically. The toolbar, manual input, and clipboard still work independently.

### What the extension can access

`activeTab` and `scripting` let the toolbar action read the current game once. Access to `https://minesolver.vercel.app/` lets the extension find the solver and deliver snapshots. Only rendered cells and counter digits are serialized, not the full page. The solver sends the HTML to its existing `/api/solve` endpoint just like a manual paste.

Live sync adds optional access to `https://minesweeper.online/` and `https://www.minesweeper.online/`. Chrome remembers that permission until you revoke it in the extension's site access settings. Turning sync off disconnects the observer. Chrome stores the sync preference locally and the active tab pairing only for the session. The extension doesn't save boards to disk, access the clipboard, modify the game page, or send game inputs.
