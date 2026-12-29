import { data, gym, eligible } from '../models/session.js'
import { api } from '../models/api.js'
import { $, dlg, esc, btn, toast, modal } from '../views/components.js'
let stream
function stop() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
}
dlg.onclose = () => {
  stop()
  document.body.append($('output'))
}
window.addEventListener('pagehide', stop)
document.onvisibilitychange = () => {
  if (document.hidden && stream) {
    stop()
    dlg.close()
  }
}
export function locationFix() {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      ({ coords, timestamp }) =>
        resolve({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, time: timestamp }),
      () => reject(Error('Location unavailable. Enable precise location and retry.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    ),
  )
}
export async function scan(load) {
  if (!eligible()) return toast('A current membership is required to check in.')
  let pos = {}
  if (!data.localScan) {
    try {
      pos = await locationFix()
    } catch (e) {
      return toast(e.message || 'Allow location access to scan at the gym.')
    }
  }
  modal(
    'Scan to check in',
    '<video muted playsinline></video><p>' +
      (data.localScan ? 'Local network · GPS not required. ' : '') +
      'Centre the reception QR in the frame.</p>',
  )
  try {
    const video = $('video'),
      { default: decode } = await import('jsqr')
    const feed = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
    })
    if (!video.isConnected || !dlg.open) {
      feed.getTracks().forEach((t) => t.stop())
      return
    }
    video.srcObject = stream = feed
    await video.play()
    const c = document.createElement('canvas'),
      ctx = c.getContext('2d', { willReadFrequently: true })
    c.width = 600
    c.height = (600 * video.videoHeight) / video.videoWidth
    while (stream === feed) {
      ctx.drawImage(video, 0, 0, c.width, c.height)
      const code = decode(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height)
      if (code) {
        stop()
        video.hidden = true
        $('dialog p').textContent = data.localScan ? 'Checking QR…' : 'Checking location…'
        if (!dlg.open || !video.isConnected) return
        await api('scan', { ...pos, payload: code.data })
        dlg.close()
        toast(gym.name + ' · Checked in')
        await load()
        return
      }
      await new Promise((r) => setTimeout(r, 160))
    }
  } catch (e) {
    stop()
    if (dlg.open)
      modal(
        'Check-in unavailable',
        '<p>' +
          esc(e.name === 'Error' ? e.message : 'Allow camera access in a supported browser.') +
          '</p>' +
          btn('Retry', 'scan'),
      )
  }
}
