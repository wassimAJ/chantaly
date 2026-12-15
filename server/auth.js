import { scrypt, randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { httpError } from './config.js'

const derive = promisify(scrypt)
const hash = (token) => createHash('sha256').update(token).digest('hex')
const ttl = 12 * 60 * 60
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }

function token(request) {
  return request.headers.get('cookie')?.match(/(?:^|;\s*)chantaly_session=([a-f0-9]{64})(?:;|$)/)?.[1]
}

export class OwnerAuth {
  constructor(db) {
    this.db = db
  }

  static async open(db) {
    await db.batch(
      [
        'CREATE TABLE IF NOT EXISTS owner_account (id INTEGER PRIMARY KEY CHECK (id=1), salt TEXT NOT NULL, digest TEXT NOT NULL)',
        'CREATE TABLE IF NOT EXISTS owner_sessions (session_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)',
      ],
      'write',
    )
    return new OwnerAuth(db)
  }

  async configured() {
    const result = await this.db.execute('SELECT 1 FROM owner_account WHERE id=1')
    return result.rows.length > 0
  }

  async setPassword(password, reset = false) {
    if (typeof password !== 'string' || password.trim().length < 12 || password.length > 256)
      throw httpError(400, 'Use a password between 12 and 256 characters.')
    const salt = randomBytes(24).toString('hex')
    const digest = await derive(password, salt, 64, options)

    // One transaction covers both the password and session revocation. A competing
    // first-time setup cannot overwrite the account or log out the winning owner.
    const [saved] = await this.db.batch(
      [
        {
          sql: 'INSERT INTO owner_account(id,salt,digest) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET salt=excluded.salt,digest=excluded.digest WHERE ?',
          args: [salt, digest.toString('hex'), reset ? 1 : 0],
        },
        {
          sql: 'DELETE FROM owner_sessions WHERE EXISTS (SELECT 1 FROM owner_account WHERE id=1 AND salt=?)',
          args: [salt],
        },
      ],
      'write',
    )
    if (!saved.rowsAffected) throw httpError(409, 'The owner account is already configured.')
  }

  async verify(password) {
    if (typeof password !== 'string' || password.length > 256) return false
    const {
      rows: [account],
    } = await this.db.execute('SELECT salt,digest FROM owner_account WHERE id=1')
    if (!account) return false
    const digest = await derive(password, account.salt, 64, options)
    const expected = Buffer.from(account.digest, 'hex')
    if (digest.length !== expected.length || !timingSafeEqual(digest, expected)) return false

    // A password reset may have completed while the hash was being computed.
    const current = await this.db.execute('SELECT salt FROM owner_account WHERE id=1')
    return current.rows[0]?.salt === account.salt
  }

  async check(request) {
    const value = token(request)
    if (!value) return false
    const result = await this.db.execute({
      sql: 'SELECT 1 FROM owner_sessions WHERE session_hash=? AND expires>?',
      args: [hash(value), Date.now()],
    })
    return result.rows.length > 0
  }

  async setSession(request, secure, login) {
    const now = Date.now()
    const value = login ? randomBytes(32).toString('hex') : ''
    const writes = [
      {
        sql: 'DELETE FROM owner_sessions WHERE session_hash=? OR expires<=?',
        args: [hash(token(request) || ''), now],
      },
    ]
    if (login)
      writes.push({
        sql: 'INSERT INTO owner_sessions(session_hash,expires) VALUES(?,?)',
        args: [hash(value), now + ttl * 1000],
      })
    await this.db.batch(writes, 'write')
    return (
      'chantaly_session=' +
      value +
      '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
      (login ? ttl : 0) +
      (secure ? '; Secure' : '')
    )
  }
}
