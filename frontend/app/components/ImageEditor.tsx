'use client'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

const centered = { x: 0, y: 0, zoom: 1 }
const initial = { ...centered, turn: 0, ratio: 0 }
const clamp = (n: number) => Math.min(1, Math.max(-1, n))

export function ImageEditor({
  avatar = false,
  canvas,
  disabled,
  onStatus,
}: {
  avatar?: boolean
  canvas: RefObject<HTMLCanvasElement | null>
  disabled: boolean
  onStatus: (status: 'empty' | 'pending' | 'ready') => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [image, setImage] = useState<HTMLImageElement>()
  const [error, setError] = useState('')
  const [crop, setCrop] = useState(initial)
  const drag = useRef<{ left: number; top: number; x: number; y: number } | null>(null)
  const limit = avatar ? 8 : 5
  const { turn, ratio, x, y, zoom } = crop
  const w = image ? (turn % 2 ? image.naturalHeight : image.naturalWidth) : 1
  const h = image ? (turn % 2 ? image.naturalWidth : image.naturalHeight) : 1
  const aspect = avatar ? 1 : ratio || w / h
  const width = Math.min(w, h * aspect) / zoom
  const height = width / aspect
  const dx = (w - width) / 2
  const dy = (h - height) / 2

  function select(next?: File) {
    onStatus(next ? 'pending' : 'empty')
    setImage(undefined)
    setError('')
    setCrop(initial)
    setFile(next)
    if (input.current) input.current.value = ''
  }

  useEffect(() => {
    if (!file) return
    if (file.size > limit * 1048576) return setError('Image exceeds ' + limit + ' MB.')
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError('Choose a JPEG, PNG or WebP image.')
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img
      if (Math.min(w, h) < 32 || Math.max(w, h) > 8192 || w * h > 24000000)
        return setError('Use 32–8192 pixels per side and up to 24 megapixels.')
      setImage(img)
    }
    img.onerror = () => setError('Cannot read this image. Choose another photo.')
    img.src = url
    return () => {
      img.onload = img.onerror = null
      URL.revokeObjectURL(url)
    }
  }, [file, limit])

  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || !image) return
    const scale = avatar ? 256 / width : Math.min(1, 1920 / Math.max(width, height))
    el.width = Math.max(1, Math.round(width * scale))
    el.height = Math.max(1, Math.round(height * scale))
    const ctx = el.getContext('2d')
    if (!ctx) return setError('Image editing is unavailable in this browser.')
    if (avatar) {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, el.width, el.height)
    }
    ctx.scale(el.width / width, el.height / height)
    ctx.translate(width / 2 - x * dx, height / 2 - y * dy)
    ctx.rotate((turn * Math.PI) / 2)
    ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
    if (!avatar && Math.min(el.width, el.height) < 32) {
      setError('Zoom out or use a larger image.')
      onStatus('pending')
    } else {
      setError('')
      onStatus('ready')
    }
  }, [image, canvas, avatar, width, height, x, y, dx, dy, turn, onStatus])

  return (
    <fieldset className="cropTools" disabled={disabled}>
      <legend>{avatar ? 'Profile photo' : 'Advertisement image'}</legend>
      <input
        hidden
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => select(e.target.files?.[0])}
      />
      {image && (
        <>
          <div className="cropStage">
            <canvas
              ref={canvas}
              className={avatar ? 'roundCrop' : ''}
              role="img"
              aria-label={avatar ? 'Profile photo preview' : 'Advertisement preview'}
              onPointerDown={(e) => {
                if (disabled) return
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { left: e.clientX, top: e.clientY, x, y }
              }}
              onLostPointerCapture={() => {
                drag.current = null
              }}
              onPointerMove={(e) => {
                const start = drag.current
                if (!start || disabled || !e.currentTarget.hasPointerCapture(e.pointerId)) return
                const rect = e.currentTarget.getBoundingClientRect()
                setCrop({
                  ...crop,
                  x: dx > 0 ? clamp(start.x - ((e.clientX - start.left) * width) / rect.width / dx) : 0,
                  y: dy > 0 ? clamp(start.y - ((e.clientY - start.top) * height) / rect.height / dy) : 0,
                })
              }}
            />
          </div>
          <small>Drag the photo to reposition it. Zoom in to crop.</small>
          {!avatar && (
            <div className="cropButtons">
              {(
                [
                  ['Original', 0],
                  ['Square', 1],
                  ['Portrait', 4 / 5],
                  ['Wide', 16 / 9],
                ] as const
              ).map(([label, r]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={ratio === r}
                  onClick={() => setCrop({ ...crop, ...centered, ratio: r })}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {(['zoom', 'x', 'y'] as const).map(
            (key) =>
              (key === 'zoom' || (key === 'x' ? dx : dy) > 0.01) && (
                <label key={key}>
                  {key === 'zoom' ? 'Zoom' : key === 'x' ? 'Horizontal' : 'Vertical'}
                  <input
                    type="range"
                    min={key === 'zoom' ? 1 : -1}
                    max={key === 'zoom' ? 4 : 1}
                    step="0.01"
                    value={crop[key]}
                    onChange={(e) => setCrop({ ...crop, [key]: Number(e.target.value) })}
                  />
                </label>
              ),
          )}
          <div className="cropButtons">
            <button type="button" onClick={() => setCrop({ ...crop, ...centered, turn: (turn + 1) % 4 })}>
              Rotate 90°
            </button>
            <button type="button" onClick={() => setCrop(initial)}>
              Reset
            </button>
          </div>
        </>
      )}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="cropButtons">
        <button type="button" onClick={() => input.current?.click()}>
          {file ? 'Choose another' : 'Choose image'}
        </button>
        {file && (
          <button type="button" onClick={() => select()}>
            Discard
          </button>
        )}
      </div>
      <small>JPEG, PNG or WebP · up to {limit} MB</small>
    </fieldset>
  )
}
