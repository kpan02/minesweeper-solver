import type { SolveResult } from '../types'
import { cellClassName, cellLabel } from '../cellView'
import type { Analysis, Overlay, Tile } from './useEfficiency'
import './efficiency.css'

function percentage(tile: Tile, overlay: Overlay) {
  const { safety } = tile
  if (overlay === 'none' || safety == null || safety <= 0 || safety >= 1) return ''
  const value = 100 * (1 - safety)
  if (value > 0 && value <= 0.1) return '0.1'
  if (value > 0.1 && value < 9.95) return value.toFixed(1)
  if (value > 99 && value < 100) return '99'
  return value.toFixed(0)
}

type Props = { analysis: Analysis | null | undefined }

export function EfficiencyHints({ analysis }: Props) {
  if (analysis === undefined) return <p role="status">Analysing…</p>
  if (!analysis) return <p role="alert">Efficiency analysis failed. Switch to Standard for hints.</p>
  const hints = new Set(analysis.tiles.map(tile => tile.hint))
  return (
    <div className="legend" role="status">
      {analysis.survival != null && analysis.survival < 1 && (
        <strong className="risk-warning">{analysis.message}</strong>
      )}
      {hints.has('flag') && <span><i className="swatch eff-flag" />Flag the red tiles first</span>}
      {hints.has('risk-flag') && <span><i className="swatch eff-risk-flag" />Flag purple tiles (unproven mines)</span>}
      {hints.has('risk-chord') && <span><i className="swatch eff-risk-chord" />Chord the amber number after flagging</span>}
      {hints.has('risk-clear') && <span><i className="swatch eff-risk-clear" />Click the amber tile (guess)</span>}
      {hints.has('chord') && <span><i className="swatch eff-clear" />Chord the green number</span>}
      {hints.has('clear') && <span><i className="swatch eff-clear" />Click the green tile</span>}
      {(hints.has('guess') || hints.has('dead-guess')) && (
        <span><i className="swatch eff-guess" />Green center: best guess</span>
      )}
      {hints.has('safe') && <span><i className="swatch eff-safe" />Other safe tiles</span>}
      {hints.has('mine') && <span><i className="swatch eff-mine" />Other known mines</span>}
      {hints.has('considered') && <span><i className="swatch eff-considered" />Other guesses considered</span>}
      {hints.has('dead') && <span><i className="swatch eff-dead" />Dead tiles</span>}
      {analysis.message.includes('mine counter') && <span>{analysis.message}</span>}
    </div>
  )
}

export function EfficiencyBoard({ result, overlay, analysis }: Props & {
  result: SolveResult
  overlay: Overlay
}) {
  return (
    <div className="board-wrap">
      <div className={`board efficiency-board overlay-${overlay}`}
        style={{ gridTemplateColumns: `repeat(${result.width}, 24px)` }}>
        {result.cells.flat().map((cell, i) => {
          const tile = analysis?.tiles[i]
          const closed = cell.state === 'closed'
          const base = closed ? 'cell closed' : cellClassName(cell)
          const hint = tile?.hint ? ` eff-${tile.hint}` : ''
          return (
            <div key={i} className={base + hint} title={tile?.tooltip}>
              <span>{closed ? tile && percentage(tile, overlay) : cellLabel(cell)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
