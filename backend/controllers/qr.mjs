import QR from 'qrcode'
import PDF from 'pdfkit'
import { auth } from '../models/accounts.mjs'
import { activePoster } from '../models/gym.mjs'
import { query } from '../database.mjs'
import { check } from '../security.mjs'
export async function poster(req, res) {
  const a = await auth(query, req.sid)
  check(a.role === 'admin', 'Owner only', 403)
  const qr = await activePoster()
  const png = await QR.toBuffer(qr.payload, { width: 1600 })
  const f = req.params.format
  check(['pdf', 'png', 'svg'].includes(f))
  res.attachment('attendance.' + f)
  if (f === 'png') return res.send(png)
  if (f === 'svg') return res.send(await QR.toString(qr.payload, { type: 'svg' }))
  const doc = new PDF({ size: 'A4' })
  doc.pipe(res)
  doc
    .font('Helvetica-Bold')
    .fontSize(26)
    .text(qr.name || 'Attendance QR', { align: 'center' })
    .moveDown()
    .fontSize(32)
    .text('SCAN TO CHECK IN', { align: 'center' })
    .image(png, 82, 205, { width: 430 })
    .font('Helvetica')
    .fontSize(16)
    .text('1. Open the member portal\n2. Tap Scan to Check In\n3. Scan this QR code', 82, 650, {
      align: 'center',
      width: 430,
      lineGap: 8,
    })
  doc.end()
}
