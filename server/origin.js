import { httpError } from './config.js'

function deploymentOrigin() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
  const origin = process.env.PUBLIC_ORIGIN || (host && 'https://' + host)
  if (origin && (!origin.startsWith('https://') || new URL(origin).origin !== origin))
    throw Error('Use an HTTPS origin without a path or trailing slash for PUBLIC_ORIGIN.')
  return origin
}

export function publicOrigin(headers) {
  const origin = deploymentOrigin()
  if (origin) return origin
  const host = headers.get('host')
  if (!/^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/.test(host)) throw httpError(403, 'Unexpected host.')
  return 'http://' + host
}

export function checkWrite(request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  const expected = publicOrigin(request.headers)
  // Vercel also serves custom domains and per-branch preview aliases. In every
  // case the browser must be posting back to the same host it opened.
  const allowed = process.env.VERCEL === '1' ? 'https://' + host : expected
  if (origin !== allowed || host !== new URL(allowed).host)
    throw httpError(403, 'The request must come from this site.')
  return allowed.startsWith('https://')
}
