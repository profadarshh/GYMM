import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import https from 'node:https'
import {checkServerIdentity} from 'node:tls'
import {spawn} from 'node:child_process'
import pg from 'pg'
import {hashPassword} from '../backend/security.mjs'

// Run in an isolated compose run container, never inside the live server process.
const env=process.env,dbURL=new URL(env.DATABASE_URL)
assert.equal(dbURL.hostname,'db')
assert.equal(env.GYM_TEST_DB,'local')
const root=new pg.Client({connectionString:dbURL.href})
const name='lan_'+randomBytes(8).toString('hex')
await root.connect()
await root.query('create database '+name)
dbURL.pathname='/'+name
const db=new pg.Client({connectionString:dbURL.href})
const child=spawn(process.execPath,['--import','./tests/siteverify.fixture.mjs','backend/server.mjs'],{stdio:'inherit',env:{...env,LAN_TEST_CHECKIN:'true',DATABASE_URL:dbURL.href,ADMIN_EMAIL:'test@example.com',BREVO_API_KEY:'',TURNSTILE_SECRET_KEY:'fixture',EMAIL_TRANSPORT:'mailpit',MAILPIT_HOST:'127.0.0.1',PUSH_ENABLED:'false'}})
try{
 await db.connect()
 for(let i=0;i<100;i++){
  try{if((await fetch('http://127.0.0.1:4173/api/health',{headers:{host:'127.0.0.1:4174'}})).ok)break}catch{}
  await new Promise(r=>setTimeout(r,70))
 }
 const email='wifi@example.test',password=randomBytes(16).toString('hex')
 const {rows:[{id}]}=await db.query("insert into accounts(id,email,name,role,status,password_hash) values(gen_random_uuid(),$1,'WiFi QA','member','active',$2) returning id",[email,hashPassword(password)])
 await db.query("insert into memberships(id,member_id,plan_name,price_paise,starts_on,expires_on) values(gen_random_uuid(),$1,'QA',0,current_date-2,current_date+1)",[id])
 await db.query("insert into qr_codes(id,payload_hash,payload) values(gen_random_uuid(),'test','test')")
 let cookie=''
 const call=(path,data,status=200,tls=true)=>new Promise((resolve,reject)=>{
 const origin=tls?env.LAN_ORIGIN:env.APP_URL
 const headers={host:new URL(origin).host,origin,cookie,'content-type':'application/json'}
 const req=(tls?https:http).request({host:'127.0.0.1',port:tls?4444:4173,path:'/api/'+path,headers,method:data?'POST':'GET',ca:Buffer.from(env.TEST_CA,'base64'),checkServerIdentity:(_,cert)=>checkServerIdentity(new URL(origin).hostname,cert)},res=>{
 let buf='';res.on('data',c=>buf+=c);res.on('end',()=>{
 if(res.statusCode!==status)return reject(Error(path+' '+res.statusCode+' '+buf.slice(0,90)))
 if(res.headers['set-cookie'])cookie=res.headers['set-cookie'][0].split(';')[0]
 resolve(JSON.parse(buf))})})
 req.on('error',reject);req.end(data?JSON.stringify(data):undefined)
 })
 await call('auth/login',{turnstileToken:'login',role:'member',email,password})
 assert.equal((await call('state')).localScan,true)
 await call('scan',{payload:'invalid'},400)
 await call('scan',{payload:'test',localScan:true},400,false)
 await db.query("update gym_settings set latitude=19.808069,longitude=72.7447288,address='Boisar'")
 assert.equal((await call('state')).localScan,true)
 await call('scan',{payload:'test',localScan:true},400,false)
 await call('scan',{payload:'test'})
 await call('scan',{payload:'test'},409)
 assert.match((await call('state')).visits[0].reason,/Local HTTPS/)
 assert.equal((await call('state',undefined,200,false)).localScan,false)
 assert.equal((await db.query('select address from gym_settings')).rows[0].address,'Boisar')
 console.log('LAN HTTPS QR with saved GPS, bad QR, duplicate and HTTP rejection passed')
}finally{
 child.kill();await db.end();await root.query('drop database '+name+' with (force)');await root.end()
}
import http from 'node:http'
