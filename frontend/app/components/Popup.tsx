'use client'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { Sheet, useAction } from './Shared'

type Popup = { id: string; publication?: string; active: boolean }
type Result = { popup: Popup | null }

export function OpeningAd({ onOpen }: { onOpen: (open: boolean) => void }) {
  const [version, setVersion] = useState('')
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let active = true
    void api<Result>('popup', undefined, 6000)
      .then(({ popup }) => {
        const id = popup?.publication
        if (!active || !id) return
        try {
          if (sessionStorage.getItem('dismissed-popup') === id) return
        } catch {}
        setVersion(id)
      })
      .catch(() => {})
    return () => {
      active = false
      onOpen(false)
    }
  }, [onOpen])
  if (!version) return null
  function close() {
    try {
      sessionStorage.setItem('dismissed-popup', version)
    } catch {}
    ref.current?.close()
    onOpen(false)
    setVersion('')
  }
  return (
    <dialog
      className="openingAd"
      ref={ref}
      aria-label="Gym advertisement"
      onCancel={(e) => e.preventDefault()}
    >
      <button aria-label="Close advertisement" onClick={close}>
        ×
      </button>
      <img
        alt="Gym advertisement"
        src={'/api/popup?image=' + encodeURIComponent(version)}
        onLoad={() => {
          if (ref.current) {
            ref.current.showModal()
            onOpen(true)
          }
        }}
        onError={() => setVersion('')}
      />
    </dialog>
  )
}

export function PopupManager({ close }: { close: () => void }) {
  const [popup, setPopup] = useState<Popup | null>()
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [invalid, setInvalid] = useState('')
  const { busy, error, run } = useAction()
  const id = popup?.id || 'none'
  async function load() {
    const result = await api<Result>('popup?preview=1')
    setPopup(result.popup)
    setFile(undefined)
  }
  useEffect(() => {
    void run(load)
  }, [])
  useEffect(() => {
    setInvalid('')
    setPreview('')
    if (!file) return
    if (file.size > 5242880) {
      setInvalid('Image exceeds 5 MB.')
      return
    }
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type)) {
      setInvalid('Choose JPEG, PNG or WebP.')
      return
    }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth,
        h = img.naturalHeight
      if (Math.min(w, h) < 32 || Math.max(w, h) > 8192 || w * h > 24000000)
        setInvalid('Use 32–8192 pixels per side and at most 24 megapixels.')
      else setPreview(url)
    }
    img.onerror = () => setInvalid('Cannot preview this image.')
    img.src = url
    return () => {
      img.onload = null
      img.onerror = null
      URL.revokeObjectURL(url)
    }
  }, [file])
  async function save() {
    if (!file || !preview) return
    let body: Blob = file
    if (file.size > 4000000) {
      const image = new Image()
      image.src = preview
      await image.decode()
      const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth * scale
      canvas.height = image.naturalHeight * scale
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      body = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(Error('Try a smaller image.'))),
          'image/webp',
          0.9,
        ),
      )
      if (body.size > 4000000) throw Error('Try a smaller image.')
    }
    const response = await fetch('/api/popup-upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Popup-Id': id },
      body,
    })
    if (!response.ok)
      throw Error((await response.json().catch(() => ({}))).error || 'Could not upload image.')
    await load()
  }
  const action = (op: string, label: string) => (
    <button
      className="btn outline"
      disabled={busy || !!file}
      onClick={() =>
        run(async () => {
          if (op === 'delete' && !confirm('Delete the opening advertisement?')) return
          await api('popup', { id, action: op })
          await load()
        })
      }
    >
      {label}
    </button>
  )
  const src =
    preview ||
    (!file && popup ? '/api/popup?preview=1&image=' + encodeURIComponent(popup.publication || id) : '')
  return (
    <Sheet title="Opening advertisement" close={close}>
      <div id="popupEditor" className="stack">
        <strong>
          {popup === undefined
            ? 'Loading…'
            : !popup
              ? 'No image'
              : !popup.publication
                ? 'Draft'
                : popup.active
                  ? 'Published · Active'
                  : 'Published · Inactive'}
        </strong>
        {src && <img className="popupPreview" src={src} alt="Advertisement preview" />}
        <label className="fileField">
          Advertisement image
          <input
            type="file"
            key={id}
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => setFile(e.target.files?.[0])}
          />
        </label>
        <small>
          JPEG, PNG or WebP up to 5 MB. Saving a replacement takes the old image offline until you publish.
        </small>
        <p role="alert">{invalid}</p>
        {error}
        <button className="btn" disabled={busy || !preview || popup === undefined} onClick={() => run(save)}>
          {popup ? 'Replace with draft' : 'Save draft'}
        </button>
        {popup && (
          <>
            {action('publish', popup.publication ? 'Republish' : 'Publish')}
            {popup.publication &&
              (popup.active ? action('deactivate', 'Deactivate') : action('activate', 'Activate'))}
            {action('delete', 'Delete advertisement')}
          </>
        )}
      </div>
    </Sheet>
  )
}
