'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { ArrowLeft, KeyRound, Eye, EyeOff } from 'lucide-react'
import { api, orderPayload } from './api'
import { useNotice } from './Notice'
import { blank } from './shared'
import Owner from './Owner'
import Checkout from './Checkout'

function Login({ setup, onLogin }) {
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = form.get('password')
    if (setup && form.get('confirm') !== password) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api(setup ? 'setup' : 'login', { password })
      await onLogin()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="owner-auth">
      <form onSubmit={submit}>
        <a className="auth-shop" href="/">
          <ArrowLeft size={16} />
          Back to shop
        </a>
        <img src="/assets/chef.webp" alt="Chantaly" />
        <h1>{setup ? 'Set up owner access' : 'Owner sign in'}</h1>
        <p>
          {setup
            ? 'Create a password for this local Chantaly dashboard. Use at least 12 characters.'
            : 'Sign in to manage Chantaly’s menu, orders and kitchen lists.'}
        </p>
        <label className="field">
          {setup ? 'New password' : 'Password'}
          <span className="password-box">
            <input
              type={visible ? 'text' : 'password'}
              name="password"
              minLength={setup ? 12 : 1}
              maxLength={256}
              required
              autoComplete={setup ? 'new-password' : 'current-password'}
            />
            <button
              type="button"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible((v) => !v)}
            >
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </span>
        </label>
        {setup && (
          <label className="field">
            Confirm password
            <input
              type={visible ? 'text' : 'password'}
              name="confirm"
              minLength={12}
              maxLength={256}
              autoComplete="new-password"
              required
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary wide">
          <KeyRound size={17} />
          {busy ? 'Please wait…' : setup ? 'Create password' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}

export default function Management() {
  const [data, setData] = useState(null)
  const [login, setLogin] = useState(null)
  const [offline, setOffline] = useState(false)
  const [phone, setPhone] = useState(null)
  const [notice, announce] = useNotice()
  const generation = useRef(0)
  const lock = useRef(false)
  const signIn = useCallback((setup) => {
    generation.current++
    setPhone(null)
    setData(null)
    setLogin({ setup })
    setOffline(false)
  }, [])
  const refresh = useCallback(async () => {
    if (lock.current) return false
    const token = ++generation.current
    try {
      const state = await api('owner')
      if (token !== generation.current) return false
      setData(state)
      setLogin(null)
      setOffline(false)
      return true
    } catch (err) {
      if (token === generation.current) {
        if (err.status === 401) signIn(!!err.setup)
        else setOffline(true)
      }
      return false
    }
  }, [signIn])
  useEffect(() => {
    refresh()
    return () => {
      generation.current++
    }
  }, [refresh])
  useEffect(() => {
    if (!data) return
    const update = () => {
      if (!document.hidden) refresh()
    }
    const timer = setInterval(update, 15000)
    window.addEventListener('focus', update)
    window.addEventListener('pageshow', update)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', update)
      window.removeEventListener('pageshow', update)
    }
  }, [!!data, refresh])
  // Invalidate any refresh that started before this write. Refreshes during it are
  // skipped so an older snapshot cannot overwrite a successful upload or deletion.
  async function write(key, path, body, method, removeId) {
    if (lock.current) throw Error('Wait for the current change to finish and try again.')
    lock.current = true
    generation.current++
    try {
      const saved = await api('owner/' + path, body, method)
      setData((current) => {
        if (!current) return current
        const list = current[key] || []
        if (removeId) return { ...current, [key]: list.filter((row) => row.id !== removeId) }
        const next = list.some((row) => row.id === saved.id)
          ? list.map((row) => (row.id === saved.id ? saved : row))
          : [saved, ...list]
        return { ...current, [key]: next }
      })
      return saved
    } catch (err) {
      if (err.status === 401) signIn(false)
      throw err
    } finally {
      lock.current = false
    }
  }

  async function save(key, record) {
    const isOrder = key === 'orders'
    try {
      const body = isOrder ? orderPayload(record, phone?.requestId) : record
      const saved = await write(key, key, body, isOrder && !record.id ? 'POST' : 'PUT')
      if (isOrder) setPhone(null)
      announce(isOrder ? saved.id + ' saved' : 'Menu updated')
      // Product edits and orders can both change a photo's usage count.
      void refresh()
      return true
    } catch (err) {
      if (err.status !== 401) announce(err.message, true)
      if (err.status === 409) void refresh()
      return false
    }
  }

  async function deleteProduct({ id, version }) {
    await write('products', 'products/delete', { id, version }, 'POST', id)
    announce('Product deleted')
    void refresh()
  }

  async function deleteMedia(id) {
    await write('media', 'media', { id }, 'DELETE', id)
    announce('Photo deleted')
  }

  async function logout() {
    if (lock.current) return false
    lock.current = true
    generation.current++
    try {
      await api('logout', {})
      signIn(false)
      return true
    } catch (error) {
      announce(error.message, true)
      return false
    } finally {
      lock.current = false
    }
  }
  return (
    <>
      {offline && (
        <div className="offline" role="alert">
          Could not refresh the dashboard. <button onClick={refresh}>Retry</button>
        </div>
      )}
      {login ? (
        <Login setup={login.setup} onLogin={refresh} />
      ) : data ? (
        <Owner
          {...data}
          saveOrder={(o) => save('orders', o)}
          saveProduct={(p) => save('products', p)}
          uploadMedia={(photo) => write('media', 'media', photo, 'POST')}
          deleteMedia={deleteMedia}
          deleteProduct={deleteProduct}
          onPhone={(o) => setPhone(o || { ...blank(true), requestId: crypto.randomUUID() })}
          onShop={() => location.assign('/')}
          onLogout={logout}
          onRefresh={refresh}
        />
      ) : (
        !offline && (
          <div className="empty" role="status">
            Loading dashboard…
          </div>
        )
      )}
      {phone && data && (
        <Checkout
          order={phone}
          products={data.products}
          staff
          onSave={(o) => save('orders', o)}
          onClose={() => setPhone(null)}
        />
      )}
      {notice}
    </>
  )
}
