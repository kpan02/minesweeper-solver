import { analyse, continueChord } from './analyse.js'

self.onmessage = async ({ data }) => {
  try {
    const { result, risky, previous } = data
    const pending = risky ? continueChord(previous, result) : null
    self.postMessage(pending ?? await analyse(result, false, risky))
  } catch (error) {
    console.error(error)
    self.postMessage(null)
  }
}
