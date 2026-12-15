import React, { useRef, useState, useEffect, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'

export function useNotice() {
  const [notice, set] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  function announce(message, error = false) {
    clearTimeout(timer.current)
    set({ message, error })
    timer.current = setTimeout(() => set(null), error ? 6500 : 3000)
  }
  return [notice && <Notice value={notice} />, announce]
}

function Notice({ value }) {
  const [container, set] = useState(document.body)
  useLayoutEffect(() => {
    set(document.querySelector('dialog[open]') || document.body)
  }, [value])
  return createPortal(
    <div className="toast" role={value.error ? 'alert' : 'status'}>
      {value.message}
    </div>,
    container,
  )
}
