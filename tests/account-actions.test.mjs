import test from 'node:test'
import assert from 'node:assert/strict'

// Construct modules against a dummy local address. Every query is supplied by
// the test; no database connection or delivery worker is started.
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:1/test'
process.env.APP_URL = 'http://127.0.0.1:4180'
process.env.EMAIL_TRANSPORT = 'mailpit'
process.env.PUSH_ENABLED = 'false'
const { updateAccount } = await import('../backend/models/accounts.mjs')
const { configure } = await import('../backend/models/gym.mjs')

test('profile updates target only the authenticated account', async () => {
  const calls=[]
  await updateAccount({q:async (...args)=>{calls.push(args);return []},op:'profile',a:{id:'authenticated'},b:{id:'other',name:' New Name ',phone:'9000000000'},log:async id=>assert.equal(id,'authenticated')})
  assert.deepEqual(calls[0].slice(1),['New Name','9000000000','authenticated'])
})
test('profile validation prevents writes', async () => {
  await assert.rejects(updateAccount({q:async()=>assert.fail('Unexpected query'),op:'profile',a:{id:'a'},b:{name:'',phone:'bad'}}),/valid phone/)
})
test('renewal requests reject owners and duplicate requests', async () => {
  await assert.rejects(updateAccount({q:async()=>assert.fail('Unexpected query'),op:'renewalRequest',a:{id:'a',role:'admin'},b:{}}),/Members only/)
  await assert.rejects(updateAccount({q:async()=>[{exists:1}],op:'renewalRequest',a:{id:'a',role:'member'},b:{}}),/already been sent/)
})
test('renewal request notifies active owners and records the requesting account', async () => {
  const calls=[]
  await updateAccount({q:async(sql,...params)=>{calls.push([sql,...params]);return sql.startsWith('select id')?[{id:'owner'}]:[]},op:'renewalRequest',a:{id:'member',name:'Test Member',role:'member'},b:{},log:async id=>assert.equal(id,'member')})
  assert.ok(calls.some(([sql,...args])=>sql.startsWith('insert into notifications')&&args[0]==='owner'))
  assert.equal(calls.filter(([sql])=>sql.startsWith('insert into delivery_jobs')).length,1)
})
test('gym name requires a non-empty bounded owner update', async () => {
  await assert.rejects(configure({q:async()=>assert.fail('Unexpected query'),op:'settings',b:{name:'   ',radius:120,accuracy:50,reminders:'7'},g:{}}),/Invalid information/)
  const calls=[]
  await configure({op:'settings',b:{name:'  Iron Harbor  ',address:'A',contact:'B',lat:'',lon:'',radius:'120',accuracy:'50',reminders:'7'},g:{name:null},log:async()=>{},q:async(sql,...args)=>{calls.push([sql,...args]);return [{name:'Iron Harbor'}]}})
  assert.equal(calls[0][1],'Iron Harbor')
})
