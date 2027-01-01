import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import pg from 'pg'

test('isolated gym workflows',{skip:process.env.GYM_TEST_DB!=='local'},async t=>{
 const url=new URL(process.env.DATABASE_URL)
 assert.ok(['db','localhost','127.0.0.1'].includes(url.hostname))
 const name='qa_'+randomBytes(8).toString('hex')
 const root=new pg.Client({connectionString:url.href})
 await root.connect()
 await root.query('create database '+name)
 url.pathname='/'+name
 const db=new pg.Client({connectionString:url.href})
 const origin='http://127.0.0.1:4180',admin='owner@example.test',email='member@example.test',password='Indigo!2026-test'
 const child=spawn(process.execPath,['--import','./tests/siteverify.fixture.mjs','backend/server.mjs'],{stdio:'inherit',env:{...process.env,HOST:'127.0.0.1',PORT:'4180',ADMIN_EMAIL:admin,APP_URL:origin,DATABASE_URL:url.href,NODE_ENV:'test',TURNSTILE_SECRET_KEY:'fixture',EMAIL_TRANSPORT:'mailpit',BREVO_API_KEY:'',PUSH_ENABLED:'false',MAILPIT_HOST:'127.0.0.1'}})
 t.after(async()=>{child.kill();await db.end();await root.query('drop database '+name+' with (force)');await root.end()})
 await db.connect()
 for(let i=0;i<400;i++){assert.equal(child.exitCode,null,"API stopped during startup");try{if((await fetch(origin+'/api/health')).ok)break}catch{}await new Promise(r=>setTimeout(r,100))}
 const readiness=await fetch(origin+'/healthz')
 assert.equal(readiness.status,200)
 assert.deepEqual(await readiness.json(),{status:'ok'})
 assert.equal(readiness.headers.get('cache-control'),'no-store')
 let cookie=''
 async function api(path,body,status=200,source=origin){
 const r=await fetch(origin+'/api/'+path,{method:body?'POST':'GET',headers:{origin:source,cookie,'content-type':'application/json'},body:JSON.stringify(body)})
 const result=r.headers.get('content-type')?.includes('json')?await r.json():await r.arrayBuffer()
 assert.equal(r.status,status,path+' '+(result.error||''))
 if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
 return result
 }
 const message=async address=>(await db.query("select payload from delivery_jobs where payload->>'to'=$1 and payload ? 'link'",[address])).rows[0].payload
 const state=()=>api('state'),signIn=(role='admin',pw=password,status=200)=>api('auth/login',{turnstileToken:'login',role,email:role==='admin'?admin:email,password:pw},status)
 const setup={token:(await message(admin)).link.split('=').pop(),password}
 await api('auth/setup',setup)
 await api('auth/setup',setup,410)
 await signIn()
 const owner=cookie
 await api('settings',{},403,'http://invalid.test')
 const gps={lat:22,lon:78,accuracy:15}
 await api('settings',{...gps,name:'Muscle Factory',radius:120,reminders:'7,1,0'})
 await api('plan',{name:'Monthly',price:1200,unit:'Months',duration:1})
 const {plans,gym:{today:start}}=await state()
 const {id:plan}=plans.find(p=>p.name==='Monthly')
 const details={email,name:'Test',phone:'9000000001',notes:'private',plan,start}
 await api('create',details)
 assert.equal((await db.query("select count(*)::int n from delivery_jobs where channel='email' and payload->>'id'=(select id::text from accounts where email=$1)",[email])).rows[0].n,1)
 await api('create',details,409)
 const [{id,expires_on}]=(await state()).members
 await api('edit',{...details,id,name:'Changed'})
 await api('status',{id,status:'active'})
 assert.equal((await state()).members[0].status,'pending')
 const {body,link}=await message(email),temp=body.split(' ')[2],token=link.split('=').pop()
 await api('generate',{})
 const old=(await state()).qr.payload
 await api('replace',{})
 const payload=(await state()).qr.payload
 for(const f of ['png','svg','pdf'])assert.ok((await api('qr/'+f)).byteLength>500)
 cookie=''
 assert.ok((await signIn('member',temp)).activation)
 await api('state',undefined,401)
 await api('auth/setup',{token,password,temp:'invalid'},400)
 await api('auth/setup',{token,password,temp})
 await signIn('member',temp,401)
 await signIn('member')
 assert.equal((await state()).members[0].notes,undefined)
 await api('plan',{},403)
 const scan={...gps,time:Date.now(),payload}
 for(const invalid of [{time:1},{accuracy:500},{lat:23},{payload:old}])await api('scan',{...scan,...invalid},400)
 await api('scan',scan)
 await api('scan',scan,409)
 const member=cookie
 const pref={account:id,dark:true,accent:'violet',alerts:false,still:true}
 await api('preferences',pref)
 assert.equal((await api('state?compact=1')).preferences.accent,'violet')
 await api('insights',undefined,403)
 await api('invoice',{},403)
 await api('payment',{},403)
 assert.equal((await api('visits?from='+start+'&to='+start)).visits.length,1)
 cookie=owner
 await api('preferences',pref,409)
 assert.equal((await state()).preferences,null)
 const slim=await api('state?compact=1&slim=1')
 assert.equal(slim.counts.total,1)
 assert.equal((await api('directory?search=Changed&filter=active')).total,1)
 const automatic=(await api('billing?due=1')).invoices[0]
 assert.equal(automatic.amount,120000)
 await api('voidInvoice',{id:automatic.id})
 await api('staff',{id,reception:true,reporting:true})
 await api('followups',{enabled:true})
 assert.equal((await api('attention')).team[0].account_id,id)
 cookie=member
 assert.equal((await api('business')).visitors,1)
 await api('directory',undefined,403)
 await api('staff',{id,reception:true,reporting:true},403)
 await api('attention',undefined,403)
 await api('scanMember',{memberToken:'x'.repeat(40)},422)
 cookie=owner
 await api('staff',{id,reception:false,reporting:false})
 cookie=member
 await api('business',undefined,403)
 await api('scanMember',{},403)
 cookie=owner
 const charge={member:id,amount:120000,due:start,description:'Monthly',request:randomUUID()}
 const invoice=await api('invoice',charge)
 await api('invoice',charge,409)
 const pay={id:invoice.id,amount:40000,method:'Cash',reference:'',request:randomUUID()}
 await api('payment',pay)
 await api('payment',pay,409)
 await api('voidInvoice',{id:invoice.id},409)
 await api('payment',{...pay,amount:80001,request:randomUUID()},409)
 const summary=await api('insights')
 assert.equal(+summary.collected,40000)
 assert.equal(+summary.outstanding,80000)
 assert.equal(summary.occupancy,1)
 cookie=member
 assert.equal((await api('billing?due=1')).invoices[0].paid,40000)
 assert.equal((await state()).gym.member_checkout,false)
 await api('checkout',{id:summary.inside[0].id},403)
 await api('settings',{member_checkout:true},403)
 cookie=owner
 const gymOptions={...gps,name:'Muscle Factory',radius:120,reminders:'7,1,0'}
 await api('settings',{...gymOptions,member_checkout:true})
 cookie=member
 assert.equal((await state()).gym.member_checkout,true)
 await api('checkout',{id:summary.inside[0].id})
 await api('checkout',{id:summary.inside[0].id},409)
 cookie=owner
 assert.equal((await api('insights')).occupancy,0)
 await api('payment',{...pay,amount:80000,request:randomUUID()})
 assert.equal((await api('billing?due=1')).invoices.length,0)
 await api('correct',{id:(await state()).visits[0].id,time:'00:00',reason:'Test'})
 await api('manual',{id,reason:'Re-entry'})
 assert.equal((await api('business')).visits,2)
 assert.equal((await api('business')).visitors,1)
 await api('manual',{id,reason:'Duplicate'},409)
 await api('settings',{...gymOptions,member_checkout:false})
 const openVisit=(await api('insights')).inside[0].id
 cookie=member
 await api('checkout',{id:openVisit},403)
 cookie=owner
 await api('checkout',{id:openVisit})
 await db.query("update attendance set gym_date=current_date-1,checked_in_at=now()-interval '1 day' where member_id=$1",[id])
 await api('manual',{id,reason:'Camera offline'})
 assert.ok((await state()).logs.some(l=>l.operation==='manual'&&l.reason==='Camera offline'))
 for(const [start,expected] of [['2024-01-31','2024-02-29'],['2025-01-31','2025-02-28']]){
 await api('assign',{id,plan,start})
 assert.equal((await state()).members[0].expires_on,expected)
 }
 await api('assign',{id,plan,start:'2020-01-01'})
 cookie=member
 await api('scan',scan,400)
 cookie=owner
 const previousExpiry=(await state()).members[0].expires_on
 await api('renew',{id,plan,previousExpiry})
 await api('renew',{id,plan,previousExpiry},409)
 assert.equal((await api('billing?due=1')).invoices.length,1)
 assert.equal((await api('renewals?from='+start+'&to='+start)).rows.length,1)
 await db.query("update invoices set due_on=current_date-3 where voided_at is null")
 assert.ok((await api('attention')).list.some(x=>x.category==='Overdue'))
 const {remind}=await import('../backend/models/automation.mjs')
 const q=async(sql,...args)=>(await db.query(sql,args)).rows
 await db.query("update user_preferences set settings=jsonb_set(settings,'{alerts}','false')")
 await remind(q)
 assert.equal((await q("select * from followup_history")).length,0)
 await db.query("update user_preferences set settings=jsonb_set(settings,'{alerts}','true')")
 await remind(q);await remind(q)
 assert.equal((await q("select * from followup_history where category='Overdue'")).length,1)
 await api('extend',{id,plan})
 assert.equal((await api('billing?due=1')).invoices.length,1)
 await db.query("update accounts set created_at=now()-interval '20 days' where id=$1",[id])
 await db.query("update memberships set starts_on=current_date-20 where member_id=$1 and not superseded",[id])
 await db.query("update attendance set gym_date=gym_date-16 where member_id=$1",[id])
 assert.ok((await api('attention')).list.some(x=>x.category==='Inactive'))
 await db.query("update followup_history set sent_on=current_date-1")
 await remind(q);await remind(q)
 assert.equal((await q("select * from followup_history where category='Inactive'")).length,1)
 assert.ok((await state()).members[0].expires_on>expires_on)
 await api('announce',{id,title:'Hours',body:'Open'})
 // Validate the actual HTTP payload and directory pagination with a larger isolated roster.
 await db.query(`insert into accounts(id,code,name,email,status,role)
   select gen_random_uuid(),'QA'||n,'Sample '||n,'qa'||n||'@example.test','active','member'
   from generate_series(1,1000) as n`)
 const dashboard=await api('state?compact=1&slim=1')
 const detailed=await api('state?compact=1')
 assert.equal(dashboard.counts.total,1001)
 assert.ok(dashboard.members.length<=14)
 const size=x=>Buffer.byteLength(JSON.stringify(x))
 console.log('Owner dashboard JSON bytes with 1001 members',size(detailed),'to',size(dashboard))
 assert.ok(size(dashboard)<size(detailed)/5)
 const first=await api('directory?search=Sample')
 const second=await api('directory?search=Sample&offset=50')
 assert.equal(first.total,1000)
 assert.equal(new Set([...first.rows,...second.rows].map(r=>r.id)).size,100)
 const guest=first.rows[0].id
 const guestToken=randomUUID()
 const {digest}=await import('../backend/security.mjs')
 await q("insert into memberships(id,member_id,plan_name,price_paise,starts_on,expires_on) values(gen_random_uuid(),$1,'Trial',0,current_date,current_date+1)",guest)
 await q("insert into member_qr_codes(member_id,token_hash,expires_at) values($1,$2,now()+interval '1 day')",guest,digest(guestToken))
 await api('staff',{id,reception:true,reporting:false})
 cookie=member
 await api('business',undefined,403)
 const visit=await api('scanMember',{memberToken:guestToken})
 assert.equal(visit.attendance.member_id,guest)
 assert.equal(visit.attendance.actor_id,id)
 await api('scanMember',{memberToken:guestToken},409)
 cookie=owner
 await api('status',{id,status:'suspended'})
 cookie=member
 await api('state',undefined,401)
 cookie=owner
 await api('status',{id,status:'active'})
 await api('revoke',{})
 await api('logout',{})
 await signIn('member')
 const inbox=async()=> (await api('notifications')).notes
 const before=(await inbox()).filter(n=>!n.read_at)
 assert.ok(before.length>1)
 await api('read',{id:before[0].id})
 assert.equal((await inbox()).filter(n=>!n.read_at).length,before.length-1)
 await api('read',{})
 assert.ok((await inbox()).every(n=>n.read_at))
 await api('password',{current:password,password:password+'2'})
 await api('state',undefined,401)
 await signIn('member',password+'2')
 await api('logout',{})
})
