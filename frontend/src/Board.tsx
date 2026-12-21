import { cellClassName, cellLabel, lowestRiskKeys } from './cellView'
import type { SolveResult } from './types'

type BoardProps = {
  result: SolveResult
  showRisk: boolean
}

export function Board({ result, showRisk }: BoardProps) {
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
              className={cellClassName(cell, isLowestRisk, showRisk)}
            >
              {cellLabel(cell, showRisk)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
