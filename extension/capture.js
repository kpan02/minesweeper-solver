// Chrome copies this function into the active tab, without its module scope.
export function captureBoard(expectedOrigin, liveId) {
  if (location.origin !== expectedOrigin) {
    return { error: 'The game tab changed. Try again.' }
  }

  if (liveId) {
    // Keep the observer and the previous snapshot in this document, not the
    // service worker, which Chrome can suspend between moves.
    let previous
    let timer
    const board = '#AreaBlock, #CellsBlock, [id^="top_area_mines_"]'
    const observer = new MutationObserver(changes => {
      const relevant = changes.some(change =>
        change.target.closest(board) ||
        [...change.addedNodes, ...change.removedNodes].some(node =>
          node.nodeType === Node.ELEMENT_NODE && (node.matches(board) || node.querySelector(board))
        )
      )
      if (!relevant) return
      clearTimeout(timer)
      timer = setTimeout(publish, 100)
    })

    function stop() {
      clearTimeout(timer)
      observer.disconnect()
      chrome.runtime.onMessage.removeListener(onMessage)
      window.removeEventListener('pagehide', stop)
    }

    function onMessage(message) {
      if (message.type === 'minesolver:stop' && message.liveId === liveId) stop()
    }

    async function publish() {
      const snapshot = captureBoard(expectedOrigin)
      // An empty snapshot clears stale hints without ending the watch.
      const html = snapshot.gameOver ? '' : snapshot.html ?? ''
      if (html === previous) return
      previous = html
      try {
        const accepted = await chrome.runtime.sendMessage({
          type: 'minesolver:update', liveId, html,
        })
        if (!accepted) stop()
      } catch {
        stop()
      }
    }

    chrome.runtime.onMessage.addListener(onMessage)
    window.addEventListener('pagehide', stop)
    observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'data-x', 'data-y', 'hidden', 'style'],
    })
    publish()
    return { watching: true }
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
  return {
    html: parts.join(''),
    hasCounter: digits.length > 0,
    gameOver: cells.some(cell => cell.classList.contains('hd_mine')) ||
      !cells.some(cell => cell.matches('.hd_closed:not(.hd_flag)')),
  }
}
