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

export function cellLabel(cell: Cell): string {
  if (cell.hint === 'safe') return '✓'
  if (cell.hint === 'mine') return ''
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
  }
  return classes.filter(Boolean).join(' ')
}
