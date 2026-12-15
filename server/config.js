import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'

// Local databases live outside the application bundle and must never be traced by Next.
export const dataDir = resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || 'data')
export const dbFile = resolve(dataDir, 'chantaly.sqlite')
export function prepareDir(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
}
export function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

export function needsHostedDatabase() {
  return process.env.VERCEL === '1' && (!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN)
}

export async function openStore() {
  const { Store } = await import('./store.js')
  const url = process.env.TURSO_DATABASE_URL
  const authToken = process.env.TURSO_AUTH_TOKEN
  if (needsHostedDatabase())
    throw httpError(503, 'Online ordering is being set up. Contact Chantaly on WhatsApp.')
  if (url || authToken) {
    if (!url?.startsWith('libsql://') || !authToken)
      throw Error('Set both TURSO_DATABASE_URL (libsql://) and TURSO_AUTH_TOKEN.')
    return Store.open({ url, authToken })
  }
  prepareDir(dataDir)
  const seed = process.env.NODE_ENV === 'development' ? (await import('./menu.js')).sampleMenu : []
  return Store.open({ url: 'file:' + dbFile }, seed)
}
