// Only this solver document accepts updates for its current live session.
let liveId

function report(active, error = '') {
  if (!active) liveId = undefined
  window.dispatchEvent(new CustomEvent('minesolver:status', { detail: { active, error } }))
}

window.addEventListener('minesolver:live', async event => {
  if (!navigator.userActivation.isActive || typeof event.detail !== 'boolean') return
  event.preventDefault()
  const id = event.detail ? crypto.randomUUID() : liveId
  liveId = event.detail ? id : undefined
  try {
    const result = await chrome.runtime.sendMessage({
      type: event.detail ? 'minesolver:start' : 'minesolver:stop', liveId: id,
    })
    if (!event.detail) report(false)
    else if (liveId === id) report(!!result?.active, result?.error)
  } catch {
    report(false, 'Reload the extension and refresh the solver tab.')
  }
})

// Acknowledge receipt, not API success. Manual imports have no liveId.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || (message.liveId && message.liveId !== liveId)) return
  if (message.type === 'minesolver:stop') {
    report(false, message.error)
    return
  }
  if (message.type !== 'minesolver:import') return
  const event = new CustomEvent('minesolver:import', {
    detail: message.html,
    cancelable: true,
  })
  window.dispatchEvent(event)
  respond({ accepted: event.defaultPrevented })
})
