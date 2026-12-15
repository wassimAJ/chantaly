import { createTestDatabase } from './postgres.js'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { OwnerAuth } from '../server/auth.js'
import { sampleMenu } from '../server/menu.js'
import { Store } from '../server/store.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const cli = fileURLToPath(import.meta.resolve('next/dist/bin/next'))

// Use a dedicated environment so neither a deployment shell nor Next's .env files
// can route tests to a hosted store. The runner's own environment stays untouched.
function localEnv(dir, origin) {
  return {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    TMPDIR: tmpdir(),
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    NO_COLOR: '1',
    DATA_DIR: dir,
    DATABASE_URL: '',
    DATABASE_URL_UNPOOLED: '',
    BLOB_READ_WRITE_TOKEN: '',
    PUBLIC_ORIGIN: origin,
    VERCEL: '',
    VERCEL_URL: '',
    VERCEL_BRANCH_URL: '',
    VERCEL_PROJECT_PRODUCTION_URL: '',
    VERCEL_ENV: '',
  }
}

async function prepare(url, seed, password) {
  const store = await Store.open({ url }, seed)
  try {
    if (password !== undefined) {
      const auth = await OwnerAuth.open(store.db)
      await auth.setPassword(password)
    }
  } finally {
    await store.close()
  }
}

async function listen(dir, origin, hosted, url) {
  // The OS picks the port on bind so parallel test runs cannot claim the same port.
  const child = spawn(process.execPath, [cli, 'start', '-H', '127.0.0.1', '-p', '0'], {
    cwd: root,
    env: {
      ...localEnv(dir, origin),
      DATABASE_URL: url,
      ...(hosted
        ? { VERCEL: '1', VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'chantaly.example' }
        : {}),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const closed = new Promise((resolve) => child.once('close', resolve))
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
    const deadline = setTimeout(() => child.kill('SIGKILL'), 5000)
    try {
      await closed
    } finally {
      clearTimeout(deadline)
    }
  }

  let logs = ''
  const signal = AbortSignal.timeout(30_000)
  try {
    const base = await new Promise((resolve, reject) => {
      child.once('error', reject)
      child.once('close', (code) => reject(Error('Next.js exited during startup with code ' + code)))
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      const capture = (chunk) => {
        logs = (logs + chunk).slice(-4000)
        const url = logs.match(/Local:\s*(http:\/\/127\.0\.0\.1:\d+)\s/)
        if (url) resolve(url[1])
      }
      child.stdout.on('data', capture)
      child.stderr.on('data', capture)
    })
    // The CLI announces the port before the app has loaded the production build.
    const response = await fetch(base + '/favicon.svg', { signal, redirect: 'manual' })
    await response.arrayBuffer()
    if (!response.ok) throw Error('Next.js readiness check returned ' + response.status)
    return { base, stop }
  } catch (error) {
    await stop()
    throw new Error('Next.js test server failed to start.\n' + logs, { cause: error })
  }
}

export async function startNext({ seed = sampleMenu, origin = '', password, hosted = false } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'chantaly-next-'))
  let db
  const cleanup = async () => {
    await db?.close()
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  }
  try {
    if (!hosted) {
      db = await createTestDatabase()
      await prepare(db.url, seed, password)
    }
    const { base, stop } = await listen(dir, origin, hosted, db?.url || '')
    return {
      base,
      async close() {
        await stop()
        await cleanup()
      },
    }
  } catch (error) {
    await cleanup()
    throw error
  }
}
