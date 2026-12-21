import { useEffect, useRef, useState } from 'react'
import type { SolveResult } from '../types'

export type Overlay = 'none' | 'mine'
export type Tile = {
  hint: 'clear' | 'chord' | 'flag' | 'safe' | 'mine' | 'guess' | 'dead-guess'
    | 'alternative' | 'considered' | 'dead' | 'risk-clear' | 'risk-flag' | 'risk-chord' | null
  tooltip?: string
  safety?: number | null
  zero?: number
}
export type Analysis = { tiles: Tile[]; message: string; survival?: number }
type Response = {
  result: SolveResult
  risky: boolean
  analysis: Analysis | null
}

// Never render a previous position's actions while the live board is changing.
// Terminating the worker also cancels any outstanding brute-force search.
export function useEfficiency(result: SolveResult | null, risky: boolean) {
  const [response, setResponse] = useState<Response | null>(null)
  const pendingChord = useRef<Response | null>(null)
  useEffect(() => {
    if (!result) return
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    const timeout = window.setTimeout(() => finish(null), 30000)
    function stop() {
      window.clearTimeout(timeout)
      worker.terminate()
    }
    const finish = (analysis: Analysis | null) => {
      stop()
      const next = { result, risky, analysis }
      // Other modes assume flags are correct. Their results cannot confirm
      // a pending gamble; continueChord checks the board when Risky resumes.
      if (risky && analysis) {
        pendingChord.current = analysis.tiles.some(t => t.hint === 'risk-chord') ? next : null
      }
      setResponse(next)
    }
    worker.onmessage = event => finish(event.data)
    worker.onerror = () => finish(null)
    worker.postMessage({ result, risky, previous: risky ? pendingChord.current : null })
    return stop
  }, [result, risky])

  if (response?.result !== result || response.risky !== risky) return undefined
  return response.analysis
}
