import L from 'leaflet'
import { $, dlg, modal, btn } from '../views/components.js'
import { locationFix } from './scanner.js'

export function openLocationMap() {
  if (!document.querySelector('link[data-map-style]')) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'; link.href = '/leaflet.css'; link.dataset.mapStyle = 'true'
    document.head.append(link)
  }
  const form = $('form[data-op=settings]')
  const lat = form.elements.lat, lon = form.elements.lon
  let chosen = lat.value !== '' && lon.value !== ''
  let point = chosen ? [+lat.value, +lon.value] : [19.80216, 72.747688]
  modal('Choose your gym location', '<p>Tap the gym entrance on the map. You can pan and zoom to find it.</p><div id="gym-map" aria-label="Gym location map"></div><p id="map-status" role="status"></p><label>Check-in radius (metres)<input id="map-radius" type="number" min="10" max="2000" value="120"></label><div class="actions">' + btn('Use my current location', 'map-current') + btn('Use map centre', 'map-centre') + btn('Use this location', 'map-confirm', '', 'primary') + '</div>')
  const radius = $('#map-radius'), status = $('#map-status')
  radius.value = form.elements.radius.value || '120'
  const map = L.map('gym-map').setView(point, chosen ? 17 : 14)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).on('tileerror',()=>{status.textContent='Map tiles could not load. Check your connection or use your current location.'}).addTo(map)
  const marker = L.circleMarker(point,{radius:8,color:'#124c3e',fillOpacity:1}).addTo(map)
  const circle = L.circle(point,{radius:+radius.value,color:'#124c3e',fillOpacity:.12}).addTo(map)
  const select = p => {point=[p.lat,p.lng]; chosen=true; marker.setLatLng(point);circle.setLatLng(point);status.textContent='Location selected. Adjust the radius, then confirm.'}
  map.on('click',e=>select(e.latlng))
  radius.oninput=()=>{if(radius.checkValidity()) circle.setRadius(+radius.value)}
  const handler = async e => {
    const button=e.target.closest('button'); if(!button)return
    if(!button.dataset.k?.startsWith('map-'))return
    e.stopPropagation();button.disabled=true
    try {
      if(button.dataset.k==='map-current'){ const p=await locationFix(); if(!dlg.open)return; select({lat:p.lat,lng:p.lon});map.setView(point,17) }
      if(button.dataset.k==='map-centre') select(map.getCenter())
      if(button.dataset.k==='map-confirm'){
        if(!chosen){status.textContent='Select the gym entrance first.';return}
        if(!radius.reportValidity())return
        lat.value=point[0].toFixed(6);lon.value=point[1].toFixed(6);form.elements.radius.value=radius.value;form.dataset.dirty='1';dlg.close()
      }
    } catch {status.textContent='Could not get your location. Allow location access or tap the map.'}
    finally {button.disabled=false}
  }
  dlg.addEventListener('click',handler)
  dlg.addEventListener('close',()=>{map.remove();dlg.removeEventListener('click',handler)}, {once:true})
  requestAnimationFrame(()=>map.invalidateSize())
}
