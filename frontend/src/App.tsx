import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { solveBoard } from './api'
import { Board } from './Board'
import { lowestRiskKeys } from './cellView'
import { EfficiencyBoard, EfficiencyHints } from './efficiency/Efficiency'
import { useEfficiency, type Overlay } from './efficiency/useEfficiency'
import type { SolveResult } from './types'
import './App.css'

function App() {
  const [html, setHtml] = useState('')
  const [result, setResult] = useState<SolveResult | null>(null)
  const [efficiency, setEfficiency] = useState(false)
  const [overlay, setOverlay] = useState<Overlay>('mine')
  const analysis = useEfficiency(efficiency ? result : null, overlay)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [live, setLive] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [syncError, setSyncError] = useState('')
  const latestRequest = useRef(0)

  const solveHtml = useCallback(async (nextHtml: string, liveUpdate = false) => {
    // An extension import can arrive while a previous board is still solving.
    const request = ++latestRequest.current
    setLoading(true)
    setError('')
    try {
      const nextResult = await solveBoard(nextHtml)
      if (request === latestRequest.current) setResult(nextResult)
    } catch (err) {
      if (request !== latestRequest.current) return
      setResult(null)
      if (!liveUpdate) setError(err instanceof Error ? err.message : 'Could not solve that board.')
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    function importBoard(event: Event) {
      if (!(event instanceof CustomEvent) || typeof event.detail !== 'string') return
      const liveUpdate = event.type === 'minesolver:update'
      if (!event.detail.trim()) {
        if (liveUpdate) clearBoard()
        return
      }
      event.preventDefault() // Tell the extension that the solver accepted the snapshot.
      setHtml(event.detail)
      setResult(null)
      void solveHtml(event.detail, liveUpdate)
    }

    function syncStatus(event: Event) {
      if (!(event instanceof CustomEvent) || typeof event.detail?.active !== 'boolean') return
      event.preventDefault()
      setConnecting(false)
      setLive(event.detail.active)
      setSyncError(typeof event.detail.error === 'string' ? event.detail.error : '')
    }

    window.addEventListener('minesolver:import', importBoard)
    window.addEventListener('minesolver:update', importBoard)
    window.addEventListener('minesolver:status', syncStatus)
    window.dispatchEvent(new Event('minesolver:ready'))
    return () => {
      window.removeEventListener('minesolver:import', importBoard)
      window.removeEventListener('minesolver:update', importBoard)
      window.removeEventListener('minesolver:status', syncStatus)
    }
  }, [solveHtml])

  function toggleLive() {
    setSyncError('')
    setConnecting(true)
    const event = new CustomEvent('minesolver:live', { detail: !live, cancelable: true })
    if (window.dispatchEvent(event)) {
      setConnecting(false)
      setLive(false)
      setSyncError('Install or reload the Minesweeper Solver extension, then refresh this tab.')
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    await solveHtml(html)
  }

  function clearBoard() {
    // A solve for the previous game may still be in flight.
    latestRequest.current++
    setLoading(false)
    setHtml('')
    setResult(null)
    setError('')
  }

  async function pasteAndSolve() {
    const request = latestRequest.current
    setError('')
    try {
      const text = await navigator.clipboard.readText()
      if (request !== latestRequest.current) return
      if (!text.trim()) {
        setResult(null)
        setError('Clipboard is empty.')
        return
      }
      setHtml(text)
      await solveHtml(text)
    } catch {
      if (request !== latestRequest.current) return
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
          <div className="mode-switch" role="group" aria-label="Solver mode">
            <button type="button" aria-pressed={!efficiency} onClick={() => setEfficiency(false)}>
              Standard
            </button>
            <button type="button" aria-pressed={efficiency} onClick={() => setEfficiency(true)}>
              Efficiency
            </button>
          </div>
          <form onSubmit={onSubmit}>
            <div className="input-heading">
              <label htmlFor="html">Board HTML</label>
              <button
                className="live-toggle"
                type="button"
                role="switch"
                aria-checked={live}
                aria-label="Live sync"
                disabled={connecting}
                onClick={toggleLive}
              >
                {connecting ? 'Connecting…' : 'Live sync'}
              </button>
            </div>
            {syncError && <p className="error sync-error" role="status">{syncError}</p>}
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

          {efficiency && (
            <label className="overlay-picker">
              Overlay
              <select value={overlay} onChange={event => setOverlay(event.target.value as Overlay)}>
                <option value="none">None</option>
                <option value="safety">Safety %</option>
                <option value="mine">Mine %</option>
                <option value="zero">Zero %</option>
              </select>
            </label>
          )}
          {result ? (
            <div className="result-meta">
              {result.remaining_mines !== null && result.total_mines !== null ? (
                <p>
                  {result.remaining_mines} {result.remaining_mines === 1 ? 'mine' : 'mines'} remaining ({result.total_mines} total)
                </p>
              ) : null}
              {efficiency ? <EfficiencyHints analysis={analysis} /> : <StandardHints result={result} />}
            </div>
          ) : null}
        </aside>

        <main className="stage">
          {result && (efficiency
            ? <EfficiencyBoard result={result} overlay={overlay} analysis={analysis} />
            : <Board result={result} />)}
        </main>
      </div>
    </div>
  )
}

function StandardHints({ result }: { result: SolveResult }) {
  const uncertainCell = result.cells.flat().find(cell => cell.state === 'closed' && !cell.hint)
  return (
    <>
      <div className="legend">
        <span><i className="swatch safe" /> Safe to click</span>
        <span><i className="swatch mine" /> Flag this mine</span>
        {uncertainCell && (
          <span>
            <i className="swatch closed" /> {uncertainCell.mine_probability != null ? 'Mine risk (%)' : 'Still unknown'}
          </span>
        )}
        {lowestRiskKeys(result).size > 0 && (
          <span><i className="swatch lowest" /> Lowest mine risk</span>
        )}
      </div>
      {uncertainCell && uncertainCell.mine_probability == null && (
        <p>{result.remaining_mines == null
          ? 'Include the mine counter to see probabilities.'
          : 'This board is too complex for exact probabilities.'}</p>
      )}
    </>
  )
}

export default App
