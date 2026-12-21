import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { solveBoard } from './api'
import { Board } from './Board'
import { EfficiencyBoard, EfficiencyHints } from './efficiency/Efficiency'
import { useEfficiency, type Overlay } from './efficiency/useEfficiency'
import type { SolveResult } from './types'
import './App.css'

const modes = ['Standard', 'Efficiency', 'Risky'] as const

function App() {
  const [html, setHtml] = useState('')
  const [result, setResult] = useState<SolveResult | null>(null)
  const [mode, setMode] = useState<typeof modes[number]>('Standard')
  const efficiency = mode !== 'Standard'
  const [overlay, setOverlay] = useState<Overlay>('none')
  const analysis = useEfficiency(efficiency ? result : null, mode === 'Risky')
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
        <div className="titlebar-row">
          <div className="titlebar-brand">
            <img src="/icon.svg" alt="" width="32" height="32" />
            <h1>Minesweeper Solver</h1>
          </div>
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
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <div className="mode-switch" role="group" aria-label="Solver mode">
            {modes.map(name => (
              <button key={name} type="button" aria-pressed={mode === name}
                onClick={() => setMode(name)}>
                {name}
              </button>
            ))}
          </div>
          {mode === 'Risky' && (
            <p className="risk-note">Risky efficiency may suggest a gamble even when safe moves exist.</p>
          )}
          <form onSubmit={onSubmit}>
            <label className="input-heading" htmlFor="html">Board HTML</label>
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

          {(result || !efficiency) && (
            <div className="result-meta">
              {efficiency ? <EfficiencyHints analysis={analysis} /> : <StandardHints result={result} />}
            </div>
          )}
        </aside>

        <main className="stage">
          {result && (
            <div className="board-panel">
              <div className="board-toolbar">
                {result.remaining_mines != null ? (
                  <p
                    className="mine-count"
                    aria-label={`${result.remaining_mines} ${result.remaining_mines === 1 ? 'mine' : 'mines'} remaining`}
                  >
                    {result.remaining_mines}
                  </p>
                ) : null}
                <button
                  className="overlay-toggle"
                  type="button"
                  role="switch"
                  aria-checked={overlay === 'mine'}
                  onClick={() => setOverlay(overlay === 'mine' ? 'none' : 'mine')}
                >
                  Risk %
                </button>
              </div>
              {efficiency
                ? <EfficiencyBoard result={result} overlay={overlay} analysis={analysis} />
                : <Board result={result} showRisk={overlay === 'mine'} />}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

function StandardHints({ result }: { result: SolveResult | null }) {
  const uncertainCell = result?.cells.flat().find(cell => cell.state === 'closed' && !cell.hint)
  return (
    <>
      <div className="legend">
        <span><i className="swatch safe" /> Safe to click</span>
        <span><i className="swatch mine" /> Flag this mine</span>
        <span><i className="swatch lowest" /> Lowest mine risk</span>
      </div>
      {uncertainCell && uncertainCell.mine_probability == null && (
        <p>{result?.remaining_mines == null
          ? 'Include the mine counter to see probabilities.'
          : 'This board is too complex for exact probabilities.'}</p>
      )}
    </>
  )
}

export default App
