import { useEffect, useState, useRef } from 'react'
import type { Gym } from '../lib/api'
import 'leaflet/dist/leaflet.css'

export default function LocationFields({
  gym,
  locating,
  setLocating,
}: {
  gym: Gym
  locating: boolean
  setLocating: (v: boolean) => void
}) {
  const [lat, x] = useState(String(gym.latitude ?? '')),
    [lon, y] = useState(String(gym.longitude ?? ''))
  const [radius, setRadius] = useState(String(gym.radius_m ?? 100))
  const [message, tell] = useState('Use the device GPS or enter coordinates.')
  const [open, show] = useState(false)
  const canvas = useRef<HTMLDivElement>(null)
  const sync = useRef<((lat: string, lon: string, radius: string) => void) | null>(null)
  function pin(a: number, b: number) {
    x(a.toFixed(6))
    y(b.toFixed(6))
  }
  function locate() {
    const node = canvas.current
    if (!navigator.geolocation) return tell('Location unavailable. Enter coordinates manually.')
    setLocating(true)
    tell('Finding device location…')
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (!node?.isConnected) return
        pin(c.latitude, c.longitude)
        tell('Location found. Accuracy ±' + Math.ceil(c.accuracy) + ' m. Save changes to confirm.')
        setLocating(false)
      },
      (e) => {
        if (!node?.isConnected) return
        tell(
          e.code === 1
            ? 'Allow location access or enter coordinates manually.'
            : 'Check GPS and try again or enter coordinates manually.',
        )
        setLocating(false)
      },
      { maximumAge: 0, timeout: 15000, enableHighAccuracy: true },
    )
  }
  const current = useRef([lat, lon, radius] as const)
  useEffect(() => {
    current.current = [lat, lon, radius]
    sync.current?.(lat, lon, radius)
  }, [lat, lon, radius])
  useEffect(() => {
    if (!open) return
    let disposed = false,
      remove = () => {}
    import('leaflet')
      .then(({ default: L }) => {
        if (disposed || !canvas.current) return
        const map = L.map(canvas.current).setView([20, 78], 4)
        remove = () => map.remove()
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        })
          .on('tileerror', () => {
            if (!disposed) tell('Map tiles unavailable. GPS and manual fields still work.')
          })
          .addTo(map)
        const marker = L.marker([0, 0], {
          draggable: true,
          title: 'Gym location',
          icon: L.divIcon({ className: 'gymPin', iconSize: [20, 20] }),
        })
        const ring = L.circle([0, 0], { interactive: false })
        const choose = ({ lat, lng }: import('leaflet').LatLng) => {
          pin(lat, lng)
          tell('Pin moved. Save changes to confirm.')
        }
        marker.on('dragend', () => choose(marker.getLatLng().wrap()))
        map.on('click', (e) => choose(e.latlng.wrap()))
        sync.current = (a, b, r) => {
          if (!a || !b || Math.abs(+a) > 90 || Math.abs(+b) > 180) {
            ring.remove()
            marker.remove()
            return
          }
          const center = L.latLng(+a, +b)
          ring
            .setLatLng(center)
            .setRadius(Math.max(10, Math.min(+r, 1000)))
            .addTo(map)
          marker.setLatLng(center).addTo(map)
          map.fitBounds(ring.getBounds(), { padding: [20, 20], maxZoom: 18, animate: false })
        }
        sync.current(...current.current)
      })
      .catch(() => tell('Map unavailable. Enter coordinates manually.'))
    return () => {
      disposed = true
      sync.current = null
      remove()
    }
  }, [open])
  return (
    <>
      <div className="locationTools">
        <span>
          <strong>Gym location</strong>
          <small role="status">{message}</small>
        </span>
        <button type="button" className="btn outline" disabled={locating} onClick={locate}>
          {locating ? 'Finding…' : 'Use current location'}
        </button>
        <button type="button" className="link" aria-expanded={open} onClick={() => show(!open)}>
          {open ? 'Hide map' : 'Show map'}
        </button>
      </div>
      <div hidden={!open}>
        <p className="hint">Tap the map or drag the pin. The circle shows the check-in radius.</p>
        <div className="gymMap" ref={canvas} />
      </div>
      <label>
        Latitude
        <input
          name="lat"
          type="number"
          min="-90"
          max="90"
          step="any"
          required={!!lon}
          value={lat}
          onChange={(e) => x(e.target.value)}
        />
      </label>
      <label>
        Longitude
        <input
          name="lon"
          type="number"
          min="-180"
          max="180"
          step="any"
          required={!!lat}
          value={lon}
          onChange={(e) => y(e.target.value)}
        />
      </label>
      <label>
        Check-in radius (m)
        <input
          name="radius"
          type="number"
          min="10"
          max="1000"
          required
          value={radius}
          onChange={(e) => setRadius(e.target.value)}
        />
      </label>
      <label>
        GPS accuracy (m)
        <input name="accuracy" type="number" min="1" max="500" required defaultValue={gym.accuracy} />
      </label>
    </>
  )
}
