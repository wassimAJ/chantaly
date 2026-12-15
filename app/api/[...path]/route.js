import { createApi } from '../../../server/api.js'
import { getRuntime } from '../../../server/runtime.js'
import { needsHostedDatabase, allowLocalSetup } from '../../../server/config.js'

const handle = createApi(getRuntime, allowLocalSetup())

export async function GET(request) {
  if (needsHostedDatabase() && new URL(request.url).pathname === '/api/products')
    return Response.json([], { headers: { 'Cache-Control': 'no-store' } })
  return handle(request)
}

export { handle as POST, handle as PUT, handle as DELETE }
