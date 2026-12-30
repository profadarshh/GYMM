import test from 'node:test'
import assert from 'node:assert/strict'

process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:1/test'
process.env.APP_URL = 'http://127.0.0.1:4180'
process.env.EMAIL_TRANSPORT = 'mailpit'
process.env.PUSH_ENABLED = 'false'
const { manageMember } = await import('../backend/models/members.mjs')

test('permanent member deletion stores history before removing the account', async () => {
  const calls = []
  const member = { id: 'member-id', role: 'member', email: 'member@example.com', name: 'Member' }
  await manageMember({
    op: 'deleteMember', id: member.id, a: { id: 'owner-id' }, b: {}, g: {},
    q: async (sql, ...params) => {
      calls.push([sql, ...params])
      if (sql.startsWith('select * from accounts')) return [member]
      if (sql.startsWith('select * from memberships')) return [{ id: 'membership-id' }]
      if (sql.startsWith('select * from attendance')) return [{ id: 'visit-id', gym_date: '2026-12-30' }]
      return []
    },
    log: async () => {},
  })
  const snapshot = calls.find(([sql]) => sql.startsWith('insert into deleted_member_history'))
  assert.deepEqual(snapshot?.[2], 'owner-id')
  assert.match(snapshot?.[3]?.member?.email, /member@example.com/)
  assert.ok(calls.some(([sql]) => sql.startsWith('delete from accounts')))
})
