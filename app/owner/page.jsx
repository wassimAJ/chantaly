import '../../src/owner.css'
import '../../src/ownerShell.css'
import '../../src/ownerForms.css'
import '../../src/access.css'
import Management from '../../src/Management'
import { needsHostedDatabase } from '../../server/config.js'

export const metadata = {
  title: 'Chantaly · Owner dashboard',
  robots: { index: false, follow: false },
}

export default function DashboardPage() {
  if (needsHostedDatabase())
    return (
      <main className="owner-auth">
        <section className="wrap empty">
          <h1>Owner dashboard</h1>
          <p>Connect the store database in Vercel to enable the dashboard and online orders.</p>
          <a href="/" className="back-menu">
            Back to shop
          </a>
        </section>
      </main>
    )
  return (
    <>
      <noscript>Enable JavaScript to access the dashboard.</noscript>
      <Management />
    </>
  )
}
