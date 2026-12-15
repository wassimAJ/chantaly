import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { OwnerAuth } from '../server/auth.js'
import { httpError, openStore } from '../server/config.js'

process.umask(0o077)
if (!process.stdin.isTTY) throw Error('Run owner:setup in an interactive terminal.')
let store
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
  if (!process.env.DATABASE_URL)
    throw httpError(400, 'Set DATABASE_URL to the PostgreSQL database to manage.')
  const destination = new URL(process.env.DATABASE_URL)
  console.log('Owner database on ' + destination.hostname + destination.pathname)
  store = await openStore()
  const auth = await OwnerAuth.open(store.db)
  const reset = await auth.configured()
  if (
    reset &&
    (await ask(
      'This replaces the password and signs all devices out. Type RESET to continue (input hidden) ',
    )) !== 'RESET'
  )
    throw httpError(400, 'Cancelled. No changes made.')
  const password = await ask('New owner password (at least 12 characters, input hidden) ')
  if (password !== (await ask('Repeat password ')))
    throw httpError(400, 'Passwords differ. No changes made.')
  await auth.setPassword(password, reset)
  console.log('Owner password saved. Sign in at /owner.')
} catch (error) {
  console.error(error.status ? error.message : error.code || 'Check your database and try again.')
  process.exitCode = 1
} finally {
  input.close()
  await store?.close()
}
