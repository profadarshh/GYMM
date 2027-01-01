import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { prod, env } from './config.mjs'
import { tx } from './database.mjs'
import { check } from './security.mjs'
import { invite } from './models/accounts.mjs'
export async function migrate() {
  await tx(async (q) => {
    await q('select pg_advisory_xact_lock(88091)')
    if(prod){
      await q('CREATE SCHEMA IF NOT EXISTS gym_private')
      await q('REVOKE ALL ON SCHEMA gym_private FROM PUBLIC')
    }
    for (const file of ['001_initial.sql', '002.sql', '003_plans.sql', '004_security_ads.sql', '005_campaign_controls.sql', '006_brand_theme.sql', '007_green_brand.sql', '008_profile_avatar.sql', '009_notification_history.sql', '010_deleted_member_history.sql', '011_notification_targets.sql', '012_private_avatars_single_sessions.sql', '013_scalability_indexes.sql', '014_optional_gym_name.sql', '015_member_qr_codes.sql', '016_popup.sql', '017_operations.sql','018_automation.sql','019_checkout_popups.sql','020_staff_accounts.sql'])
      await q(
        (await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8')).replace(
          /BEGIN;|COMMIT;/gi,
          '',
        ),
      )
    if ((await q("select * from migration_flags where name='imported'")).length) return
    let legacy
    if (!prod && (await q("select to_regclass('legacy_application_state') t"))[0].t)
      legacy = (await q('select payload from legacy_application_state'))[0]?.payload
    const email = env.ADMIN_EMAIL || legacy?.admin.email
    check(email && /^[^\s@]+@[^\s@]+$/.test(email), 'Configure ADMIN_EMAIL')
    await q('insert into gym_settings(name) values(null)')
    const [owner] = await q(
      "insert into accounts(id,email,name,role,status) values(gen_random_uuid(),lower($1),$2,'admin','active') returning *",
      email,
      env.ADMIN_NAME || 'Shivam Mishra',
    )
    await invite(q, owner)
    const ids = {}
    for (const m of legacy?.members || []) {
      const [p] = await q(
        'insert into plans(id,name,duration_days,price_paise,archived) values(gen_random_uuid(),$1,30,0,true) on conflict(lower(name)) do update set name=excluded.name returning id',
        m.plan,
      )
      const id = (ids[m.id] = randomUUID())
      await q(
        "insert into accounts(id,code,email,name,phone,role,status,created_at) values($1,$2,lower($3),$4,$5,'member',$6,$7)",
        id,
        m.id,
        m.email,
        m.name,
        m.phone,
        m.status === 'Suspended' ? 'suspended' : m.activated ? 'active' : 'pending',
        m.joined,
      )
      await q(
        'insert into memberships(id,member_id,plan_id,plan_name,price_paise,starts_on,expires_on) values(gen_random_uuid(),$1,$2,$3,0,$4,$5)',
        id,
        p.id,
        m.plan,
        m.joined,
        m.expiry,
      )
    }
    for (const v of legacy?.attendance || [])
      await q(
        "insert into attendance values(gen_random_uuid(),$1,$2,$3,$4,$5,'Legacy import')",
        ids[v.memberId],
        v.date,
        v.date + ' ' + v.time,
        v.method.includes('QR') ? 'qr' : 'manual',
        ids[v.memberId],
      )
    await q("insert into migration_flags values('imported')")
  })
}
