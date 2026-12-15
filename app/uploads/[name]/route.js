import { photoPath, readPhoto } from '../../../server/photos.js'
import { getRuntime } from '../../../server/runtime.js'
export async function GET(request, { params }) {
  const path = '/uploads/' + (await params).name
  if (!photoPath.test(path)) return new Response(null, { status: 404 })
  const { store } = await getRuntime()
  const photo = await readPhoto(store.db, path)
  if (!photo) return new Response(null, { status: 404 })
  return new Response(photo, {
    headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' },
  })
}
