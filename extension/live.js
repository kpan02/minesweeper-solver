import { captureBoard } from './capture.js'

const solverOrigin = 'https://minesolver.vercel.app'
const gameSites = chrome.runtime.getManifest().optional_host_permissions
const accessError = 'Allow access to Minesweeper.online to use live sync.'

function send(tabId, message) {
  return chrome.tabs.sendMessage(tabId, message, { frameId: 0 }).catch(() => null)
}

// The preference outlives the tabs. Only a single ready pair needs an observer.
async function reconcile({ reloadingId, toggledIn }) {
  const { livePreference } = await chrome.storage.local.get('livePreference')
  const { live } = await chrome.storage.session.get('live')
  const incognito = livePreference?.incognito ?? live?.incognito ?? toggledIn
  if (incognito === undefined) return

  const [games, solvers] = await Promise.all(
    [gameSites, `${solverOrigin}/*`].map(async url =>
      (await chrome.tabs.query({ url })).filter(tab => tab.incognito === incognito)
    )
  )
  const [game] = games
  const [solver] = solvers
  const ready = livePreference && games.length === 1 && solvers.length === 1 &&
    game.status === 'complete' && solver.status === 'complete'
  if (ready && live?.gameId === game.id && live.solverId === solver.id &&
      reloadingId !== game.id && reloadingId !== solver.id) return

  if (live) {
    await chrome.storage.session.remove('live')
    await send(live.gameId, { type: 'minesolver:stop', liveId: live.liveId })
  }

  const liveId = ready ? crypto.randomUUID() : null
  const [connected] = await Promise.all(solvers.map(tab => send(tab.id, {
    type: 'minesolver:state', active: !!livePreference, liveId,
  })))
  if (!liveId || !connected) return

  await chrome.storage.session.set({ live: { liveId, gameId: game.id, solverId: solver.id, incognito } })
  const [frame] = await chrome.scripting.executeScript({
    target: { tabId: game.id },
    func: captureBoard,
    args: [new URL(game.url).origin, liveId],
  }).catch(() => [])
  if (!frame?.result?.watching) await chrome.storage.session.remove('live')
}

// Chrome often reports several tab changes together. Install one observer at a time.
let pending = Promise.resolve()
function refresh(options = {}) {
  pending = pending.catch(() => {}).then(() => reconcile(options))
  return pending
}

async function handle(message, sender) {
  if (sender.frameId !== 0 || !sender.tab) return false
  if (message.type === 'minesolver:update') {
    const { live } = await chrome.storage.session.get('live')
    if (!live || sender.tab.id !== live.gameId || live.liveId !== message.liveId) return false
    return send(live.solverId, message)
  }

  if (sender.origin !== solverOrigin) return false
  if (message.type === 'minesolver:ready') return refresh()
  const active = message.type === 'minesolver:start'
  if (active && !await chrome.permissions.request({ origins: gameSites })) return { error: accessError }
  if (active || message.type === 'minesolver:stop') {
    await chrome.storage.local.set({ livePreference: active ? { incognito: sender.tab.incognito } : null })
    await refresh({ toggledIn: sender.tab.incognito })
    return { active }
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  handle(message, sender).then(respond, () => respond({ error: 'Could not sync. Check extension permissions and retry.' }))
  return true
})

chrome.tabs.onRemoved.addListener(() => refresh())
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status) refresh({ reloadingId: change.status === 'loading' ? tabId : undefined })
})
chrome.permissions.onRemoved.addListener(() => refresh())
