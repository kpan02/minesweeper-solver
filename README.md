# Minesweeper Solver

[Open the solver](https://minesolver.vercel.app/) and paste board HTML manually, use **Paste from clipboard**, or import a snapshot with the optional Chrome extension.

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

### What the extension can access

`activeTab` and `scripting` let the toolbar action read the current game once. Only rendered cells and counter digits are serialized, not the full page. The only persistent site permission is for `https://minesolver.vercel.app/`, so Chrome can find the solver tab and deliver the snapshot. The solver sends the HTML to its existing `/api/solve` endpoint just like a manual paste.

The extension doesn't access the clipboard, store snapshots, watch for changes, modify the game page, or send game inputs.
