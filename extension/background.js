import { captureBoard } from './capture.js'
import './live.js'

const solverUrl = 'https://minesolver.vercel.app/'

function status(tabId, text, title) {
  return Promise.all([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color: text === 'OK' ? '#16834b' : '#93420d' }),
    chrome.action.setTitle({ tabId, title }),
  ])
}

async function importBoard(tab) {
  const tabId = tab.id
  if (!/^https:\/\/(www\.)?minesweeper\.online\//.test(tab.url)) {
    return status(tabId, 'GAME', 'Click here from a Minesweeper.online game.')
  }

  const tabs = await chrome.tabs.query({ url: `${solverUrl}*` })
  const [solver] = tabs
    .filter(target => target.incognito === tab.incognito)
    .sort((a, b) => b.lastAccessed - a.lastAccessed)
  if (!solver) {
    return status(tabId, 'OPEN', `Open ${solverUrl} in another tab, then try again.`)
  }

  await status(tabId, '…', 'Reading board…')
  const [frame] = await chrome.scripting.executeScript({
    target: { tabId },
    func: captureBoard,
    args: [new URL(tab.url).origin],
  })
  const snapshot = frame?.result
  if (!snapshot?.html) {
    return status(tabId, 'ERR', snapshot?.error || 'Could not read the game. Try again.')
  }

  const response = await chrome.tabs.sendMessage(solver.id, {
    type: 'minesolver:import',
    html: snapshot.html,
  }, { frameId: 0 }).catch(() => null)
  if (!response?.accepted) {
    return status(tabId, 'LOAD', 'Refresh the solver tab, wait for it to load, then try again.')
  }
  return snapshot.hasCounter
    ? status(tabId, 'OK', 'Board sent to Minesweeper Solver.')
    : status(tabId, 'GRID', 'Board sent without a visible mine counter.')
}

chrome.action.onClicked.addListener(tab => {
  importBoard(tab).catch(() => {
    // The game tab may have closed during capture.
    status(tab.id, 'ERR', 'Could not import. Check site access and try again.').catch(() => {})
  })
})
