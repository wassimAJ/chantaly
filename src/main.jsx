import React, { lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './fonts.css'
import './base.css'
import './checkout.css'
import './owner.css'
import './access.css'
import Storefront from './Storefront'

const Management = lazy(() => import('./Management'))
const owner = location.pathname.replace(/\/$/, '') === '/owner'
createRoot(document.getElementById('root')).render(
  owner ? (
    <Suspense fallback={<div className="empty">Opening Chantaly…</div>}>
      <Management />
    </Suspense>
  ) : (
    <Storefront />
  ),
)
