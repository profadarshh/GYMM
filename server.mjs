import express from 'express'
import {firebase,lan,linkOrigin} from './storage.mjs'
import {createServer} from 'node:https'
import {readFileSync} from 'node:fs'
import helmet from 'helmet'
import {rateLimit} from 'express-rate-limit'
import {env,origin,prod,transport,mockAddress,query,tx,migrate,invite,notify,check,digest,secret,job} from './storage.mjs'
import {hashPassword,verifyPassword} from './security.mjs'
import {tick} from './delivery.mjs'
import QR from 'qrcode'
import PDF from 'pdfkit'
await migrate()
const app=express()
// The LAN listener is bound to the laptop's private address in the LAN compose override.
// Never infer access from forwarded headers or a location supplied in the scan body.
const lanTest=!!lan&&!prod&&env.LAN_TEST_CHECKIN==='true'
const localScan=req=>lanTest&&req.socket.encrypted===true&&req.socket.localPort===4444
app.use((req,res,next)=>{
 if(lan&&req.get('host')!==new URL(req.secure?lan:origin).host)return res.sendStatus(403)
 next()
})
app.use(helmet({strictTransportSecurity:prod?undefined:false,contentSecurityPolicy:{directives:{...(!prod?{'upgrade-insecure-requests':null}:{}),'connect-src':["'self'",'https://*.googleapis.com'],'worker-src':["'self'",'blob:']}}}),express.json({limit:'24kb'}))
app.use('/api',rateLimit({limit:300,windowMs:60000}), (req,res,next)=>{
 res.set('Cache-Control','no-store')
 const allowed=lan&&req.secure?lan:origin
 if(req.method!=='GET'&&(req.get('origin')!==allowed||!req.is('json')))return res.sendStatus(403)
 req.sid=digest(req.headers.cookie?.match(/(?:^|; )gym=([a-f0-9]{64})(?:;|$)/)?.[1]||'')
 next()
})
const audit=(q,id,op,target,before,after,reason)=>q('insert into audit_events(actor_id,operation,target_id,before_data,after_data,reason) values($1,$2,$3,$4,$5,$6)',id,op,target,before,after,reason)
app.get('/api/health',async(req,res)=>res.json((await query('select name,current_date today,exists(select 1 from sessions where token_hash=$1 and expires_at>now()) "signedIn" from gym_settings',req.sid))[0]))
app.use('/api/auth',rateLimit({limit:20,windowMs:60000}))
app.post('/api/auth/:op',async(req,res)=>{
 const {email,password,role,remember,token,temp}=req.body,op=req.params.op
 const result=await tx(async q=>{
 if(op==='setup'){
 const [a]=await q("select a.*,t.purpose from accounts a join account_tokens t on account_id=a.id where token_hash=$1 and expires_at>now() and used_at is null and status in ('active','pending') for update",digest(String(token)))
 check(a,'Link expired or already used',410)
 if(a.purpose==='activation')check(a.status==='pending'&&verifyPassword(temp,a.password_hash),'Incorrect temporary password')
 await change(q,a,password)
 await notify(q,a.id,'Welcome','Your password was updated. Sign in to continue.')
 return {role:a.role}
 }
 const [a]=await q('select * from accounts where email=lower($1) for update',String(email).trim())
 if(op==='forgot'){
 if(a?.status==='active')await invite(q,a)
 return {}
 }
 check(op==='login'&&a&&a.role===role&&['pending','active'].includes(a.status)&&typeof password==='string'&&verifyPassword(password,a.password_hash),'Invalid credentials or restricted account',401)
 if(a.status==='pending'){
 await q('delete from sessions where token_hash=$1',req.sid)
 res.clearCookie('gym')
 const t=secret()
 check((await q("insert into account_tokens select $1,account_id,purpose,expires_at,null from account_tokens where account_id=$2 and purpose='activation' and expires_at>now() limit 1 returning account_id",digest(t),a.id)).length,'Request a fresh invitation')
 return {activation:t}
 }
 const key=secret()
 await q('delete from sessions where token_hash=$1 or expires_at<now()',req.sid)
 await q('insert into sessions values($1,$2,now()+$3::interval)',digest(key),a.id,remember?'30 days':'8 hours')
 await audit(q,a.id,'Login',a.id)
 res.cookie('gym',key,{httpOnly:true,sameSite:'lax',secure:req.secure||prod||origin.startsWith('https://'),maxAge:remember?2592000000:undefined})
 return {}
 })
 res.json(result)
})
async function change(q,a,p){
 check(typeof p==='string'&&p.trim().length>=10&&p.length<=200&&!verifyPassword(p,a.password_hash),'Choose a different password of at least 10 characters')
 await q("update accounts set password_hash=$1,status='active' where id=$2",hashPassword(p),a.id)
 await q('delete from account_tokens where account_id=$1',a.id)
 await q('delete from sessions where account_id=$1',a.id)
 await audit(q,a.id,'Password updated',a.id)
}
async function auth(q,sid,lock=''){
 const [a]=await q("select a.* from accounts a join sessions s on a.id=s.account_id where s.token_hash=$1 and expires_at>now() and status='active' "+lock,sid)
 check(a,'Sign in again',401)
 return a
}
const inbox=id=>query('select id,title,body,created_at,read_at from notifications where recipient_id=$1 order by created_at desc,id desc',id)
app.get('/api/notifications',async(req,res)=>{
 const a=await auth(query,req.sid)
 res.json({account:a.id,notes:await inbox(a.id)})
})
app.get('/api/state',async(req,res)=>{
 const a=await auth(query,req.sid),admin=a.role==='admin',id=admin?null:a.id
 delete a.password_hash
 if(!admin)delete a.notes
 const [gym]=await query("select *,current_date today from gym_settings")
 gym.lanFallback=lanTest
 const [qr]=admin?await query('select payload,created_at from qr_codes where revoked_at is null'):[]
 res.json({a,localScan:localScan(req),gym:admin?gym:{name:gym.name,contact:gym.contact,today:gym.today},qr,svg:qr?await QR.toString(qr.payload,{type:'svg'}):null,
 members:(await query("select * from roster where $1::uuid is null or id=$1 order by created_at desc,code desc",id)).map(m=>{if(!admin)delete m.notes;return m}),
 visits:await query('select * from attendance where ($1::uuid is null or member_id=$1) and gym_date between coalesce($2::date,current_date-90) and coalesce($3::date,current_date) order by checked_in_at desc',id,req.query.from,req.query.to),
 history:await query('select * from memberships where $1::uuid is null or member_id=$1 order by created_at desc',id),
 notes:await inbox(a.id),
 mail:admin?{transport,origin:linkOrigin,lan:!!lan}:undefined,
 deviceEnabled:!!firebase&&!!(await query('select 1 from devices where sid=$1',req.sid)).length,
 firebase,vapid:firebase?env.VAPID_PUBLIC:undefined,
 ...(admin?{plans:await query('select * from plans order by name'),logs:await query('select e.*,a.name actor from audit_events e left join accounts a on a.id=actor_id order by e.id desc'),campaigns:await query('select * from campaigns order by due desc'),jobs:await query("select id,channel,status,payload->>'title' title,payload->>'id' target,next_attempt_at from delivery_jobs order by next_attempt_at desc limit 100")}: {})})
})
app.get('/api/qr/:format',async(req,res)=>{
 const a=await auth(query,req.sid)
 check(a.role==='admin','Owner only',403)
 const [qr]=await query('select payload,name from qr_codes cross join gym_settings where revoked_at is null')
 check(qr,'QR inactive')
 const png=await QR.toBuffer(qr.payload,{width:1600})
 const f=req.params.format
 res.attachment('attendance.'+f)
 if(f==='png')return res.send(png)
 if(f==='svg')return res.send(await QR.toString(qr.payload,{type:'svg'}))
 const doc=new PDF({size:'A4'})
 doc.pipe(res)
 doc.font('Helvetica-Bold').fontSize(26).text(qr.name,{align:'center'}).moveDown().fontSize(32).text('SCAN TO CHECK IN',{align:'center'}).image(png,82,205,{width:430}).font('Helvetica').fontSize(16).text('1. Open '+qr.name+'\n2. Tap Scan to Check In\n3. Scan this QR code',82,650,{align:'center',width:430,lineGap:8})
 doc.end()
})
function distance(g,b){
 const {lat,lon,accuracy,time}=b
 check(g.latitude!=null&&g.longitude!=null,'Gym location needs setup')
 check([lat,lon,accuracy,time].every(Number.isFinite)&&Math.abs(lat)<=90&&Math.abs(lon)<=180&&accuracy>0&&accuracy<=g.accuracy&&Math.abs(Date.now()-time)<30000,'Location is stale or inaccurate. Retry outdoors.')
 const r=Math.PI/180
 return 12742000*Math.asin(Math.sqrt(Math.sin((lat-g.latitude)*r/2)**2+Math.cos(lat*r)*Math.cos(g.latitude*r)*Math.sin((lon-g.longitude)*r/2)**2))
}
app.post('/api/:op',async(req,res)=>{
 const b=req.body,op=req.params.op,id=b.id||null
 const result=await tx(async q=>{
 const a=await auth(q,req.sid,'for update'),admin=a.role==='admin'
 const log=(target,before,after)=>audit(q,a.id,op,target,before,after,b.reason)
 if(op==='logout'){await q('delete from sessions where token_hash=$1',req.sid);await log(a.id);res.clearCookie('gym');return}
 if(op==='password'){check(verifyPassword(b.current,a.password_hash),'Incorrect password');await change(q,a,b.password);await job(q,a.id,'Security alert','Your password has changed.');return}
 if(op==='read'){
 await q('update notifications set read_at=now() where recipient_id=$1 and read_at is null and ($2::uuid is null or id=$2)',a.id,id)
 return
 }
 if(op==='push'){
 check(!b.token||firebase,'Push notifications are disabled')
 await q('delete from devices where sid=$1',req.sid)
 if(b.token)await q('insert into devices values($1,$2) on conflict(token) do update set sid=excluded.sid',b.token,req.sid)
 await q('update accounts set push=exists(select 1 from devices d join sessions s on s.token_hash=d.sid where s.account_id=$1 and s.expires_at>now()) where id=$1',a.id)
 return
 }
 check(admin||op==='scan','Owner only',403)
 const [g]=await q('select *,current_date today from gym_settings')
 if(op==='scan'||op==='manual'){
 check(admin?op==='manual'&&b.reason?.trim():op==='scan')
 const [m]=await q("select * from roster where id=$1 and status='active' and current_date between starts_on and expires_on",admin?id:a.id)
 check(m,'An active account and current membership are required')
 if(!admin){
 check((await q('select id from qr_codes where payload=$1 and revoked_at is null for share',b.payload)).length,'Invalid or replaced QR')
 if(!localScan(req)){
 check(!lanTest||g.latitude!=null,'Open the gym Wi-Fi HTTPS link on your phone to check in.')
 check(distance(g,b)<=g.radius_m,'Outside gym radius')
 }
 }
 const reason=admin?b.reason:localScan(req)?'Local HTTPS test check-in (GPS skipped)':null
 const [v]=await q('insert into attendance values(gen_random_uuid(),$1,current_date,now(),$2,$3,$4) returning *',m.id,admin?'manual':'qr',a.id,reason)
 await log(m.id,null,v)
 await notify(q,m.id,'Checked in',g.name+' · Attendance recorded',false)
 return
 }
 if(op==='correct'){
 const [v]=await q('select * from attendance where id=$1 for update',id)
 check(v&&b.reason?.trim()&&/^\d\d:\d\d$/.test(b.time))
 const [updated]=await q('update attendance set checked_in_at=gym_date+$1::time where id=$2 and gym_date+$1::time<=now() returning *',b.time,id)
 check(updated,'Cannot record a future time');await log(id,v,updated);return
 }
 if(op==='settings'){
 check(b.name?.trim()&&((!b.lat&&!b.lon)||(b.lat!==''&&b.lon!==''&&Math.abs(+b.lat)<=90&&Math.abs(+b.lon)<=180))&&+b.accuracy>=1&&+b.accuracy<=500&&/^\d{1,3}(,\d{1,3})*$/.test(b.reminders))
 const [after]=await q('update gym_settings set name=$1,address=$2,contact=$3,latitude=$4,longitude=$5,radius_m=$6,accuracy=$7,reminders=$8 returning *',b.name,b.address,b.contact,b.lat||null,b.lon||null,b.radius,b.accuracy,b.reminders)
 await log(null,g,after);return
 }
 if(op==='test')return {message:Math.round(distance(g,b))+' m from saved location'}
 if(['replace','revoke','generate'].includes(op)){
 await q('select id from gym_settings for update')
 if(op!=='generate')await q('update qr_codes set revoked_at=now() where revoked_at is null')
 if(op!=='revoke'){const code=secret();await q('insert into qr_codes(id,payload_hash,payload) values(gen_random_uuid(),$1,$2)',digest(code),code)}
 await log();return
 }
 if(op==='plan'){
 check(b.name?.trim()&&Number.isInteger(+b.duration)&&+b.duration>0&&+b.duration<=3650&&Number.isFinite(+b.price)&&+b.price>=0)
 const [p]=await q('insert into plans(id,name,duration_days,price_paise,months) values(coalesce($1,gen_random_uuid()),$2,$3,$4,$5) on conflict(id) do update set name=$2,duration_days=$3,price_paise=$4,months=$5,archived=false returning *',id,b.name,b.duration,Math.round(b.price*100),b.unit==='Months'?b.duration:0)
 await log(p.id,null,p);return
 }
 if(op==='announce'){
 if(id)check((await q("select id from roster where id=$1 and status='active'",id)).length,'Select an active member')
 check(b.title?.trim()&&b.body?.trim())
 await q('insert into campaigns(target,title,body,due) values($1,$2,$3,coalesce($4,now()))',id,b.title,b.body,b.due||null)
 await log(id);return
 }
 if(op==='retry'){await q("update delivery_jobs set status='pending',next_attempt_at=now() where id=$1 and status='Failed'",id);await log(id);return}
 if(op==='export'){check(['CSV','PDF','XLSX'].includes(b.format));await log(null,null,{format:b.format,type:b.type});return}
 let [m]=await q("select * from accounts where role='member' and id=$1 for update",id)
 if(op==='create'||op==='edit'){
 check(b.name?.trim()&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)&&/^\+?[\d -]{7,20}$/.test(b.phone))
 if(op==='create'){
 if(transport==='brevo')check(!mockAddress(b.email),'Use a real member email. Test domains cannot receive invitations.')
 ;[m]=await q("insert into accounts(id,code,name,email,phone,notes,status,role) values(gen_random_uuid(),'MF-'||upper(substr(gen_random_uuid()::text,1,8)),$1,lower($2),$3,$4,'pending','member') returning *",b.name,b.email,b.phone,b.notes)
 await invite(q,m)
 }else{
 check(m&&m.email===b.email,'Registered email cannot be changed')
 await q('update accounts set name=$1,phone=$2,notes=$3 where id=$4',b.name,b.phone,b.notes,id)
 await log(id,{name:m.name},{name:b.name});return
 }
 }
 check(m,'Member unavailable')
 if(op==='invite'){check(transport!=='brevo'||!mockAddress(m.email),'This test address cannot receive real email.');await invite(q,m);await log(id);return}
 if(op==='status'){
 check(['active','archived','deactivated','suspended'].includes(b.status))
 const status=b.status==='active'&&(!m.password_hash||m.status==='pending')?'pending':b.status
 await q("update accounts set status=$1,password_hash=case when status='pending' then null else password_hash end where id=$2",status,id)
 await q('delete from sessions where account_id=$1',id)
 await q('delete from account_tokens where account_id=$1',id)
 if(status==='pending')await invite(q,{...m,status})
 await log(id,{status:m.status},{status});await notify(q,id,'Account updated',status);return
 }
 check(['create','renew','extend','assign'].includes(op))
 const [p]=await q('select * from plans where id=$1 and not archived',b.plan)
 const [prev]=await q('select * from roster where id=$1',m.id)
 check(p,'Create or select a current plan')
 const early=['renew','extend'].includes(op)&&prev.expires_on>=g.today
 const start=early?prev.starts_on:b.start||g.today
 const base=early?prev.expires_on:start
 const [period]=await q("select case when $2::int>0 then ($1::date+make_interval(months=>$2::int))::date else $1::date+$3::int end last",base,p.months,p.duration_days-(early?0:1))
 const end=b.expiry||period.last
 check(end>=start&&(!early||end>base),'Expiry must preserve remaining validity')
 await q('update memberships set superseded=true where member_id=$1',m.id)
 await q("update delivery_jobs set status='Cancelled' where payload->>'id'=$1 and payload->>'title'='Membership update' and status in ('pending','Failed')",m.id)
 const [after]=await q('insert into memberships(id,member_id,plan_id,plan_name,price_paise,starts_on,expires_on,action) values(gen_random_uuid(),$1,$2,$3,$4,$5,$6,$7) returning *',m.id,p.id,p.name,p.price_paise,start,end,op)
 await log(m.id,{plan:prev.plan,expiry:prev.expires_on},after)
 await notify(q,m.id,'Membership updated',p.name+' through '+end,op!=='create')
 })
 res.json(result||{ok:true})
})

app.use('/api',(req,res)=>res.sendStatus(404))
app.get('/manifest.webmanifest',async(req,res)=>{
 const [{name}]=await query('select name from gym_settings')
 res.type('application/manifest+json').send(JSON.stringify({name,short_name:name,start_url:'/?portal=member',display:'standalone',theme_color:'#086347',background_color:'#f3f6f4',icons:[{src:'/icon.svg',sizes:'any',type:'image/svg+xml'}]}))
})
app.get('/icon.svg',(req,res)=>res.type('svg').send('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="#086347"/><path stroke="white" stroke-width="9" fill="none" d="M20 39V20H39M61 20H80V39M80 61V80H61M39 80H20V61M30 50H70"/></svg>'))
app.use(express.static('dist'))
app.use((e,req,res,next)=>{
 if(!e.codeHTTP&&e.code!=='23505')console.error('Request failed',e.code)
 res.status(e.codeHTTP|| (e.code==='23505'?409:400)).json({error:e.codeHTTP?e.message:e.code==='23505'?'Already recorded. Check for a duplicate.':'Unable to complete request. Check the details.'})
})
app.get('/favicon.ico',(req,res)=>res.redirect('/icon.svg'))
app.listen(env.PORT||4173,env.HOST||'127.0.0.1')
if(lan)createServer({key:readFileSync('/run/gym-tls/server.key'),cert:readFileSync('/run/gym-tls/server.pem'),minVersion:'TLSv1.2'},app).listen(4444,'0.0.0.0')
tick()
setInterval(tick,10000)
