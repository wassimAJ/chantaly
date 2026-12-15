import { backup, DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { cpSync, existsSync } from 'node:fs'
import { dataDir, prepareDir, dbFile } from '../server/config.js'

if (process.env.TURSO_DATABASE_URL || process.env.VERCEL) {
  throw Error('This command only backs up a local database. Use the hosted database backup tools.')
}
process.umask(0o077)
const target = join('backups', new Date().toISOString().replaceAll(':', '-'))
const db = new DatabaseSync(dbFile, { readOnly: true })
try {
  prepareDir(target)
  await backup(db, join(target, 'chantaly.sqlite'))
  const uploads = join(dataDir, 'uploads')
  if (existsSync(uploads)) cpSync(uploads, join(target, 'uploads'), { recursive: true })
  const copy = new DatabaseSync(join(target, 'chantaly.sqlite'))
  try {
    if (copy.prepare("SELECT 1 FROM sqlite_schema WHERE name='owner_sessions'").get())
      copy.exec('DELETE FROM owner_sessions')
    if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
      throw Error('Backup integrity check failed.')
  } finally {
    copy.close()
  }
  console.log('Saved database and photos to ' + target)
} finally {
  db.close()
}
