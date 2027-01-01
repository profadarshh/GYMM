import sharp from 'sharp'
import { query, tx } from '../database.mjs'
import { auth } from '../models/accounts.mjs'
import { audit } from '../models/audit.mjs'
import { check } from '../security.mjs'
import { readImage, removeImage, storePopup } from '../services/r2.mjs'

const owner = async (q, sid) => check((await auth(q, sid)).role === 'admin', 'Owner only', 403)
const current = ' from advertisements where popup_image is not null'
const fields = 'id,active,publication,updated_at,popup_slot as slot'

export async function popup(req, res) {
  const preview = req.query.preview === '1'
  if (preview) await owner(query, req.sid)
  const image = req.query.image
  const where=current+(preview?'':' and active and publication is not null')
  if(!image){
    const popups=await query('select '+fields+where+' order by popup_slot')
    return res.json({popup:popups[0]||null,popups})
  }
  const [row]=await query('select '+fields+',popup_image'+where+' and coalesce(publication,id)::text=$1',image)
  check(row && image === (row.publication || row.id), 'Image unavailable', 404)
  const ref = row.popup_image
  const bytes = ref.startsWith('r2:') ? await (await readImage(ref))?.arrayBuffer() :
    Buffer.from(ref.split(',')[1], 'base64')
  if (!bytes) console.error('Popup object unavailable', row.id)
  check(bytes, 'Image unavailable', 503)
  res.type('image/webp').send(Buffer.from(bytes))
}

export async function authorizeUpload(req, res, next) {
  await owner(query, req.sid)
  next()
}

async function encode(input) {
  check(Buffer.isBuffer(input) && input.length && input.length <= 5 * 1024 ** 2, 'Choose an image up to 5 MB')
  try {
    const image = sharp(input, { limitInputPixels: 24000000, failOn: 'warning' })
    const meta = await image.metadata()
    if (['png','jpeg','webp'].includes(meta.format) && !(meta.pages > 1) &&
        [meta.width,meta.height].every(n => n >= 32 && n <= 8192))
      return await image.rotate().resize(1920,1920,{ fit:'inside', withoutEnlargement:true }).webp({ quality:90 }).toBuffer()
  } catch { /* Report invalid input without exposing decoder details. */ }
  check(false, 'Choose a valid static JPEG, PNG or WebP, 32–8192 pixels per side, up to 24 megapixels.')
}

async function cleanup(ref) {
  if (ref) await removeImage(ref).catch(() => console.error('Popup storage cleanup failed'))
}

export async function managePopup(req, res) {
  const upload = req.path === '/popup-upload'
  const action = upload ? 'upload' : req.body?.action
  const expected = upload ? req.get('x-popup-id') : req.body?.id
  const slot=Number(upload?(req.get('x-popup-slot')??1):(req.body?.slot??1))
  check(Number.isInteger(slot)&&slot>=1&&slot<=3,'Choose ad slot 1, 2 or 3.')
  let fresh, old
  try {
    if (upload) fresh = await storePopup(await encode(req.body))
    await tx(async q => {
      await owner(q, req.sid)
      await q('select id from gym_settings for update')
      const [row] = await q('select ' + fields + ',popup_image' + current+' and popup_slot=$1',slot)
      check((row?.id || 'none') === expected, 'Advertisement changed. Reopen management.', 409)
      const before = row && { active: row.active, publication: row.publication }
      let after
      if (upload || action === 'delete') {
        if (row) {
          old = row.popup_image
          await q('delete from advertisements where id=$1',row.id)
        }
        if (upload) [after] = await q("insert into advertisements(title,body,active,popup_image,popup_slot) values('Opening advertisement','Image',false,$1,$2) returning " + fields, fresh,slot)
        else check(row)
      } else {
        check(row && ['publish','activate','deactivate'].includes(action))
        check(action === 'publish' || row.publication, 'Publish the draft first')
        ;[after] = await q('update advertisements set active=$2,publication=case when $3 then gen_random_uuid() else publication end,updated_at=now() where id=$1 returning ' + fields,
          row.id, action !== 'deactivate', action === 'publish')
      }
      await audit(q, (await auth(q,req.sid)).id, 'popup.' + action, after?.id || row.id, before, after)
    })
  } catch (error) {
    await cleanup(fresh)
    throw error
  }
  res.json({ ok:true })
  await cleanup(old)
}
