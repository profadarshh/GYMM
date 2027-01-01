'use client'
import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { Sheet, useAction } from './Shared'

import { ImageEditor } from './ImageEditor'

type Popup = { slot?: number; id: string; publication?: string; active: boolean }
type Result = { popup: Popup | null; popups?: Popup[] }
function ads(result: Result) {
  return result.popups ?? (result.popup ? [{ ...result.popup, slot: 1 }] : [])
}

export function OpeningAd({ onOpen }: { onOpen: (open: boolean) => void }) {
  const [versions, setVersions] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const version = versions[index]
  const group = versions.join(',')
  const [zoom, setZoom] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    let active = true
    void api<Result>('popup', undefined, 6000)
      .then((result) => {
        const ids = ads(result)
          .filter((p) => p.active && p.publication)
          .map((p) => p.publication!)
        if (!active || !ids.length) return
        try {
          if (sessionStorage.getItem('dismissed-popup') === ids.join(',')) return
        } catch {}
        setVersions(ids)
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
      sessionStorage.setItem('dismissed-popup', group)
    } catch {}
    ref.current?.close()
    onOpen(false)
    setVersions([])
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
        {versions.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setZoom(false)
              setIndex((index + 1) % versions.length)
            }}
          >
            Next · {index + 1}/{versions.length}
          </button>
        )}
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
              if (!ref.current.open) ref.current.showModal()
              onOpen(true)
            }
          }}
          onError={() => {
            setZoom(false)
            setIndex(0)
            if (versions.length === 1) onOpen(false)
            setVersions(versions.filter((v) => v !== version))
          }}
        />
      </div>
    </dialog>
  )
}

export function PopupManager({ close }: { close: () => void }) {
  const [items, setItems] = useState<Popup[]>()
  const [slot, setSlot] = useState(1)
  const popup = items ? (items.find((p) => p.slot === slot) ?? null) : undefined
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
    setItems(ads(result))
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
      headers: { 'Content-Type': 'application/octet-stream', 'X-Popup-Id': id, 'X-Popup-Slot': String(slot) },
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
          await api('popup', { id, slot, action: op })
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
        {items && (
          <>
            <strong aria-live="polite">
              {items.length}/3 slots used · {items.filter((p) => p.active && p.publication).length} live
            </strong>
            <div className="cropButtons" aria-label="Advertisement slots">
              {[1, 2, 3].map((n) => {
                const ad = items.find((p) => p.slot === n)
                return (
                  <button
                    type="button"
                    key={n}
                    disabled={busy}
                    aria-pressed={n === slot}
                    onClick={() => {
                      if (slot === n || (file && !confirm('Discard this unsaved edit?'))) return
                      setSlot(n)
                      setProof('')
                      setStatus('empty')
                      setRevision((v) => v + 1)
                    }}
                  >
                    Ad {n} · {!ad ? 'Empty' : !ad.publication ? 'Draft' : ad.active ? 'Live' : 'Off'}
                  </button>
                )
              })}
            </div>
          </>
        )}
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
        {items && <ImageEditor key={revision} canvas={canvas} disabled={busy} onStatus={setStatus} />}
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
        {popup && <small>Replacing this ad takes only this slot offline until you publish.</small>}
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
