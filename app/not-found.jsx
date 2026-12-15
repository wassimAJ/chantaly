import { headers } from 'next/headers'

export default async function NotFound() {
  const ar = (await headers()).get('x-chantaly-lang') === 'ar'
  return (
    <main className="wrap empty">
      <h1>{ar ? 'الصفحة غير متاحة' : 'Page unavailable'}</h1>
      <a className="back-menu" href={ar ? '/ar' : '/'}>
        {ar ? 'العودة إلى قائمة شانتالي' : 'Return to the Chantaly menu'}
      </a>
    </main>
  )
}
