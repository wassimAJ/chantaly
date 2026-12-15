import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'
import { OwnerAuth } from '../server/auth.js'
import { dataDir, prepareDir, dbFile } from '../server/config.js'

process.umask(0o077)
if (!process.stdin.isTTY) throw Error('Run owner:setup in an interactive terminal.')
prepareDir(dataDir)
const db = new DatabaseSync(dbFile)
const auth = new OwnerAuth(db)
const input = createInterface({
  input: process.stdin,
  output: new Writable({
    write(chunk, encoding, done) {
      done()
    },
  }),
  terminal: true,
})
const ask = async (prompt) => {
  process.stdout.write(prompt)
  const answer = await input.question('')
  console.log()
  return answer
}
try {
  const reset = auth.configured()
  if (
    reset &&
    (await ask(
      'This replaces the password and signs all devices out. Type RESET to continue (input hidden) ',
    )) !== 'RESET'
  )
    throw Error('Cancelled. No changes made.')
  const password = await ask('New owner password (at least 12 characters, input hidden) ')
  if (password !== (await ask('Repeat password '))) throw Error('Passwords differ. No changes made.')
  await auth.setPassword(password, reset)
  console.log('Owner password saved. Sign in at /owner.')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  input.close()
  db.close()
}
