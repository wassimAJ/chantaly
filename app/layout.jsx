import { headers } from 'next/headers'
import '../src/fonts.css'
import '../src/base.css'
import '../src/checkout.css'
import '../src/owner.css'
import '../src/access.css'

export const viewport = { themeColor: '#8c1d28' }

export const metadata = {
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48 64x64 256x256' },
      { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
      { url: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export default async function RootLayout({ children }) {
  const ar = (await headers()).get('x-chantaly-lang') === 'ar'
  return (
    <html lang={ar ? 'ar' : 'en'} dir={ar ? 'rtl' : 'ltr'}>
      <body>{children}</body>
    </html>
  )
}
