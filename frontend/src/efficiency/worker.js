import { analyse } from './analyse.js'

self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await analyse(data.result, data.calculateZeros))
  } catch (error) {
    console.error(error)
    self.postMessage(null)
  }
}
