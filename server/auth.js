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
    return new OwnerAuth(db)
  }

  async configured() {
    return !!(await this.db.ownerAccount.findUnique({ where: { id: 1 }, select: { id: true } }))
  }

  async setPassword(password, reset = false) {
    if (typeof password !== 'string' || password.trim().length < 12 || password.length > 256)
      throw httpError(400, 'Use a password between 12 and 256 characters.')

    const prior =
      reset && (await this.db.ownerAccount.findUnique({ where: { id: 1 }, select: { salt: true } }))
    if (reset && !prior) throw httpError(409, 'Set up an owner account before resetting the password.')
    const salt = randomBytes(24).toString('hex')
    const digest = await derive(password, salt, 64, options)
    const data = { salt, digest: digest.toString('hex') }

    // Keep the expensive hash outside the transaction. Only the setup or reset
    // that won the write may revoke existing sessions.
    try {
      await this.db.$transaction(async (tx) => {
        if (reset) {
          const result = await tx.ownerAccount.updateMany({ where: { id: 1, salt: prior.salt }, data })
          if (!result.count)
            throw httpError(409, 'The password was changed during this reset. Try again.')
        } else {
          await tx.ownerAccount.create({ data: { id: 1, ...data } })
        }
        await tx.ownerSession.deleteMany({})
      })
    } catch (error) {
      if (error.code === 'P2002') throw httpError(409, 'The owner account is already configured.')
      throw error
    }
  }

  async verify(password) {
    if (typeof password !== 'string' || password.length > 256) return false
    const account = await this.db.ownerAccount.findUnique({ where: { id: 1 } })
    if (!account) return false
    const digest = await derive(password, account.salt, 64, options)
    const expected = Buffer.from(account.digest, 'hex')
    if (digest.length !== expected.length || !timingSafeEqual(digest, expected)) return false

    // A password reset may have completed while the hash was being computed.
    const current = await this.db.ownerAccount.findUnique({ where: { id: 1 }, select: { salt: true } })
    return current?.salt === account.salt
  }

  async check(request) {
    const value = token(request)
    if (!value) return false
    const session = await this.db.ownerSession.findUnique({
      where: { sessionHash: hash(value) },
      select: { expires: true },
    })
    return !!session && session.expires > new Date()
  }

  async setSession(request, secure, login) {
    const now = new Date()
    const value = login ? randomBytes(32).toString('hex') : ''
    const writes = [
      this.db.ownerSession.deleteMany({
        where: { OR: [{ sessionHash: hash(token(request) || '') }, { expires: { lte: now } }] },
      }),
    ]
    if (login)
      writes.push(
        this.db.ownerSession.create({
          data: { sessionHash: hash(value), expires: new Date(now.getTime() + ttl * 1000) },
        }),
      )
    await this.db.$transaction(writes)
    return (
      'chantaly_session=' +
      value +
      '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
      (login ? ttl : 0) +
      (secure ? '; Secure' : '')
    )
  }
}
