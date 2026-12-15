import React, { useState, useRef } from 'react'
import { ArrowUp, ArrowDown, Images, Replace, Star, Upload, X } from 'lucide-react'
import { Drawer } from './Drawer'
import { photo } from './shared'
import { PhotoGrid, acceptedPhotos, preparePhoto } from './Media'

const limit = 10

function initialPhotos(product, media) {
  if (product.mediaIds?.length) {
    return product.mediaIds.map(
      (id) =>
        media.find((item) => item.id === id) || {
          ...product.images?.find((item) => item.id === id),
          id,
          name: 'Menu photo',
        },
    )
  }
  if (!product.image) return []
  const known = media.find((item) => item.url === product.image)
  return [
    known || { id: 'original', name: 'Original menu photo', url: photo(product), legacy: product.image },
  ]
}

export function useProductGallery(product, media, upload) {
  const [photos, setPhotos] = useState(() => initialPhotos(product, media))
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [uploaded, setUploaded] = useState(false)
  const active = useRef(false)

  function update(next) {
    setError('')
    setPhotos(next)
  }

  async function stage(files, index) {
    if (active.current || !files.length) return
    const replacing = index != null
    const next = replacing ? [...photos] : photos.filter((item) => !item.legacy)
    if (!replacing && next.length + files.length > limit) {
      setError('Choose up to ' + (limit - next.length) + ' more photos for this product.')
      return
    }
    active.current = true
    setError('')
    const failures = []
    try {
      for (const [n, file] of files.entries()) {
        setProgress('Preparing photo ' + (n + 1) + ' of ' + files.length + '…')
        try {
          const entry = await preparePhoto(file)
          if (replacing) next[index] = entry
          else next.push(entry)
        } catch (err) {
          failures.push(file.name + ' · ' + err.message)
        }
      }
      if (failures.length < files.length) setPhotos(next)
      setError(failures.join(' '))
    } finally {
      active.current = false
      setProgress('')
    }
  }

  async function resolvePhotos() {
    const next = [...photos]
    const total = next.filter((photo) => photo.staged).length
    let uploadedCount = 0
    try {
      for (const [index, photo] of next.entries()) {
        if (!photo.staged) continue
        setProgress('Uploading photo ' + ++uploadedCount + ' of ' + total + '…')
        let saved
        try {
          saved = await upload({ name: photo.name, image: photo.url })
        } catch (err) {
          throw Error(photo.name + ' · ' + err.message + ' Save again to retry.')
        }
        // Remember successes immediately, even if a later upload or the product write fails.
        setUploaded(true)
        next[index] = saved
        setPhotos([...next])
      }
      const unique = next.filter((entry, i) => next.findIndex((x) => x.id === entry.id) === i)
      if (unique.length !== next.length) {
        setPhotos(unique)
        throw Error('Duplicate photos were combined. Review your choices and save again.')
      }
      return {
        image: next[0]?.legacy || '',
        mediaIds: next.filter((photo) => !photo.legacy).map((photo) => photo.id),
        images: undefined,
      }
    } finally {
      setProgress('')
    }
  }

  return { photos, update, stage, error, progress, uploaded, resolvePhotos }
}

function PhotoPicker({ media, photos, index, close, attach, stage }) {
  const [selection, setSelection] = useState([])
  const replacing = index != null
  const available = replacing ? 1 : limit - photos.filter((x) => !x.legacy).length
  const selected = selection.filter((id) => media.some((item) => item.id === id))
  const input = useRef(null)
  function toggle(item) {
    if (selected.includes(item.id)) setSelection(selected.filter((id) => id !== item.id))
    else setSelection(replacing ? [item.id] : [...selected, item.id])
  }
  return (
    <Drawer title={replacing ? 'Replace photo' : 'Choose photos'} onClose={close}>
      <div className="owner-drawer media-picker">
        {replacing && (
          <>
            <button type="button" className="owner-outline" onClick={() => input.current.click()}>
              <Upload size={16} />
              Choose new file
            </button>
            <input
              type="file"
              hidden
              ref={input}
              accept={acceptedPhotos}
              onChange={(event) => {
                const files = Array.from(event.target.files)
                if (!files.length) return
                close()
                stage(files, index)
              }}
            />
          </>
        )}
        <PhotoGrid
          media={media}
          selected={selected}
          onChoose={toggle}
          disabled={(item) =>
            photos.some((entry) => entry.id === item.id) ||
            (!replacing && selected.length >= available && !selected.includes(item.id))
          }
        />
        <div className="media-picker-footer">
          <small role="status">
            {selected.length} of {available} selected
          </small>
          <button
            className="primary"
            type="button"
            disabled={!selected.length}
            onClick={() => {
              const chosen = selected.map((id) => media.find((item) => item.id === id))
              attach(
                replacing
                  ? photos.map((photo, i) => (i === index ? chosen[0] : photo))
                  : [...photos.filter((x) => !x.legacy), ...chosen],
              )
              close()
            }}
          >
            {replacing ? 'Use this photo' : 'Use selected photos'}
          </button>
        </div>
      </div>
    </Drawer>
  )
}

export function ProductPhotos({ gallery, media }) {
  const { photos, update, stage, error, progress, uploaded } = gallery
  const [preview, setPreview] = useState(null)
  const [picker, setPicker] = useState(null)
  const input = useRef(null)
  const full = photos.length >= limit
  function move(from, to) {
    const next = [...photos]
    next.splice(to, 0, ...next.splice(from, 1))
    update(next)
  }
  return (
    <div className="media-editor">
      <div className="owner-between">
        <b>Product photos</b>
        <small>
          {photos.length} / {limit}
        </small>
      </div>
      {photos.map((entry, i) => (
        <div key={entry.id} className="media-line">
          <button
            type="button"
            className="media-view"
            aria-label={'Preview ' + entry.name}
            onClick={() => setPreview(entry)}
          >
            <img src={entry.url} alt="" />
          </button>
          <div className="media-name">
            <b title={entry.name} dir="auto">
              {entry.name}
            </b>
            <small>
              {[i === 0 ? 'Primary' : 'Photo ' + (i + 1), entry.staged ? 'New' : '']
                .filter(Boolean)
                .join(' · ')}
            </small>
          </div>
          <div className="media-actions">
            <button
              type="button"
              title="Make primary"
              aria-label={'Make primary ' + entry.name}
              className="media-star"
              disabled={i === 0}
              onClick={() => move(i, 0)}
            >
              <Star size={16} fill={i === 0 ? 'currentColor' : 'none'} />
            </button>
            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  title="Move up"
                  aria-label={'Move up ' + entry.name}
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp size={16} />
                </button>
                <button
                  type="button"
                  title="Move down"
                  aria-label={'Move down ' + entry.name}
                  disabled={i === photos.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown size={16} />
                </button>
              </>
            )}
            <button
              type="button"
              title="Replace"
              aria-label={'Replace ' + entry.name}
              onClick={() => setPicker({ index: i })}
            >
              <Replace size={16} />
            </button>
            <button
              type="button"
              title="Detach"
              aria-label={'Detach ' + entry.name}
              onClick={() => update(photos.filter((x) => x.id !== entry.id))}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      ))}
      {!full && (
        <div className="media-buttons">
          <input
            type="file"
            multiple
            ref={input}
            hidden
            accept={acceptedPhotos}
            onChange={(event) => {
              const files = Array.from(event.target.files)
              event.target.value = ''
              stage(files)
            }}
          />
          <button className="owner-outline" type="button" onClick={() => input.current.click()}>
            <Upload size={16} />
            Add photos
          </button>
          <button className="owner-outline" type="button" onClick={() => setPicker({})}>
            <Images size={16} />
            Browse library
          </button>
        </div>
      )}
      <small>
        {photos[0]?.legacy ? 'Adding photos replaces the original menu photo. ' : ''}
        {uploaded
          ? 'Uploaded photos stay in the library, even if you close this editor.'
          : 'New photos upload to the library when you save. The first photo appears on the menu.'}
      </small>
      {progress && (
        <p className="media-progress" role="status">
          {progress}
        </p>
      )}
      {error && (
        <p className="owner-error" role="alert">
          {error}
        </p>
      )}
      {preview && (
        <Drawer title="Photo preview" onClose={() => setPreview(null)}>
          <div className="owner-drawer media-detail">
            <img alt={preview.name} src={preview.url} />
            <b dir="auto">{preview.name}</b>
          </div>
        </Drawer>
      )}
      {picker && (
        <PhotoPicker
          media={media}
          photos={photos}
          index={picker.index}
          close={() => setPicker(null)}
          attach={update}
          stage={stage}
        />
      )}
    </div>
  )
}
