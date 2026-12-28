import {execFileSync} from 'node:child_process'
import {X509Certificate,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import https from 'node:https'
import QR from 'qrcode'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',windowsHide:true}).trim()
const id=docker('compose','ps','-q','app')
const origin=docker('exec',id,'node','-p','process.env.LAN_ORIGIN')
if(!/^https:\/\/[\d.]+:4444$/.test(origin))throw Error('Start npm run lan first')
const {hostname}=new URL(origin)
const ca=readFileSync('.gym-lan/Muscle-Factory-CA.crt')
const root=new X509Certificate(ca)
await new Promise((ok,fail)=>https.get(origin+'/api/health',{ca,timeout:5000},res=>{
 res.resume()
 if(res.statusCode===200)ok()
 else fail(Error('Gym service not ready'))
}).on('error',fail).on('timeout',()=>fail(Error('Network timeout'))))

// Serve only the public DER bytes. No filesystem mounts or application secrets.
const ticket='/'+randomBytes(16).toString('hex')+'/Muscle-Factory-CA.crt'
const serve=`
 const bytes=Buffer.from(process.env.CERT,'base64')
 require('http').createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  if(req.url!==process.env.TICKET||!['GET','HEAD'].includes(req.method)){
   res.writeHead(404);res.end();return
  }
  res.writeHead(200,{'Content-Type':'application/x-x509-ca-cert',
    'Content-Disposition':'attachment; filename="Muscle-Factory-CA.crt"',
    'Content-Length':bytes.length})
  res.end(bytes)
 }).listen(8080,'0.0.0.0')
 setTimeout(()=>process.exit(0),30*60*1000)
`
const name='muscle-factory-phone-setup'
if(docker('ps','-q','--filter','name=^/'+name+'$','--filter','label=gym.public-cert=true'))docker('stop',name)
docker('run','--rm','-d','--name',name,'--label','gym.public-cert=true','--read-only','--user','node',
 '--cap-drop=ALL','--security-opt','no-new-privileges','--memory','96m','--pids-limit','32',
 '-p',hostname+':4480:8080','-e','CERT='+root.raw.toString('base64'),'-e','TICKET='+ticket,
 'node:24-bookworm-slim','node','-e',serve)
const download='http://'+hostname+':4480'+ticket,portal=origin+'/?portal=member'
let ready=false
for(let i=0;i<15&&!ready;i++){
 await new Promise(r=>setTimeout(r,400))
 try{
  const r=await fetch(download,{redirect:'error',signal:AbortSignal.timeout(2000)})
  ready=r.ok&&root.raw.equals(Buffer.from(await r.arrayBuffer()))
 }catch{}
}
if(!ready)throw Error('Certificate download unavailable')
const qr=url=>QR.toDataURL(url,{width:300,margin:4,errorCorrectionLevel:'M'})
const page=resolve('.gym-lan/phone-setup.html')
writeFileSync(page,`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Muscle Factory • Phone setup</title><style>
body{margin:4vh auto;padding:0 24px;max-width:940px;background:#f2f7f4;color:#122e24;font:16px/1.5 system-ui}
b{color:#086347}h1,h2,p{margin:6px 0}main{display:flex;flex-wrap:wrap;gap:20px;margin:22px 0}
section{flex:1 1 310px;min-width:0;padding:20px;background:white;border:1px solid #d3e4db;border-radius:20px}
img{display:block;width:min(100%,260px);margin:auto}code{overflow-wrap:anywhere}h2{font-size:20px}
</style><b>MUSCLE FACTORY</b><h1>Connect your test phone</h1>
<p>Join the same trusted Wi-Fi as this laptop. Scan with your phone camera.</p>
<main><section><h2>1. Download the test certificate</h2><img alt="Certificate QR" src="${await qr(download)}">
<b>Download expires at ${new Date(Date.now()+29*60000).toLocaleTimeString()}</b>
<p>Android • Search Settings for “Install a certificate”, choose CA certificate and select the file.</p>
<p>iPhone • Install the downloaded profile, then enable trust in General → About → Certificate Trust Settings.</p></section>
<section><h2>2. Open the member portal</h2><img alt="Member portal QR" src="${await qr(portal)}">
<b>${portal}</b><p>Only sign in if the browser shows no certificate warning. Keep Docker running.</p>
<p>Run <code>npm run phone</code> from C:\\GYM to refresh the download.</p></section></main>
<b>Before trusting the certificate</b><p>Check the SHA-256 fingerprint below. If you cannot verify it, transfer the original .crt file by USB instead. Remove the test root after testing.</p>
<code>${root.fingerprint256}</code></html>`)
console.log('Verified HTTPS and public certificate bytes. Open',page)
