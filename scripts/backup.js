import { execFileSync } from 'node:child_process'
import { cpSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir, prepareDir, localDatabase } from '../server/config.js'

if (!localDatabase() || process.env.BLOB_READ_WRITE_TOKEN) {
  throw Error('Use this command with a local PostgreSQL database and disk uploads only.')
}
process.umask(0o077)
const target = join('backups', new Date().toISOString().replaceAll(':', '-'))
const db = new URL(process.env.DATABASE_URL)
const file = join(target, 'chantaly.dump')
prepareDir(target)
// Keep passwords out of process arguments. Restores should never revive sessions.
const env = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  PGHOST: db.hostname.replace(/^\[|\]$/g, ''),
  PGPORT: db.port || '5432',
  PGDATABASE: decodeURIComponent(db.pathname.slice(1)),
  PGUSER: decodeURIComponent(db.username) || process.env.USER,
  PGPASSWORD: decodeURIComponent(db.password),
}
execFileSync(
  'pg_dump',
  ['--no-password', '--format=custom', '--exclude-table-data=public."OwnerSession"', '--file', file],
  { env },
)
execFileSync('pg_restore', ['--list', file], { env })
const uploads = join(dataDir, 'uploads')
if (existsSync(uploads)) cpSync(uploads, join(target, 'uploads'), { recursive: true })
console.log('Saved a local database archive and local uploads to ' + target)
