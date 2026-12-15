import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'

export const dataDir = resolve(process.env.DATA_DIR || 'data')
export const dbFile = resolve(dataDir, 'chantaly.sqlite')
export function prepareDir(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
}
export function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}
