import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'

export const dataDir = resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || 'data')
export function prepareDir(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
}
export function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

export function needsHostedDatabase() {
  return process.env.VERCEL === '1' && !process.env.DATABASE_URL
}

export function localDatabase() {
  const url = process.env.DATABASE_URL
  if (process.env.VERCEL || !url) return false
  const db = new URL(url)
  return ['127.0.0.1', 'localhost', '[::1]'].includes(db.hostname) && !db.searchParams.has('host')
}

export function allowLocalSetup() {
  return process.env.NODE_ENV === 'development' && localDatabase()
}

export async function openStore() {
  const { Store } = await import('./store.js')
  const url = process.env.DATABASE_URL
  if (!url) throw httpError(503, 'Online ordering is being set up. Contact Chantaly on WhatsApp.')
  if (!/^postgres(ql)?:\/\//.test(url)) throw Error('Set DATABASE_URL to a PostgreSQL connection.')
  const seed = allowLocalSetup() ? (await import('./menu.js')).sampleMenu : []
  return Store.open({ url }, seed)
}
