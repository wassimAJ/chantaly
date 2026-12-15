import { openStore, needsHostedDatabase } from './config.js'
import { OwnerAuth } from './auth.js'

// Reuse connections within a running Next.js process, never cache catalog results.
let pending
export async function initRuntime(store) {
  try {
    const auth = await OwnerAuth.open(store.db)
    await store.db.execute(
      'CREATE TABLE IF NOT EXISTS product_images (path TEXT PRIMARY KEY, content BLOB NOT NULL)',
    )
    return { store, auth }
  } catch (error) {
    store.close()
    throw error
  }
}

export function getRuntime() {
  if (!pending) {
    pending = openStore()
      .then(initRuntime)
      .catch((error) => {
        pending = undefined
        throw error
      })
  }
  return pending
}

export async function getProducts() {
  if (needsHostedDatabase()) return []
  return (await getRuntime()).store.products()
}
