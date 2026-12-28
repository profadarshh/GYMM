import {networkInterfaces,tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,unlinkSync,rmdirSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {X509Certificate} from 'node:crypto'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const addresses=Object.entries(networkInterfaces()).flatMap(([name,items])=>items
 .filter(i=>!i.internal&&i.family==='IPv4'&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))
 .map(i=>({name,ip:i.address})))
const candidates=addresses.filter(a=>/wi-?fi|wlan/i.test(a.name))
const ip=process.argv[2]||(candidates.length===1?candidates[0].ip:addresses.length===1?addresses[0].ip:null)
if(!addresses.some(a=>a.ip===ip))throw Error('Choose your private Wi-Fi address with npm run lan -- IP')
const dir=resolve('.gym-lan'),tls=join(dir,'tls'),ca=join(dir,'Muscle-Factory-CA.crt')
mkdirSync(tls,{recursive:true,mode:0o700})
const key=join(tls,'server.key'),cert=join(tls,'server.pem')
let reuse=false
try{
 const leaf=new X509Certificate(readFileSync(cert)),root=new X509Certificate(readFileSync(ca))
 if(leaf.checkIP(ip)&&leaf.verify(root.publicKey)&&Date.parse(leaf.validTo)>Date.now()+86400000&&existsSync(key))reuse=true
}catch{}
if(!reuse){
 const gitSSL='C:/Program Files/Git/usr/bin/openssl.exe'
 const ssl=(...args)=>execFileSync(existsSync(gitSSL)?gitSSL:'openssl',args,{windowsHide:true,stdio:'pipe'})
 const temp=mkdtempSync(join(tmpdir(),'gym-lan-')),caKey=join(temp,'root.key'),csr=join(temp,'leaf.csr'),ext=join(temp,'leaf.cnf')
 try{
  // Discard the signing key after issuing this single test certificate.
  ssl('req','-x509','-newkey','rsa:3072','-nodes','-keyout',caKey,'-out',ca,'-days','100','-subj','/CN=Muscle Factory LAN '+ip,'-addext','basicConstraints=critical,CA:TRUE,pathlen:0','-addext','keyUsage=critical,keyCertSign,cRLSign')
  ssl('req','-new','-newkey','rsa:2048','-nodes','-keyout',key,'-out',csr,'-subj','/CN='+ip)
  writeFileSync(ext,'basicConstraints=critical,CA:FALSE\nsubjectAltName=IP:'+ip+'\nextendedKeyUsage=serverAuth\nkeyUsage=critical,digitalSignature,keyEncipherment\n')
  ssl('x509','-req','-in',csr,'-CA',ca,'-CAkey',caKey,'-set_serial','2','-days','90','-extfile',ext,'-out',cert)
 }finally{
  for(const f of [caKey,csr,ext])if(existsSync(f))unlinkSync(f)
  rmdirSync(temp)
 }
}
execFileSync('docker',['compose','-f','docker-compose.yml','-f','docker-compose.lan.yml','up','-d','--build','app'],{env:{...process.env,GYM_LAN_IP:ip},stdio:'inherit'})
console.log('Member portal https://'+ip+':4444/?portal=member')
console.log('Transfer only',ca,'to your own test phone. SHA-256',new X509Certificate(readFileSync(ca)).fingerprint256)
