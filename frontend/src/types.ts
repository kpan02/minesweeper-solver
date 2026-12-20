export type CellState = 'closed' | 'flag' | 'number' | 'mine' | 'opened' | 'unknown' | 'error'
export type Hint = 'safe' | 'mine' | null

export type Cell = {
  x: number
  y: number
  state: CellState
  value: number | null
  hint: Hint
  mine_probability: number | null
}

export type SolveResult = {
  width: number
  height: number
  cells: Cell[][]
  safe: { x: number; y: number }[]
  mines: { x: number; y: number }[]
  certain: boolean
  remaining_mines: number | null
  total_mines: number | null
}
