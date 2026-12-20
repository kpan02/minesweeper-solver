import { cellClassName, cellLabel } from './cellView'
import type { SolveResult } from './types'

type BoardProps = {
  result: SolveResult
}

export function Board({ result }: BoardProps) {
  return (
    <section className="panel result">
      <div className="result-header">
        <h2>Suggested moves</h2>
        <p>{result.summary}</p>
      </div>

      <div className="legend">
        <span><i className="swatch safe" /> Safe to click</span>
        <span><i className="swatch mine" /> Flag this mine</span>
        <span><i className="swatch closed" /> Still unknown</span>
      </div>

      <div className="board-wrap">
        <div
          className="board"
          style={{ gridTemplateColumns: `repeat(${result.width}, 28px)` }}
        >
          {result.cells.flat().map((cell) => (
            <div
              key={`${cell.x}-${cell.y}`}
              className={cellClassName(cell)}
              title={`(${cell.x}, ${cell.y})`}
            >
              {cellLabel(cell)}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
