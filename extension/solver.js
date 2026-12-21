// The switch can stay on even while there is no connected game.
let liveId

function report(active, error = '') {
  if (!active) liveId = undefined
  return !window.dispatchEvent(new CustomEvent('minesolver:status', {
    detail: { active, error }, cancelable: true,
  }))
}

window.addEventListener('minesolver:ready', () => {
  chrome.runtime.sendMessage({ type: 'minesolver:ready' }).catch(() => {})
}, { once: true })

window.addEventListener('minesolver:live', async event => {
  if (!navigator.userActivation.isActive || typeof event.detail !== 'boolean') return
  event.preventDefault()
  if (!event.detail) liveId = null
  try {
    const result = await chrome.runtime.sendMessage({
      type: event.detail ? 'minesolver:start' : 'minesolver:stop',
    })
    report(!!result?.active, result?.error)
  } catch {
    report(false, 'Reload the extension and refresh the solver tab.')
  }
})

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return
  if (message.type === 'minesolver:state') {
    const changed = liveId !== message.liveId
    liveId = message.liveId
    const ready = report(message.active)
    if (message.active && changed) {
      window.dispatchEvent(new CustomEvent('minesolver:update', { detail: '' }))
    }
    respond(ready)
    return
  }
  if (message.type === 'minesolver:update') {
    if (!liveId || message.liveId !== liveId) return
    window.dispatchEvent(new CustomEvent('minesolver:update', { detail: message.html }))
    respond(true)
    return
  }
  // Manual imports are independent of the live preference.
  if (message.type !== 'minesolver:import') return
  const event = new CustomEvent('minesolver:import', {
    detail: message.html,
    cancelable: true,
  })
  window.dispatchEvent(event)
  respond({ accepted: event.defaultPrevented })
})
