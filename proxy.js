import { NextResponse } from 'next/server'

export function proxy(request) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const dev = process.env.NODE_ENV === 'development'
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'" + (dev ? " 'unsafe-eval'" : ''),
    dev ? "style-src 'self' 'unsafe-inline'" : "style-src 'self' 'nonce-" + nonce + "'",
    "img-src 'self' blob: data: https://*.public.blob.vercel-storage.com",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    ...(dev ? ["connect-src 'self' ws: wss:"] : []),
  ].join('; ')
  const lang = /^\/ar(?:\/|$)/.test(request.nextUrl.pathname) ? 'ar' : 'en'
  const headers = new Headers(request.headers)
  headers.set('x-chantaly-lang', lang)
  headers.set('x-nonce', nonce)
  headers.set('Content-Security-Policy', policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set('Content-Security-Policy', policy)
  response.headers.set('Content-Language', lang)
  return response
}

export const config = {
  matcher: ['/', '/ar/:path*', '/menu/:path*', '/owner'],
}
