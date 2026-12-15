import { createApi } from '../../../server/api.js'
import { getRuntime } from '../../../server/runtime.js'
import { needsHostedDatabase } from '../../../server/config.js'

const localSetup =
  process.env.NODE_ENV === 'development' && !process.env.TURSO_DATABASE_URL && !process.env.VERCEL
const handle = createApi(getRuntime, localSetup)

export async function GET(request) {
  if (needsHostedDatabase() && new URL(request.url).pathname === '/api/products')
    return Response.json([], { headers: { 'Cache-Control': 'no-store' } })
  return handle(request)
}

export { handle as POST, handle as PUT }
