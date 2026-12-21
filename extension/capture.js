// Chrome copies this function into the active tab, without its module scope.
export function captureBoard(expectedOrigin) {
  if (location.origin !== expectedOrigin) {
    return { error: 'The game tab changed. Try again.' }
  }

  // Include the whole rendered board, even cells scrolled outside the viewport.
  function visible(node) {
    return node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }

  const cells = [...document.querySelectorAll(':is(#AreaBlock, #CellsBlock) [id^="cell_"]')]
    .filter(node => /^cell_\d+_\d+$/.test(node.id) && visible(node))
  if (!cells.length) {
    return { error: 'No visible board. Open a game on Minesweeper.online and try again.' }
  }

  const digits = [...document.querySelectorAll('[id^="top_area_mines_"]')]
    .filter(node => /^top_area_mines_\d+$/.test(node.id) && visible(node))

  // Reconstruct only parser inputs. Never copy unrelated markup, text or handlers.
  const parts = []
  for (const cell of cells) {
    const classes = [...cell.classList].filter(name => /^hd_[\w-]+$/.test(name))
    let coordinates = ''
    for (const axis of ['x', 'y']) {
      const value = cell.dataset[axis]
      if (value === undefined) continue
      if (!/^\d+$/.test(value)) return { error: 'Invalid board coordinates. Try again.' }
      coordinates += ` data-${axis}="${value}"`
    }
    parts.push(`<div id="${cell.id}" class="${classes.join(' ')}"${coordinates}></div>`)
  }
  for (const digit of digits) {
    const classes = [...digit.classList].filter(name => /^hdd?_top-area-num[-\d]$/.test(name))
    parts.push(`<div id="${digit.id}" class="${classes.join(' ')}"></div>`)
  }
  return { html: parts.join(''), hasCounter: digits.length > 0 }
}
