import React, { useRef, useState } from 'react'
import { Check, Images, Search, Trash2, Upload, X } from 'lucide-react'
import { categories } from './shared'
import { Drawer } from './Drawer'
import './media.css'

const formats = ['image/jpeg', 'image/png', 'image/webp']
export const acceptedPhotos = formats.join(',')
const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's')
const unused = (item) => !item.products.length && !item.orderCount

// Decode one file at a time. No upload takes place while preparing a product draft.
export async function preparePhoto(file) {
  if (!formats.includes(file.type)) throw Error('Choose a JPG, PNG or WebP photo.')
  const image = new Image()
  const source = URL.createObjectURL(file)
  try {
    image.src = source
    await image.decode()
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    const context = canvas.getContext('2d')
    context.fillStyle = '#fffaf1'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    let url = canvas.toDataURL('image/jpeg', 0.86)
    if (url.length > 1900000) url = canvas.toDataURL('image/jpeg', 0.7)
    if (!url.startsWith('data:image/jpeg;base64,') || url.length > 1900000) throw Error()
    const name = file.name.trim().slice(0, 80) || 'Menu photo'
    return { id: 'draft-' + crypto.randomUUID(), url, name, staged: true }
  } catch {
    throw Error('This file could not be read. Choose another JPG, PNG or WebP.')
  } finally {
    URL.revokeObjectURL(source)
  }
}

export function PhotoGrid({ media, onChoose, selected, disabled }) {
  const [q, search] = useState('')
  const [filter, setFilter] = useState('')
  const keyword = q.trim().toLowerCase()
  const filtered = media.filter(
    (item) =>
      (!filter || (filter === 'unused' ? unused(item) : item.categories.includes(filter))) &&
      [item.name, ...item.products, ...item.categories].join(' ').toLowerCase().includes(keyword),
  )
  return (
    <>
      <div className="media-tools">
        <label className="owner-search">
          <Search size={17} />
          <input
            type="search"
            placeholder="Search photos or products"
            aria-label="Search photos"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select value={filter} aria-label="Filter photos" onChange={(e) => setFilter(e.target.value)}>
          <option value="">All photos</option>
          <option value="unused">Unused</option>
          <optgroup label="Product category">
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </optgroup>
        </select>
        <span role="status">{count(filtered.length, 'photo')}</span>
      </div>
      {filtered.length ? (
        <div className="media-grid">
          {filtered.map((item) => {
            const picked = selected?.includes(item.id)
            return (
              <button
                type="button"
                className="media-tile"
                key={item.id}
                aria-label={(selected ? 'Select ' : 'Preview ') + item.name}
                aria-pressed={picked}
                disabled={disabled?.(item)}
                onClick={() => onChoose(item)}
              >
                <span className="media-thumb">
                  <img src={item.url} alt="" loading="lazy" />
                  {picked && (
                    <span className="media-mark">
                      <Check size={16} />
                    </span>
                  )}
                </span>
                <b dir="auto" title={item.name}>
                  {item.name}
                </b>
                <small>
                  {unused(item)
                    ? 'Unused'
                    : [
                        item.products.length ? count(item.products.length, 'product') : '',
                        item.orderCount ? count(item.orderCount, 'order') : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                </small>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="owner-empty">
          <Images size={32} />
          {media.length ? (
            <>
              No photos match these filters.
              <button
                className="owner-outline"
                type="button"
                onClick={() => {
                  search('')
                  setFilter('')
                }}
              >
                Clear filters
              </button>
            </>
          ) : (
            <p>No photos yet. Upload photos here or add them when editing a product.</p>
          )}
        </div>
      )}
    </>
  )
}

// Confirm destructive actions separately from the product form. A button in this
// drawer can never submit the editor via the Enter key.
export function ConfirmRemoval({ kind, name, onDelete, onClose }) {
  const active = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    if (active.current) return
    active.current = true
    setBusy(true)
    setError('')
    try {
      await onDelete()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      active.current = false
    }
  }
  return (
    <Drawer title={'Delete ' + kind + '?'} busy={busy} onClose={onClose}>
      <div className="owner-drawer">
        <p>
          Permanently delete <b dir="auto">{name}</b>? This cannot be undone.
        </p>
        <p className="owner-info">
          {kind === 'product'
            ? 'Existing orders keep their item details. Photos stay in the media library.'
            : 'The photo will be removed from the media library.'}
        </p>
        {error && (
          <p className="owner-error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="primary wide" disabled={busy} onClick={remove}>
          <Trash2 size={17} />
          {busy ? 'Deleting…' : 'Delete permanently'}
        </button>
        <button type="button" className="owner-link" disabled={busy} onClick={onClose}>
          Cancel
        </button>
      </div>
    </Drawer>
  )
}

function MediaDetail({ item, remove, close }) {
  const [confirming, setConfirming] = useState(false)
  if (confirming && unused(item))
    return (
      <ConfirmRemoval
        kind="photo"
        name={item.name}
        onClose={() => setConfirming(false)}
        onDelete={async () => {
          await remove(item.id)
          close()
        }}
      />
    )
  const date = new Date(item.createdAt)
  return (
    <Drawer title="Photo details" onClose={close}>
      <div className="owner-drawer media-detail">
        <img src={item.url} alt={item.name} />
        <div>
          <h3 dir="auto">{item.name}</h3>
          {item.createdAt && !Number.isNaN(date.valueOf()) && (
            <small>
              Added{' '}
              {date.toLocaleDateString('en-US', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: 'Asia/Beirut',
              })}
            </small>
          )}
        </div>
        {unused(item) ? (
          <>
            <p className="owner-info">No products or orders use this photo.</p>
            <button
              type="button"
              className="owner-outline media-danger"
              onClick={() => setConfirming(true)}
            >
              <Trash2 size={16} />
              Delete photo
            </button>
          </>
        ) : (
          <>
            {!!item.products.length && (
              <section>
                <b>Used in {count(item.products.length, 'product')}</b>
                <small>Includes archived products</small>
                <ul>
                  {item.products.map((name, i) => (
                    <li dir="auto" key={i}>
                      {name}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="owner-info">
              {item.orderCount
                ? 'This photo is saved with ' +
                  count(item.orderCount, 'order') +
                  ' and cannot be deleted.'
                : 'Detach this photo from every product before deleting it.'}
            </p>
          </>
        )}
      </div>
    </Drawer>
  )
}

export function MediaLibrary({ media, upload, remove, inputRef }) {
  const [preview, setPreview] = useState('')
  const [progress, setProgress] = useState('')
  const [failures, setFailures] = useState([])
  const [message, setMessage] = useState('')
  const active = useRef(false)
  const item = media.find((row) => row.id === preview)
  async function uploadFiles(files) {
    if (!files.length || active.current) return
    active.current = true
    const failed = []
    const saved = new Set()
    setFailures([])
    setMessage('')
    try {
      for (const [index, file] of files.entries()) {
        setProgress('Uploading ' + (index + 1) + ' of ' + files.length + ' · ' + file.name)
        try {
          const photo = await preparePhoto(file)
          const result = await upload({ name: photo.name, image: photo.url })
          saved.add(result.id)
        } catch (error) {
          failed.push({ file, message: error.message })
          if (error.status === 401) return
        }
      }
      setFailures(failed)
      if (saved.size) setMessage(count(saved.size, 'photo') + ' ready in the library.')
    } finally {
      setProgress('')
      active.current = false
    }
  }

  return (
    <section className="media-library">
      <input
        ref={inputRef}
        type="file"
        accept={acceptedPhotos}
        aria-label="Upload library photos"
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files)
          event.target.value = ''
          uploadFiles(files)
        }}
      />
      <p className="owner-info">
        Reuse photos across menu items. Uploads stay in the library until you delete them.
      </p>
      {progress && (
        <Drawer title="Uploading photos" busy onClose={() => {}}>
          <p role="status" className="media-progress">
            {progress}
          </p>
        </Drawer>
      )}
      {message && (
        <p className="media-success" role="status">
          <Check size={17} />
          {message}
        </p>
      )}
      {!!failures.length && (
        <div className="media-failed" role="alert">
          <div className="owner-between">
            <b>{count(failures.length, 'upload')} failed</b>
            <button
              type="button"
              className="round"
              aria-label="Dismiss upload errors"
              onClick={() => setFailures([])}
            >
              <X size={17} />
            </button>
          </div>
          {failures.map(({ file, message }, i) => (
            <p key={i}>
              <b dir="auto">{file.name}</b> · {message}
            </p>
          ))}
          <button
            type="button"
            className="owner-outline"
            onClick={() => uploadFiles(failures.map((x) => x.file))}
          >
            <Upload size={15} />
            Retry failed uploads
          </button>
        </div>
      )}
      <PhotoGrid media={media} onChoose={(photo) => setPreview(photo.id)} />
      {item && <MediaDetail item={item} remove={remove} close={() => setPreview('')} />}
    </section>
  )
}
