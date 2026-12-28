import pg from 'pg'
import {readFile} from 'node:fs/promises'
import {randomBytes,createHash,randomUUID} from 'node:crypto'
import {hashPassword} from './security.mjs'
export const env=process.env, prod=env.NODE_ENV==='production', origin=env.APP_URL
export const lan=env.NODE_ENV==='test'?'':env.LAN_ORIGIN||''
if(lan&&(prod||origin!=='http://127.0.0.1:4174'||new URL(lan).origin!==lan||!/^https:\/\/(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+:4444$/.test(lan)))throw Error('Check private LAN origin')
export const linkOrigin=lan||origin
export const transport=env.EMAIL_TRANSPORT||(prod?'brevo':'mailpit')
if(!['brevo','mailpit'].includes(transport)||prod&&transport!=='brevo')throw Error('Check EMAIL_TRANSPORT')
if(transport==='brevo'&&(!env.BREVO_API_KEY||!env.SENDER_EMAIL))throw Error('Brevo key and sender email are required')
export function mockAddress(email){
 return /(?:@|\.)(?:example\.(?:com|org|net)|test|invalid|example|localhost)$/i.test(email)
}
export function webConfig(config){
 if(config.PUSH_ENABLED!=='true')return null
 let web={}
 if(config.FIREBASE_WEB){
  try{web=JSON.parse(config.FIREBASE_WEB)}catch{throw Error('Invalid FIREBASE_WEB JSON')}
 }
 const result={}
 for(const key of ['apiKey','authDomain','projectId','storageBucket','messagingSenderId','appId']){
  const name='FIREBASE_'+key.replace(/[A-Z]/g,c=>'_'+c).toUpperCase()
  const value=config[name]||web?.[key]
  if(typeof value==='string'&&value.trim())result[key]=value.trim()
 }
 if(!result.apiKey||!result.projectId||!result.messagingSenderId||!result.appId||!config.VAPID_PUBLIC)throw Error('Missing Firebase web app or VAPID public configuration')
 return result
}
export const firebase=webConfig(env)
if(!env.DATABASE_URL||!origin||new URL(origin).origin!==origin||prod&&!origin.startsWith('https://'))throw Error('Check DATABASE_URL and APP_URL')
pg.types.setTypeParser(1082,x=>x)
export const pool=new pg.Pool({connectionString:env.DATABASE_URL,options:'-c timezone=Asia/Kolkata'})
export const digest=s=>createHash('sha256').update(s).digest('hex'), secret=()=>randomBytes(32).toString('hex')
export const sql=c=>async(q,...args)=>(await c.query(q,args)).rows
export const query=sql(pool)
export async function tx(fn){
 const c=await pool.connect()
 try{await c.query('begin');const v=await fn(sql(c));await c.query('commit');return v}
 catch(e){await c.query('rollback');throw e}finally{c.release()}
}
export function check(ok,message='Invalid information',status=400){if(!ok)throw Object.assign(Error(message),{codeHTTP:status})}
export async function job(q,id,title,body,channel='email',key=randomUUID(),extra={}){
 await q("insert into delivery_jobs(id,channel,dedupe_key,payload) values(gen_random_uuid(),$1,$2,$3) on conflict do nothing",channel,key,{id,title,body,...extra,...(channel==='email'?{transport}:{})})
}
export async function notify(q,id,title,body,email=true){
 await q('insert into notifications(id,recipient_id,title,body) values(gen_random_uuid(),$1,$2,$3)',id,title,body)
 await job(q,id,title,body,'push')
 if(email)await job(q,id,title,body)
}
export async function invite(q,a){
 const pending=a.status==='pending',purpose=pending?'activation':'reset',token=secret(),temp=secret().slice(0,18)
 check(pending||a.status==='active','Account restricted')
 await q("update delivery_jobs set status='Cancelled',payload=payload-'link'-'body' where payload->>'id'=$1 and payload ? 'link' and status in ('Failed','pending')",a.id)
 await q('delete from account_tokens where account_id=$1',a.id)
 if(pending)await q('update accounts set password_hash=$1 where id=$2',hashPassword(temp),a.id)
 await q("insert into account_tokens values($1,$2,$3,now()+$4::interval,null)",digest(token),a.id,purpose,pending?'24 hours':'30 minutes')
 const instructions=pending?'Temporary password: '+temp+' · Valid for 24 hours.':'This link expires in 30 minutes.'
 await job(q,a.id,pending?'Activate your account':'Reset your password',instructions+(lan?' Connect to the gym Wi-Fi and use a trusted test device.':''), 'email',randomUUID(),{link:linkOrigin+'/?portal='+a.role+'#'+purpose+'='+token,to:a.email})
}
export async function migrate(){
 await tx(async q=>{
 await q('select pg_advisory_xact_lock(88091)')
 for(const file of ['001_initial.sql','002.sql'])await q((await readFile('migrations/'+file,'utf8')).replace(/BEGIN;|COMMIT;/gi,''))
 if((await q("select * from migration_flags where name='imported'")).length)return
 let legacy
 if(!prod&&(await q("select to_regclass('legacy_application_state') t"))[0].t)legacy=(await q('select payload from legacy_application_state'))[0]?.payload
 const email=env.ADMIN_EMAIL||legacy?.admin.email
 check(email&&/^[^\s@]+@[^\s@]+$/.test(email),'Configure ADMIN_EMAIL')
 await q("insert into gym_settings(name) values($1)",env.GYM_NAME||'Muscle Factory')
 const [owner]=await q("insert into accounts(id,email,name,role,status) values(gen_random_uuid(),lower($1),$2,'admin','active') returning *",email,env.ADMIN_NAME||'Shivam Mishra')
 await invite(q,owner)
 const ids={}
 for(const m of legacy?.members||[]){
 const [p]=await q("insert into plans(id,name,duration_days,price_paise,archived) values(gen_random_uuid(),$1,30,0,true) on conflict(lower(name)) do update set name=excluded.name returning id",m.plan)
 const id=ids[m.id]=randomUUID()
 await q("insert into accounts(id,code,email,name,phone,role,status,created_at) values($1,$2,lower($3),$4,$5,'member',$6,$7)",id,m.id,m.email,m.name,m.phone,m.status==='Suspended'?'suspended':m.activated?'active':'pending',m.joined)
 await q("insert into memberships(id,member_id,plan_id,plan_name,price_paise,starts_on,expires_on) values(gen_random_uuid(),$1,$2,$3,0,$4,$5)",id,p.id,m.plan,m.joined,m.expiry)
 }
 for(const v of legacy?.attendance||[])await q("insert into attendance values(gen_random_uuid(),$1,$2,$3,$4,$5,'Legacy import')",ids[v.memberId],v.date,v.date+' '+v.time,v.method.includes('QR')?'qr':'manual',ids[v.memberId])
 await q("insert into migration_flags values('imported')")
 })
}
