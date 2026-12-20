import type { SolveResult } from './types'

type ErrorPayload = {
  detail?: unknown
}

export async function solveBoard(html: string): Promise<SolveResult> {
  const response = await fetch('/api/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ html }),
  })

  const data = await response.json() as SolveResult & ErrorPayload
  if (!response.ok) {
    throw new Error(readErrorDetail(data.detail))
  }
  return data
}

function readErrorDetail(detail: unknown): string {
  if (typeof detail === 'string' && detail.trim()) {
    return detail
  }
  return 'Could not solve that board.'
}
