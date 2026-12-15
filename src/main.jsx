import React, { lazy, Suspense } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './fonts.css'
import './base.css'
import './checkout.css'
import './owner.css'
import './access.css'
import Storefront from './Storefront'

const Management = lazy(() => import('./Management'))
const root = document.getElementById('root')
const state = document.getElementById('storefront-state')
if (state) {
  const props = JSON.parse(state.textContent)
  hydrateRoot(root, <Storefront {...props} />)
} else {
  createRoot(root).render(
    <Suspense fallback={<div className="empty">Opening Chantaly…</div>}>
      <Management />
    </Suspense>,
  )
}
