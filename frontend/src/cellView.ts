import type { Cell } from './types'

const NUMBER_CLASS: Record<number, string> = {
  1: 'n1',
  2: 'n2',
  3: 'n3',
  4: 'n4',
  5: 'n5',
  6: 'n6',
  7: 'n7',
  8: 'n8',
}

function hasRisk(cell: Cell): cell is Cell & { mine_probability: number } {
  return cell.state === 'closed' && !cell.hint && cell.mine_probability != null
}

function riskLabel(probability: number, precision = 0): string {
  const percent = Number((probability * 100).toFixed(precision))
  if (percent === 0) return precision ? '<0.01' : '<1'
  if (percent === 100) return precision ? '>99.99' : '>99'
  return String(percent)
}

export function cellTitle(cell: Cell): string {
  const position = `(${cell.x}, ${cell.y})`
  return hasRisk(cell) ? `${position} · ${riskLabel(cell.mine_probability, 2)}% mine risk` : position
}

export function cellLabel(cell: Cell): string {
  if (cell.hint === 'safe') return '✓'
  if (cell.hint === 'mine') return ''
  if (hasRisk(cell)) return riskLabel(cell.mine_probability)
  if (cell.state === 'flag') return '⚑'
  if (cell.state === 'mine') return '*'
  if (cell.state === 'number' && cell.value) return String(cell.value)
  return ''
}

export function cellClassName(cell: Cell): string {
  const classes = ['cell', cell.state]
  if (cell.state === 'number' && cell.value) {
    classes.push(NUMBER_CLASS[cell.value] ?? '')
  }
  if (cell.hint) {
    classes.push(`hint-${cell.hint}`)
  } else if (hasRisk(cell)) {
    classes.push('risk')
  }
  return classes.filter(Boolean).join(' ')
}
