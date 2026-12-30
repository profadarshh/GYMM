import PDF from 'pdfkit'
import writeXlsxFile from 'write-excel-file/node'
import { query } from '../database.mjs'
import { auth } from '../models/accounts.mjs'
import { audit } from '../models/audit.mjs'
import { check } from '../security.mjs'

const date = value => value == null || value === '' ? null : /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? String(value) : null
const safeCell = value => String(value ?? '').replace(/^([=+\-@])/, "'$1").replaceAll('"', '""')

async function rows(req) {
  const a = await auth(query, req.sid)
  check(a.role === 'admin', 'Owner only', 403, 'FORBIDDEN')
  const from = date(req.query.from), to = date(req.query.to)
  check(!req.query.from || from, 'Invalid from date')
  check(!req.query.to || to, 'Invalid to date')
  check(!from || !to || from <= to, 'The start date must be before the end date')
  const result = await query(
    `select a.name member,a.email,at.gym_date,at.checked_in_at,at.method
       from attendance at join accounts a on a.id=at.member_id
      where ($1::date is null or at.gym_date >= $1::date)
        and ($2::date is null or at.gym_date <= $2::date)
      order by at.gym_date desc,at.checked_in_at desc,at.id desc`,
    from,
    to,
  )
  await audit(query, a.id, 'export', null, null, { format: req.params.format, from, to, count: result.length })
  return result
}

export async function report(req, res) {
  const format = String(req.params.format || '').toLowerCase()
  check(['csv', 'xlsx', 'pdf'].includes(format), 'Unsupported export format', 400)
  const data = await rows(req)
  const filename = `attendance-${new Date().toISOString().slice(0, 10)}.${format}`
  if (format === 'csv') {
    const body = '\ufeff' + [['Member', 'Email', 'Date', 'Check-in time', 'Method'], ...data.map(row => [row.member, row.email, row.gym_date, row.checked_in_at.toISOString(), row.method])]
      .map(row => row.map(value => `"${safeCell(value)}"`).join(',')).join('\r\n')
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' }).send(body)
    return
  }
  if (format === 'xlsx') {
    const content = await writeXlsxFile([
      ['Member', 'Email', 'Date', 'Check-in time', 'Method'],
      ...data.map(row => [row.member, row.email, row.gym_date, row.checked_in_at.toISOString(), row.method]),
    ].map((row, index) => row.map(value => ({ value, fontWeight: index === 0 ? 'bold' : 'normal' }))), { columns: [35, 42, 18, 28, 16].map(width => ({ width })) }).toBuffer()
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' }).send(content)
    return
  }
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' })
  const pdf = new PDF({ margin: 40 })
  pdf.pipe(res)
  const [gym] = await query('select name from gym_settings limit 1')
  pdf.fontSize(18).text(gym?.name ? gym.name + ' — Attendance Report' : 'Attendance Report').moveDown()
  pdf.fontSize(9).text(`Generated ${new Date().toISOString()}`).moveDown()
  pdf.fontSize(10).text('Member | Email | Date | Method')
  for (const row of data) pdf.text(`${row.member} | ${row.email} | ${row.gym_date} | ${row.method}`)
  pdf.end()
}
