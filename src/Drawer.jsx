import React, { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X, ArrowLeft } from 'lucide-react'
export function Drawer({ title, children, onClose, onBack, busy = false }) {
  const el = useRef(null)
  useLayoutEffect(() => {
    const old = document.body.style.overflow
    const before = document.activeElement
    document.body.style.overflow = 'hidden'
    const dlg = el.current
    dlg.showModal()
    dlg.querySelector('.close-me')?.focus({ preventScroll: true })
    return () => {
      dlg.close()
      document.body.style.overflow = old
      before?.focus?.({ preventScroll: true })
    }
  }, [])
  const ar = document.documentElement.lang === 'ar'
  return createPortal(
    <dialog
      ref={el}
      className="drawer"
      aria-label={typeof title === 'string' ? title : 'Chantaly'}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      onClick={(e) => {
        if (!busy && e.target === el.current) onClose()
      }}
    >
      <div className="drawer-shell">
        <div className="drawer-title">
          {onBack && (
            <button
              type="button"
              disabled={busy}
              className="round"
              aria-label={ar ? 'رجوع' : 'Back'}
              onClick={onBack}
            >
              <ArrowLeft className="flip" size={21} />
            </button>
          )}
          <h2>{title}</h2>
          <button
            type="button"
            disabled={busy}
            className="round close-me"
            aria-label={ar ? 'إغلاق' : 'Close'}
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </div>
    </dialog>,
    document.body,
  )
}
