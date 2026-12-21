// Runs only in the solver's top frame. Acknowledge receipt, not API success.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message?.type !== 'minesolver:import') return
  const event = new CustomEvent('minesolver:import', {
    detail: message.html,
    cancelable: true,
  })
  window.dispatchEvent(event)
  respond({ accepted: event.defaultPrevented })
})
