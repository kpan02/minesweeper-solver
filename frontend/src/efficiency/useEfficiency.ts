import { useEffect, useState } from 'react'
import type { SolveResult } from '../types'

export type Overlay = 'none' | 'mine' | 'safety' | 'zero'
export type Tile = {
  hint: 'clear' | 'chord' | 'flag' | 'safe' | 'mine' | 'guess' | 'dead-guess'
    | 'alternative' | 'considered' | 'dead' | null
  tooltip?: string
  safety?: number | null
  zero?: number
}
export type Analysis = { tiles: Tile[]; message: string }
type Response = {
  result: SolveResult
  calculateZeros: boolean
  analysis: Analysis | null
}

// Never render a previous position's actions while the live board is changing.
// Terminating the worker also cancels any outstanding brute-force search.
export function useEfficiency(result: SolveResult | null, overlay: Overlay) {
  const [response, setResponse] = useState<Response | null>(null)
  const calculateZeros = overlay === 'zero'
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
      setResponse({ result, calculateZeros, analysis })
    }
    worker.onmessage = event => finish(event.data)
    worker.onerror = () => finish(null)
    worker.postMessage({ result, calculateZeros })
    return stop
  }, [result, calculateZeros])

  if (response?.result !== result || response.calculateZeros !== calculateZeros) return undefined
  return response.analysis
}
