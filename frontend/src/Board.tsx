import { cellClassName, cellLabel, cellTitle } from './cellView'
import type { SolveResult } from './types'

type BoardProps = {
  result: SolveResult
}

export function Board({ result }: BoardProps) {
  return (
    <div className="board-wrap">
      <div
        className="board"
        style={{ gridTemplateColumns: `repeat(${result.width}, 24px)` }}
      >
        {result.cells.flat().map((cell) => (
          <div
            key={`${cell.x}-${cell.y}`}
            className={cellClassName(cell)}
            title={cellTitle(cell)}
          >
            {cellLabel(cell)}
          </div>
        ))}
      </div>
    </div>
  )
}
