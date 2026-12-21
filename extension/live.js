import { captureBoard } from './capture.js'

const solverOrigin = 'https://minesolver.vercel.app'
const gameSites = chrome.runtime.getManifest().optional_host_permissions
const pairError = 'Live sync needs exactly one Minesweeper.online tab and one solver tab.'
const accessError = 'Allow access to Minesweeper.online to use live sync.'

async function findPair(incognito) {
  const [games, solvers] = await Promise.all(
    [gameSites, `${solverOrigin}/*`].map(async url =>
      (await chrome.tabs.query({ url })).filter(tab => tab.incognito === incognito)
    )
  )
  if (games.length !== 1 || solvers.length !== 1) return null
  return { game: games[0], solver: solvers[0] }
}

// Session storage survives worker suspension. Never persist the board or auto-start.
async function currentSession() {
  return (await chrome.storage.session.get('live')).live
}

async function stop(live, error = '') {
  if ((await currentSession())?.liveId !== live.liveId) return
  await chrome.storage.session.remove('live')
  const message = { type: 'minesolver:stop', liveId: live.liveId, error }
  await Promise.allSettled([live.gameId, live.solverId].map(tabId =>
    chrome.tabs.sendMessage(tabId, message, { frameId: 0 })
  ))
}

async function start(tab, liveId) {
  // Request directly from the toggle's user gesture, before any other async work.
  const granted = await chrome.permissions.request({ origins: gameSites })
  if (!granted) return { error: accessError }
  const pair = await findPair(tab.incognito)
  if (pair?.solver.id !== tab.id) return { error: pairError }

  const previous = await currentSession()
  if (previous) await stop(previous)
  const live = { liveId, gameId: pair.game.id, solverId: tab.id, incognito: tab.incognito }
  await chrome.storage.session.set({ live })
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId: live.gameId },
      func: captureBoard,
      args: [new URL(pair.game.url).origin, liveId],
    })
    if (frame?.result?.watching) return { active: true }
  } catch {
    // A navigation or a changed site permission can prevent injection.
  }
  const error = 'Could not watch the game. Refresh the game tab and try again.'
  await stop(live, error)
  return { error }
}

async function handle(message, sender) {
  const tab = sender.tab
  if (sender.frameId !== 0 || !tab || !message.liveId) return false
  if (message.type === 'minesolver:start' && sender.origin === solverOrigin) {
    return start(tab, message.liveId)
  }

  const live = await currentSession()
  if (!live || live.liveId !== message.liveId) return false
  if (message.type === 'minesolver:stop' && tab.id === live.solverId) {
    await stop(live)
    return true
  }
  if (message.type !== 'minesolver:update' || tab.id !== live.gameId) return false

  const pair = await findPair(live.incognito)
  if (pair?.game.id !== live.gameId || pair.solver.id !== live.solverId) {
    await stop(live, pairError)
    return false
  }
  if (message.error || message.gameOver) {
    await stop(live, message.error || 'Game over. Start a new game and turn live sync back on.')
    return false
  }
  const response = await chrome.tabs.sendMessage(live.solverId, {
    type: 'minesolver:import', liveId: live.liveId, html: message.html,
  }, { frameId: 0 }).catch(() => null)
  if (!response?.accepted) await stop(live, 'Refresh the solver and try again.')
  return !!response?.accepted
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  handle(message, sender).then(respond, () => respond({ error: 'Could not sync. Check extension permissions and retry.' }))
  return true
})

async function checkTabs(tabId, closed) {
  const live = await currentSession()
  if (!live) return
  if (tabId === live.gameId || tabId === live.solverId) {
    await stop(live, 'A synced tab was closed or reloaded. Turn live sync back on to reconnect.')
  } else if (!closed && !await findPair(live.incognito)) {
    await stop(live, pairError)
  }
}

chrome.tabs.onRemoved.addListener(tabId => checkTabs(tabId, true))
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'loading') checkTabs(tabId, false)
})
chrome.permissions.onRemoved.addListener(async () => {
  const live = await currentSession()
  if (live) await stop(live, accessError)
})
