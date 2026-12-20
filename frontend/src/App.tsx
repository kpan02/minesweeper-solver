import { useState, type FormEvent } from 'react'
import { solveBoard } from './api'
import { Board } from './Board'
import type { SolveResult } from './types'
import './App.css'

function App() {
  const [html, setHtml] = useState('')
  const [result, setResult] = useState<SolveResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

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
      <header className="hero">
        <p className="eyebrow">Hint-only helper</p>
        <h1>Minesweeper Solver</h1>
        <p className="lede">
          Paste a Minesweeper.online board, review the suggested safes and mines,
          then make the clicks yourself on the real game.
        </p>
      </header>

      <section className="panel">
        <ol className="steps">
          <li>Open your game on Minesweeper.online.</li>
          <li>
            Copy the board HTML. The easiest way is to run
            {' '}<code>copy(document.getElementById('AreaBlock').outerHTML)</code>
            {' '}in the browser console.
          </li>
          <li>Use Paste from clipboard, or paste into the box and click Find hints.</li>
        </ol>

        <form onSubmit={onSubmit}>
          <label htmlFor="html">Board HTML</label>
          <textarea
            id="html"
            value={html}
            onChange={(event) => setHtml(event.target.value)}
            placeholder="Paste the AreaBlock HTML from Minesweeper.online"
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
      </section>

      {result ? <Board result={result} /> : null}
    </div>
  )
}

export default App
