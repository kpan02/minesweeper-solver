import { useState, type FormEvent } from 'react'
import { solveBoard } from './api'
import { Board } from './Board'
import { lowestRiskKeys } from './cellView'
import type { SolveResult } from './types'
import './App.css'

function App() {
  const [html, setHtml] = useState('')
  const [result, setResult] = useState<SolveResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const uncertainCell = result?.cells.flat().find(cell => cell.state === 'closed' && !cell.hint)
  const showLowestRisk = result ? lowestRiskKeys(result).size > 0 : false

  async function solveHtml(nextHtml: string) {
    setLoading(true)
    setError('')
    try {
      setResult(await solveBoard(nextHtml))
    } catch (err) {
      setResult(null)
      setError(err instanceof Error ? err.message : 'Could not solve that board.')
    } finally {
      setLoading(false)
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    await solveHtml(html)
  }

  function clearBoard() {
    setHtml('')
    setResult(null)
    setError('')
  }

  async function pasteAndSolve() {
    setError('')
    try {
      const text = await navigator.clipboard.readText()
      if (!text.trim()) {
        setResult(null)
        setError('Clipboard is empty.')
        return
      }
      setHtml(text)
      await solveHtml(text)
    } catch {
      setError('Could not read the clipboard. Allow clipboard access, or paste the HTML yourself.')
    }
  }

  return (
    <div className="app">
      <header className="titlebar">
        <h1>Minesweeper Solver</h1>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <form onSubmit={onSubmit}>
            <label htmlFor="html">Board HTML</label>
            <textarea
              id="html"
              value={html}
              onChange={(event) => setHtml(event.target.value)}
              placeholder="Paste the Minesweeper.online page HTML"
              spellCheck={false}
            />
            <div className="actions">
              <button type="submit" disabled={loading || html.trim().length === 0}>
                {loading ? 'Solving…' : 'Find hints'}
              </button>
              <button type="button" onClick={pasteAndSolve} disabled={loading}>
                Paste from clipboard
              </button>
              <button type="button" className="secondary" onClick={clearBoard} disabled={loading}>
                Clear board
              </button>
            </div>
          </form>

          {error ? <p className="error">{error}</p> : null}

          {result ? (
            <div className="result-meta">
              {result.remaining_mines !== null && result.total_mines !== null ? (
                <p>
                  {result.remaining_mines} {result.remaining_mines === 1 ? 'mine' : 'mines'} remaining ({result.total_mines} total)
                </p>
              ) : null}
              <div className="legend">
                <span><i className="swatch safe" /> Safe to click</span>
                <span><i className="swatch mine" /> Flag this mine</span>
                {uncertainCell && (
                  <span>
                    <i className="swatch closed" /> {uncertainCell.mine_probability != null ? 'Mine risk (%)' : 'Still unknown'}
                  </span>
                )}
                {showLowestRisk && (
                  <span><i className="swatch lowest" /> Lowest mine risk</span>
                )}
              </div>
              {uncertainCell && uncertainCell.mine_probability == null && (
                <p>{result.remaining_mines == null
                  ? 'Include the mine counter to see probabilities.'
                  : 'This board is too complex for exact probabilities.'}</p>
              )}
            </div>
          ) : null}
        </aside>

        <main className="stage">
          {result ? <Board result={result} /> : null}
        </main>
      </div>
    </div>
  )
}

export default App
