import { cellClassName, cellLabel, cellTitle, lowestRiskKeys } from './cellView'
import type { SolveResult } from './types'

type BoardProps = {
  result: SolveResult
}

export function Board({ result }: BoardProps) {
  const lowestRisk = lowestRiskKeys(result)

  return (
    <div className="board-wrap">
      <div
        className="board"
        style={{ gridTemplateColumns: `repeat(${result.width}, 24px)` }}
      >
        {result.cells.flat().map((cell) => {
          const isLowestRisk = lowestRisk.has(`${cell.x}-${cell.y}`)
          return (
            <div
              key={`${cell.x}-${cell.y}`}
              className={cellClassName(cell, isLowestRisk)}
              title={cellTitle(cell, isLowestRisk)}
            >
              {cellLabel(cell)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
