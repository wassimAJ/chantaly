const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
]
export default {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['@prisma/client', '@prisma/adapter-pg', 'pg', 'sharp'],
  outputFileTracingExcludes: {
    '/*': ['./data/**', './backups/**', './test-results/**', './.env*', './dist/**'],
  },
  // Send metadata with the initial document for every client, including link previews.
  htmlLimitedBots: /.*/,
  async redirects() {
    return [{ source: '/index.html', destination: '/', permanent: true }]
  },
  async headers() {
    return [
      { source: '/:path*', headers },
      { source: '/owner', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/api/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
    ]
  },
}
