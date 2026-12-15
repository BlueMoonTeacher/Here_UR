import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'

// Cache Firebase Hosting's public web config locally without putting API
// keys in the repository. A local SDK config can also be supplied directly.
const path = new URL('../src/firebase-web.json', import.meta.url)
if (!existsSync(path)) {
  const response = await fetch('https://here-ur-13.web.app/__/firebase/init.json')
  if (!response.ok) throw new Error('Firebase web config unavailable (' + response.status + ')')
  const config = await response.json()
  if (config.projectId !== 'here-ur-13' || !config.apiKey || !config.appId) {
    throw new Error('Unexpected Firebase web config')
  }
  await writeFile(path, JSON.stringify(config, null, 2) + '\n', { flag: 'wx' })
}
