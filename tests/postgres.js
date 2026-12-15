import { randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import pg from 'pg'

// Tests never use DATABASE_URL. Every fixture creates its own disposable database.
export async function createTestDatabase() {
  const local = await readFile('.env.test.local', 'utf8').catch((e) => {
    if (e.code !== 'ENOENT') throw e
    return ''
  })
  const url = new URL(
    process.env.TEST_DATABASE_URL ||
      parseEnv(local).TEST_DATABASE_URL ||
      'postgresql://127.0.0.1:5432/postgres',
  )
  if (
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.search ||
    !['postgres:', 'postgresql:'].includes(url.protocol)
  )
    throw Error('Use a local PostgreSQL connection without query parameters for TEST_DATABASE_URL.')
  const name = 'chantaly_test_' + randomUUID().replaceAll('-', '')
  const admin = new pg.Client({ connectionString: url.href })
  await admin.connect()
  try {
    await admin.query('CREATE DATABASE "' + name + '"')
  } catch (e) {
    await admin.end()
    throw e
  }
  async function close() {
    try {
      await admin.query('DROP DATABASE "' + name + '" WITH (FORCE)')
    } finally {
      await admin.end()
    }
  }
  url.pathname = '/' + name
  const client = new pg.Client({ connectionString: url.href })
  try {
    await client.connect()
    const root = 'prisma/migrations'
    for (const dir of (await readdir(root, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort())
      await client.query(await readFile(join(root, dir, 'migration.sql'), 'utf8'))
  } catch (e) {
    await close()
    throw e
  } finally {
    await client.end()
  }
  return { url: url.href, close }
}

export async function testDatabase(t) {
  const db = await createTestDatabase()
  t.after(db.close)
  return db.url
}
