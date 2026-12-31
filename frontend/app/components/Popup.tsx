'use client'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { Sheet, useAction } from './Shared'

import { ImageEditor } from './ImageEditor'

type Popup = { id: string; publication?: string; active: boolean }
type Result = { popup: Popup | null }

export function OpeningAd({ onOpen }: { onOpen: (open: boolean) => void }) {
  const [version, setVersion] = useState('')
  const [zoom, setZoom] = useState(false)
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
      <div className="adTools">
        <button type="button" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
          {zoom ? 'Fit image' : 'Zoom in'}
        </button>
        <a href={'/api/popup?image=' + encodeURIComponent(version)} download="gym-offer.webp">
          Save image
        </a>
        <button aria-label="Close advertisement" onClick={close}>
          ×
        </button>
      </div>
      <div className={'adViewport' + (zoom ? ' enlarged' : '')}>
        <img
          onClick={() => setZoom(!zoom)}
          alt="Gym advertisement"
          src={'/api/popup?image=' + encodeURIComponent(version)}
          onLoad={() => {
            if (ref.current) {
              ref.current.showModal()
              onOpen(true)
            }
          }}
          onError={() => {
            onOpen(false)
            setVersion('')
          }}
        />
      </div>
    </dialog>
  )
}

export function PopupManager({ close }: { close: () => void }) {
  const [popup, setPopup] = useState<Popup | null>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'empty' | 'pending' | 'ready'>('empty')
  const [revision, setRevision] = useState(0)
  const [proof, setProof] = useState('')
  const [phone, setPhone] = useState(true)
  const file = status !== 'empty'
  const { busy, error, run } = useAction()
  const id = popup?.id || 'none'
  async function load() {
    const result = await api<Result>('popup?preview=1')
    setPopup(result.popup)
    setStatus('empty')
    setRevision((n) => n + 1)
  }
  useEffect(() => {
    void run(load)
  }, [])
  async function save() {
    const el = canvas.current
    if (!el || status !== 'ready') return
    if (Math.min(el.width, el.height) < 32) throw Error('Choose a larger photo or zoom out.')
    const body = await new Promise<Blob>((resolve, reject) =>
      el.toBlob((blob) => (blob ? resolve(blob) : reject(Error('Try another image.'))), 'image/webp', 0.9),
    )
    if (body.size > 4000000) throw Error('Try a smaller image.')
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
    !file && popup ? '/api/popup?preview=1&image=' + encodeURIComponent(popup.publication || id) : ''
  return (
    <Sheet title="Opening advertisement" close={close}>
      <div id="popupEditor" className="stack">
        <strong>
          {file
            ? 'Unsaved image'
            : popup === undefined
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
        <ImageEditor key={revision} canvas={canvas} disabled={busy} onStatus={setStatus} />
        {(src || status === 'ready') && (
          <button
            type="button"
            className="btn outline"
            onClick={() => setProof(canvas.current?.toDataURL('image/webp', 0.9) || src)}
          >
            Preview advertisement
          </button>
        )}
        {proof && (
          <Sheet title="Advertisement preview" close={() => setProof('')}>
            <div className="cropButtons">
              <button aria-pressed={phone} onClick={() => setPhone(true)}>
                Phone
              </button>
              <button aria-pressed={!phone} onClick={() => setPhone(false)}>
                Desktop
              </button>
            </div>
            <div className={'posterProof ' + (phone ? 'portrait' : 'landscape')}>
              <img src={proof} alt="Advertisement layout" />
            </div>
          </Sheet>
        )}
        <small>Saving a replacement takes the old image offline until you publish.</small>
        {error}
        <button
          className="btn"
          disabled={busy || status !== 'ready' || popup === undefined}
          onClick={() => run(save)}
        >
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
