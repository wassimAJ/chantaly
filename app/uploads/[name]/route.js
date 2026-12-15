import { photoPath, readPhoto } from '../../../server/photos.js'
export async function GET(request, { params }) {
  const path = '/uploads/' + (await params).name
  if (!photoPath.test(path)) return new Response(null, { status: 404 })
  const photo = await readPhoto(path)
  if (!photo) return new Response(null, { status: 404 })
  return new Response(photo, {
    headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' },
  })
}
