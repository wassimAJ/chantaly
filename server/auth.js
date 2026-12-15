import { scrypt, randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { httpError } from './config.js'

const derive = promisify(scrypt)
const hash = (token) => createHash('sha256').update(token).digest('hex')
const ttl = 12 * 60 * 60
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
function token(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)chantaly_session=([a-f0-9]{64})(?:;|$)/)?.[1]
}

export class OwnerAuth {
  constructor(db) {
    this.db = db
    db.exec(`
   CREATE TABLE IF NOT EXISTS owner_account(
    id INTEGER PRIMARY KEY CHECK (id=1), salt TEXT NOT NULL, digest TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS owner_sessions(
    session_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL
   );
  `)
  }
  configured() {
    return !!this.db.prepare('SELECT 1 FROM owner_account WHERE id=1').get()
  }
  async setPassword(password, reset = false) {
    if (typeof password !== 'string' || password.trim().length < 12 || password.length > 256)
      throw httpError(400, 'Use a password between 12 and 256 characters.')
    const salt = randomBytes(24).toString('hex')
    const digest = await derive(password, salt, 64, options)
    this.db.exec('BEGIN IMMEDIATE')
    try {
      if (!reset && this.configured()) throw httpError(409, 'The owner account is already configured.')
      this.db
        .prepare('INSERT OR REPLACE INTO owner_account(id,salt,digest) VALUES(1,?,?)')
        .run(salt, digest.toString('hex'))
      this.db.exec('DELETE FROM owner_sessions; COMMIT')
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  async verify(password) {
    const row = this.db.prepare('SELECT * FROM owner_account WHERE id=1').get()
    if (!row || typeof password !== 'string' || password.length > 256) return false
    const digest = await derive(password, row.salt, 64, options)
    return (
      timingSafeEqual(digest, Buffer.from(row.digest, 'hex')) &&
      row.salt === this.db.prepare('SELECT salt FROM owner_account WHERE id=1').get()?.salt
    )
  }
  check(req) {
    const value = token(req)
    return (
      !!value &&
      !!this.db
        .prepare('SELECT 1 FROM owner_sessions WHERE session_hash=? AND expires>?')
        .get(hash(value), Date.now())
    )
  }
  setSession(req, res, secure, login) {
    const old = token(req)
    this.db
      .prepare('DELETE FROM owner_sessions WHERE session_hash=? OR expires<=?')
      .run(hash(old || ''), Date.now())
    const value = login ? randomBytes(32).toString('hex') : ''
    if (login)
      this.db.prepare('INSERT INTO owner_sessions VALUES(?,?)').run(hash(value), Date.now() + ttl * 1000)
    res.setHeader(
      'Set-Cookie',
      'chantaly_session=' +
        value +
        '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
        (login ? ttl : 0) +
        (secure ? '; Secure' : ''),
    )
  }
}
