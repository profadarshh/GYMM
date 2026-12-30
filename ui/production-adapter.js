/* Runs inside the reference's closure. Backend state is never saved to localStorage. */
function emptyState() {
  let preferences = {}
  try { preferences = JSON.parse(localStorage.getItem('algions-preferences') || '{}') } catch {}
  return { gym: '', owner: {}, members: [], plans: [], visits: [], role: 'guest',
    dark: !!preferences.dark, accent: preferences.accent || 'iron', still: !!preferences.still,
    alerts: preferences.alerts !== false, logs: [], inbox: [], messages: [], deliveries: [], radius: 120 }
}
let live, requestBusy = false, setupToken = '', activation = false, pickedLocation = null, turnstileToken = '', turnstileWidget = null
const memberIds = new Map(), planIds = new Map()
function numberId(map, id, first) { if (!map.has(id)) map.set(id, first + map.size); return map.get(id) }
function localStamp(value) {
  if (!value) return today+'T00:00'
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value)).map(p=>[p.type,p.value]))
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}
save = function () {
  try { localStorage.setItem('algions-preferences', JSON.stringify({dark:db.dark,accent:db.accent,still:db.still,alerts:db.alerts})) } catch {}
}
async function request(path, body) {
  let response
  try { response = await fetch('/api/'+path, {method:body===undefined?'GET':'POST',credentials:'same-origin',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)}) }
  catch { const error=new Error('The server is temporarily unavailable. Please try again shortly.');error.code='SERVER_UNAVAILABLE';throw error }
  const data = await response.json().catch(()=>({}))
  if (!response.ok) {
    const error=new Error(data.error || `Request failed (${response.status}). Please try again.`);error.code=data.code;error.details=data.details
    if (response.status===401 && !path.startsWith('auth/')) { db.role='guest'; page='login'; render(); history.replaceState({},'', '/login');notify(data.code==='SESSION_REVOKED'?data.error:'Your session has expired. Please sign in again.') }
    throw error
  }
  return data
}
function hydrate(data) {
  live = data
  if (data.a.role==='member' && !memberIds.size) memberIds.set(data.a.id,1001)
  const rawPlans = [...(data.plans || [])]
  for (const m of data.members) if (m.plan_id && !rawPlans.some(p=>p.id===m.plan_id)) {
    const h=data.history.find(h=>h.plan_id===m.plan_id)
    rawPlans.push({id:m.plan_id,name:m.plan,price_paise:h?.price_paise||0,months:0,duration_days:0})
  }
  const plans=rawPlans.map(p=>({...p,backendId:p.id,id:numberId(planIds,p.id,1),months:p.months||0,days:p.duration_days,price:p.price_paise/100}))
  plans.push({id:0,name:'No plan assigned',months:0,days:0,price:0,archived:true})
  db={...db,gym:data.gym.name||'',role:data.a.role==='admin'?'owner':'member',owner:{...data.a,pic:-1},
    radius:data.gym.radius_m,qr:data.qr?.payload,qrDate:data.qr?.created_at?.slice(0,10)||today,
    plans,members:data.members.map(m=>({...m,backendId:m.id,id:numberId(memberIds,m.id,1001),pic:-1,plan:m.plan_id?numberId(planIds,m.plan_id,1):0,end:m.expires_on||'1970-01-01',joined:(m.created_at||today).slice(0,10),pending:m.status==='pending'})),
    visits:data.visits.map(v=>({...v,mid:numberId(memberIds,v.member_id,1001),date:v.gym_date,at:localStamp(v.checked_in_at).slice(11),method:v.method==='qr'?'QR':'Manual'})),
    inbox:data.notes.map(n=>({...n,when:localStamp(n.created_at),sent:localStamp(n.created_at),type:'Bell',read:!!n.read_at||!!n.deleted_at,mine:true})),
    messages:[], campaigns:data.campaigns||[], advertisements:data.advertisements||[], memberHistory:data.memberHistory||[], deliveries:(data.jobs||[]).map(j=>({...j,mid:numberId(memberIds,j.target,1001)})),
    logs:(data.logs||[]).map(l=>[l.operation,l.actor||'System',localStamp(l.created_at)])}
  db.messages=db.inbox
}
async function refresh() { hydrate(await request('state')); }
async function mutate(path, body, message) { await request(path,body); await refresh(); finish(message) }
function settingsBody(changes={}) {
  const g=live.gym
  return {name:g.name,address:g.address||'',contact:g.contact||'',lat:g.latitude??'',lon:g.longitude??'',radius:g.radius_m,accuracy:g.accuracy,reminders:g.reminders,...changes}
}
async function forgotSheet() {
  turnstileToken=''
  sheet('Recover access',form('forgot',field('Email address','email','','email','required')+'<div id="turnstile-box" class="turnstileBox" aria-label="Security check"></div><p id="turnstile-help" class="hint">Complete the security check before requesting a recovery email.</p>','Send recovery email'))
  const box=$('#turnstile-box'), help=$('#turnstile-help')
  try {
    const configResponse=await fetch('/api/public-config',{credentials:'same-origin',cache:'no-store'}),config=await configResponse.json().catch(()=>({}))
    if(!configResponse.ok) { if(help)help.textContent=config.error||'The security check is temporarily unavailable. Please try again.'; return }
    if(!config.turnstileSiteKey) { if(help)help.textContent='CAPTCHA is not configured yet. Contact the gym owner.'; return }
    if(!window.turnstile) await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.onload=resolve;script.onerror=reject;document.head.appendChild(script)})
    if(!box||!window.turnstile)return
    turnstileWidget=window.turnstile.render(box,{sitekey:config.turnstileSiteKey,callback:token=>{turnstileToken=token;if(help)help.textContent='Security check complete.'},'expired-callback':()=>{turnstileToken='';if(help)help.textContent='The security check expired. Please complete it again.'},'error-callback':()=>{turnstileToken='';if(help)help.textContent='Security check failed. Please try again.'}})
  } catch { if(help)help.textContent='Unable to load the security check. Please try again.' }
}
function locationNumber(value, fallback) { const n=Number(value); return Number.isFinite(n)?n:fallback }
function mapTiles(lat,lon,zoom=15) {
  const scale=2**zoom, x=(lon+180)/360*scale, y=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*scale, tx=Math.floor(x),ty=Math.floor(y)
  return {zoom,tx,ty}
}
function mapPicker(lat,lon) {
  const d=.012
  const mapUrl=`https://www.openstreetmap.org/export/embed.html?bbox=${lon-d}%2C${lat-d}%2C${lon+d}%2C${lat+d}&layer=mapnik&marker=${lat}%2C${lon}`
  return `<section class="locationPicker"><div class="mapCanvas"><iframe title="Gym location map" src="${mapUrl}"></iframe><div class="mapHit" data-map data-lat="${lat}" data-lon="${lon}"><span class="mapPin" aria-hidden="true">${icon('MapPin',28)}</span></div></div><p class="hint">Tap the map to place the gym marker, or use your current location.</p><div class="pair"><button type="button" class="btn outline" data-a="location">${icon('LocateFixed',17)}Use current location</button><button type="button" class="btn" data-a="mapSave">Use this location</button></div><p id="mapCoords" class="hint">${lat.toFixed(6)}, ${lon.toFixed(6)}</p></section>`
}
function locationPicker(lat,lon) { pickedLocation={lat,lon}; sheet('Choose gym location',mapPicker(lat,lon)) }
function currentPosition() { return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>resolve({lat:p.coords.latitude,lon:p.coords.longitude}),reject,{enableHighAccuracy:true,timeout:15000,maximumAge:0})) }
const originalGo=go, originalRender=render, originalLogin=login, originalAct=act, originalSubmit=submit, originalShell=shell, originalSettings=settings, originalMemberHome=memberHome, originalDirectory=directory
go = function(p,opts={},fromBack=false) {
  originalGo(p,opts,fromBack)
  const url=page==='login'?'/login':`/${owner()?'owner':'member'}${page==='home'?'':'/'+page}`
  history.replaceState(history.state,'',url)
}
render = function() { originalRender(); document.title=db.gym ? (pages[page]?.[0]||'Gym')+' · '+db.gym : (pages[page]?.[0]||'Gym Portal') }
login = function() {
  return originalLogin().replace(/value="[^"]*"/g,'value=""').replaceAll('autocomplete="off"','autocomplete="on"').replace('Demo details are prefilled','Use your registered account credentials.')
}
shell = function() {
  return originalShell().replace(/<button[^>]*data-a="switch"[\s\S]*?<\/button>/,'').replace('Account and demo views','Account')
}
account = function() { sheet('Account',row('go:profile',person(),person().name,'View profile')+row('go:settings','Settings','Settings')+row('logout','LogOut','Sign out')) }
more = function() { return title('More')+panel('Account',row('account',person(),person().name,owner()?'Gym owner':'Member')+navList().filter(p=>!['home','members','attendance','qr','membership','scan'].includes(p)).map(p=>row('go:'+p,pages[p][1],pages[p][0])).join('')+row('logout','LogOut','Sign out')) }
settings = function() {
  const setup = owner() && !db.gym ? panel('Complete your gym setup','<p>Please configure your gym name to personalize your application.</p>'+btn('gym','Configure gym name','Dumbbell','btn lime'),'','gapTop') : ''
  return setup + originalSettings().replace('Demo settings','Account settings').replace(/<button[^>]*data-a="reset"[\s\S]*?<\/button>/,'').replace('Changes stay in this browser. Sign-in, messages and location checks are simulated.','Appearance preferences apply to this browser. Account and gym changes are saved securely.')+
    panel('Notifications',row('push','Bell','Browser notifications',live.deviceEnabled?'Enabled on this device':'Enable alerts on this device',btn('push',live.deviceEnabled?'Disable':'Enable','','btn small')),'','gapTop')
}
memberHome = function() { return originalMemberHome()+(live.ads||[]).map(a=>panel(esc(a.title),'<p>'+esc(a.body)+'</p>','','gapTop')).join('') }
directory = function() { const history=(db.memberHistory||[]).map(h=>{const m=h.snapshot?.member||{};return row('deletedMember:'+h.id,'Archive',m.name||'Deleted member',m.email||'',tag('Deleted'))}).join('');return originalDirectory()+(history?panel('Deleted member history',history,'','gapTop'):'') }
const originalAvatar=avatar
document.addEventListener('error',event=>{if(event.target.matches?.('.avatarPhoto img'))event.target.remove()},true)
avatar = function(m) { if(m?.avatar){const src=String(m.avatar).startsWith('r2:')?'/api/avatar/'+(m.backendId||m.id):m.avatar, initials=esc((m.name||'Member').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase());return `<span aria-hidden="true" class="avatar avatarPhoto"><span class="avatarFallback">${initials}</span><img src="${esc(src)}" alt="" loading="lazy"></span>`} return originalAvatar(m||{id:0,name:'Member',pic:-1}) }
const originalBadge=badge
// Account restrictions remain enforced by the API; display the actual status.
function accountBadge(m) { return m.status==='active'?originalBadge(m):tag(m.status==='pending'?'Pending':m.status,'warn') }
memberForm = function(id) {
  const m=member(id)||{}, options=db.plans.filter(p=>p.backendId&&!p.archived).map(p=>[p.id,p.name])
  sheet(id?'Edit member':'Add member',form('member:'+id,field('Full name','name',m.name,'text','required maxlength="80"')+field('Email address','email',m.email,'email',id?'required readonly':'required')+field('Phone','phone',m.phone,'tel','required')+(id?'':select('Membership plan','plan',options,m.plan)+field('Start date','start',today,'date'))+field('Notes','notes',m.notes||'','text','maxlength="1000"'),id?'Save changes':'Add member'))
}
memberSheet = function(id) {
  const m=member(id); if(!m) throw Error('Member no longer available. Refresh the list.')
  sheet('Member details','<div class="identity">'+avatar(m)+'<h2>'+esc(m.name)+'</h2><small>'+esc(m.code||'')+'</small>'+accountBadge(m)+'</div>'+kv('Email',m.email)+kv('Phone',m.phone||'Not added')+kv('Plan',plan(m.plan).name)+kv('Expiry',m.plan?full(m.end):'No plan assigned')+'<div class="pair memberActions gapTop">'+btn('edit:'+id,'Edit','Pencil','btn outline')+btn('renew:'+id,'Renew','Repeat2')+btn('memberQr:'+id,'Issue member QR','QrCode','btn outline')+btn('revokeQr:'+id,'Revoke QR','Shield','btn outline')+btn('deleteMember:'+id,'Delete permanently','Trash2','btn outline danger')+'</div>'+row('report:'+id,'CalendarDays','Attendance report')+row('check:'+id,'UserRoundCheck','Check in')+row('history:'+id,'History','Visit history')+row('invite:'+id,'Mail','Send account invitation')+row('status:'+id,'UserRound',m.status==='suspended'?'Activate account':'Suspend account'))
}
function attendanceReport(m,rows) { const month=today.slice(0,7),last=new Date(Number(month.slice(0,4)),Number(month.slice(5))-1+1,0).getDate(),present=new Set(rows.map(v=>v.date||v.gym_date).filter(d=>d?.startsWith(month))),cells=Array.from({length:last},(_,i)=>{const d=month+'-'+String(i+1).padStart(2,'0'),future=d>today;return `<span class="memberDay ${present.has(d)?'present':future?'future':'absent'}" title="${d}">${i+1}</span>`}).join('');return sheet(esc(m.name)+' · Attendance','<div class="attendanceSummary"><strong>'+present.size+'</strong><span>days present in '+esc(month)+'</span></div><div class="memberCalendar">'+cells+'</div><div class="calendarLegend"><span class="present">Present</span><span class="absent">Absent</span><span class="future">Future</span></div>') }
renewForm = function(id) { const m=member(id); ui.renewID=id;sheet('Renew membership',form('renew:'+id,select('Choose a plan','renewPlan',db.plans.filter(p=>p.backendId&&!p.archived).map(p=>[p.id,p.name]),m.plan)+'<div id="estimate">'+estimate(m,m.plan)+'</div>','Confirm renewal')) }
estimate = function(m,id) {const p=plan(id);return kv('Duration',p.months?p.months+' months':p.days+' days')+kv('Amount',money(p.price))+'<p class="hint">Remaining membership validity is preserved. The server confirms the final expiry date.</p>'}
planForm = function(id) { const p=plan(id)||{};sheet(id?'Edit plan':'New plan',form('plan:'+id,field('Plan name','name',p.name,'text','required maxlength="80"')+field('Duration','duration',p.months||p.days||1,'number','required min="1" max="3650"')+select('Unit','unit',[['Months','Months'],['Days','Days']],p.months?'Months':'Days')+field('Price (₹)','price',p.price??0,'number','required min="0" step="0.01"'),'Save plan')) }
planList = function() { const plans=db.plans.filter(p=>p.backendId&&!p.archived);return title('Plans',plans.length+' membership options',btn('plan','New plan','Plus'))+'<div class="planGrid">'+plans.map(p=>'<section class="card package"><div class="packInfo"><div class="duration">'+(p.months||p.days)+'<small>'+(p.months?'months':'days')+'</small></div><div class="grow"><h2>'+esc(p.name)+'</h2><strong>'+money(p.price)+'</strong></div>'+ib('plan:'+p.id,'Pencil','Edit '+p.name)+'</div>'+btn('byplan:'+p.id,icon('UsersRound',17)+db.members.filter(m=>m.plan===p.id).length+' members'+icon('ChevronRight',17),'','packLink')+'</section>').join('')+'</div>' }
checkSheet = function(id) { if(!id)return sheet('Manual check-in',search('checksearch','Find a member')+'<div id="options">'+checkOptions()+'</div>');const m=member(id);sheet('Manual check-in','<div class="miniuser">'+avatar(m)+'<h3>'+esc(m.name)+'</h3></div>'+form('check:'+id,'<p>Records attendance for today at the current time.</p>'+field('Reason','reason','','text','required maxlength="500"'),'Confirm check-in')) }
qrValue = function() { if(!live.qr?.payload)throw Error('Generate a gym QR code first.');return live.qr.payload }
const referenceQRPage=qrPage
qrPage = function() {
  const poster = live.qr?.payload?referenceQRPage():title('QR code','Gym check-in')+panel('No active QR code','<p>Generate a code for members to check in.</p>'+btn('generate','Generate QR code','QrCode','btn gapTop'))
  return panel('Member check-in',btn('camera','Scan member QR','Camera')+'<label class="field gapTop">Or choose a QR image<input id="member-qr-file" type="file" accept="image/png,image/jpeg,image/webp"></label>')+poster
}
qrSvg = function() { return live.svg||'' }
profile = function() { const m=person();return title('Profile','',btn('editprofile','Edit profile','Pencil'))+panel('Account','<div class="identity">'+avatar(m)+'<h2>'+esc(m.name)+'</h2></div>'+kv('Email',m.email)+kv('Phone',m.phone||'Not added')+(db.gym?kv('Gym',db.gym):'')+row('password','LockKeyhole','Change password')+row('logout','LogOut','Sign out'),'','compact') }
membership = function() {const m=me(),p=plan(m.plan);return title('My membership')+'<div class="memberPass"><div class="cardFace">'+brand()+'<div class="idOwner">'+avatar(m)+'<div class="grow"><h2>'+esc(m.name)+'</h2><small>'+esc(m.code||'')+'</small></div></div><div class="passDetails"><div class="grow"><small>Plan</small><strong>'+esc(p.name)+'</strong></div><div><small>Valid until</small><strong>'+(m.plan?full(m.end):'Not assigned')+'</strong></div></div></div>'+panel('Plan details',kv('Member since',full(m.joined))+kv('Plan price',money(p.price))+btn('memberQr','Create my QR','QrCode','btn wide gapTop')+btn('request','Request renewal','Repeat2','btn wide gapTop'),accountBadge(m),'details')+'</div>'}
function setupForm() {sheet(activation?'Activate account':'Set your password',form('setup',(activation?field('Temporary password','temp','','password','required autocomplete="one-time-code"'):'')+field('New password','password','','password','required minlength="10" maxlength="200" autocomplete="new-password"'),'Save password'))}
async function avatarData(file) { if(!file||!file.size)return undefined; if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('Choose a JPG, PNG, or WebP image.'); if(file.size>8*1024*1024)throw Error('Profile images must be smaller than 8 MB.'); const image=await createImageBitmap(file),scale=Math.min(1,512/Math.max(image.width,image.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/webp',.82) }
async function download(path,name) {
  const r=await fetch('/api/'+path,{credentials:'same-origin'});if(!r.ok)throw Error('Download failed. Please sign in and try again.')
  const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
scanner = function() {return title('Scan to check in')+'<section class="card compact qrpanel"><div class="scanner">'+icon('ScanLine',92)+'</div><h2>'+esc(db.gym||'Gym Portal')+'</h2><p>Scan the gym QR code. An active membership and verified location are required.</p><div class="stack">'+btn('camera','Use camera','Camera')+form('scan-code',field('QR code value','payload','','text','required minlength="16" maxlength="256"'),'Verify code and location')+'</div></section>'}
function attendanceConfirmation(result, already=false) {
  const m=result.member, v=result.attendance||{}, at=result.details?.checked_in_at||v.checked_in_at
  const photo=avatar({...m,pic:-1,avatar:m.avatar?'/api/avatar/'+encodeURIComponent(m.id):null})
  const mark=already?'<div class="infoMark">i</div>':'<div class="successMark">✓</div><span class="verifiedLabel">VERIFIED</span>'
  sheet(already?'Attendance already marked':'Attendance recorded',
    '<div class="attendanceVerified '+(already?'already':'')+'"><div class="verifyPhoto">'+photo+'</div>'+mark+
    '<h2>'+esc(m.name)+'</h2>'+kv('Member ID',m.code||'Not assigned')+kv('Date',localStamp(at).slice(0,10))+
    kv('Check-in time',result.details?.check_time||localStamp(at).slice(11))+(m.validity?kv('Membership',m.validity):'')+
    btn('go:home','Back to dashboard','','btn lime wide gapTop')+'</div>')
}
let checkingIn=false
async function checkIn(payload) {
  if(checkingIn)return
  checkingIn=true
  try {
    let result
    if(owner()) result=await request('scanMember',{memberToken:payload})
    else {
      const position=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000,maximumAge:0}))
      result=await request('scan',{payload,lat:position.coords.latitude,lon:position.coords.longitude,accuracy:position.coords.accuracy,time:Date.now()})
    }
    if(result.verified!==true||result.status!=='recorded'||!result.attendance?.id||!result.member?.id||result.attendance.member_id!==result.member.id)throw Error('Attendance could not be confirmed. Check the attendance log.')
    attendanceConfirmation(result)
    await refresh().catch(()=>notify('Attendance saved. Refresh to update the dashboard.'))
  } catch(error) {
    if(error.code==='ATTENDANCE_ALREADY_MARKED'&&error.details?.member)attendanceConfirmation({member:error.details.member,details:error.details},true)
    else throw error
  } finally {checkingIn=false}
}
async function decodeFrame(source,canvas) {
  const w=source.videoWidth||source.width,h=source.videoHeight||source.height
  if(!w||!h)return ''
  const scale=Math.min(1,1024/Math.max(w,h))
  canvas.width=Math.max(1,Math.round(w*scale))
  canvas.height=Math.max(1,Math.round(h*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  return window.decodeGymQr(ctx.getImageData(0,0,canvas.width,canvas.height))
}
document.addEventListener('change',async event=>{
  const input=event.target
  if(input.id!=='member-qr-file'||!input.files[0])return
  const file=input.files[0]
  input.value=''
  try {
    if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Select a PNG, JPEG or WebP up to 8 MB.')
    const bitmap=await createImageBitmap(file)
    const token=await decodeFrame(bitmap,document.createElement('canvas')).finally(()=>bitmap.close())
    if(!token)throw Error('No QR code found. Choose a clearer image.')
    if(input.isConnected&&owner())await checkIn(token)
  } catch(error){notify(error.message)}
})
startCam = async function() {
  if(checkingIn)return
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera requires HTTPS and permission.')
  sheet(owner()?'Scan member QR':'Scan gym code','<video id="live-camera" playsinline muted style="width:100%;border-radius:var(--r)"></video><p class="hint">Keep the entire QR code in view.</p>')
  const video=$('#live-camera'),canvas=document.createElement('canvas')
  let stream
  try {
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
    if(!video.isConnected)return
    cam=stream
    video.srcObject=stream
    await video.play()
    while(video.isConnected&&cam===stream){
      if(!stream.active)throw Error('Camera disconnected.')
      const token=await decodeFrame(video,canvas)
      if(!video.isConnected||cam!==stream)return
      if(token){closeSheet();await checkIn(token);return}
      await new Promise(resolve=>setTimeout(resolve,160))
    }
  } catch(error){
    if(video.isConnected)closeSheet()
    throw error
  } finally {
    stream?.getTracks().forEach(track=>track.stop())
    if(cam===stream)cam=null
  }
}
async function togglePush() {if(live.deviceEnabled){await mutate('push',{token:''},'Notifications disabled');return}if(!live.firebase||!live.vapid)throw Error('Push notifications are not configured for this gym.');const token=await window.algionsPushToken(live.firebase,live.vapid);await mutate('push',{token},'Notifications enabled')}
function messagesPage() {
  const active=db.inbox.filter(n=>!n.deleted_at&&n.when.slice(0,10)===today&&(ui.tab!=='unread'||!n.read)),history=db.inbox.filter(n=>n.deleted_at||n.when.slice(0,10)!==today),campaigns=(db.campaigns||[]),noteRow=n=>row('notice:'+n.id,n.type,n.title,n.body,tag(n.read?'Read':'Unread')),campaignRow=c=>row('campaign:'+c.id,'Megaphone',c.title,c.sent?'Sent':'Scheduled',tag(c.deleted_at?'Deleted':'Announcement'))
  return title('Notifications','',owner()?btn('create','Create message','Plus'):'')+'<div class="toolbar">'+tabs([['all','All'],['unread','Unread ('+db.inbox.filter(n=>!n.read&&!n.deleted_at).length+')']],ui.tab||'all','tab')+btn('read','Mark all read','Check','btn outline')+'</div>'+panel('Today',active.map(noteRow).join('')||empty('No notifications today'))+panel('History',history.map(noteRow).join('')||empty('No notification history'),'','gapTop')+(owner()?panel('Announcements',campaigns.map(campaignRow).join('')||empty('No announcements'),'','gapTop')+panel('Delivery history',db.deliveries.map((j,i)=>row(j.status==='Failed'?'retry:'+i:'delivery','Mail',j.title||'Notification',j.channel,tag(j.status))).join('')||empty('No deliveries'),'','gapTop'):'')
}
inbox=messagesPage
composer = function(kind,d={}) {sheet(kind,form('compose:'+kind,'<input type="hidden" name="recordId" value="'+esc(d.id||'')+'">'+field('Title','title',d.title||'','text','required maxlength="120"')+'<label><span>Message</span><textarea name="body" required maxlength="1000">'+esc(d.body||'')+'</textarea></label>'+select('Audience','aud',[['all','All members'],...db.members.map(m=>[m.id,m.name])],d.aud||'all'),'Preview'))}
act = async function(action) {
  if(requestBusy)return
  const [a,id='']=action.split(':'),m=member(id)
  try {
    if(a==='popupManager'){await popupManager();return}
    const postActions=['logout','refresh','replaceYes','generate','retry','read','notice','deleteNotice','publish','request','push','statusYes','inviteYes','qrfile','issueQr','revokeQrYes','file','location','mapSave','campaign','editCampaign','deleteCampaign','deleteCampaignYes']
    if(postActions.includes(a))requestBusy=true
    if(a==='switch'||a==='simulate'||a==='scanconfirm'||a==='reset'||a==='resetYes'||a==='restore')throw Error('This action is not available on a live account.')
    if(a==='logout'){await request('logout',{});live=null;memberIds.clear();planIds.clear();db=emptyState();go('login');return}
    if(a==='refresh'){await refresh();finish('Refreshed');return}
    if(a==='forgot'){await forgotSheet();return}
    if(a==='replace'){confirmSheet('Replace QR code?','The current code will stop working. Display the new code after replacement.','replaceYes','Replace');return}
    if(a==='replaceYes'||a==='generate'){await mutate(a==='generate'?'generate':'replace',{},'QR code ready');return}
    if(a==='qrfile'){await download('qr/'+id,'gym-qr.'+id);return}
    if(a==='memberQr'){confirmSheet('Create member QR?','This replaces the previous code. Save the new image and keep it private.','issueQr:'+id,'Create QR');return}
    if(a==='revokeQr'){confirmSheet('Revoke member QR?','Only an owner can issue a new code after revocation.','revokeQrYes:'+id,'Revoke');return}
    if(a==='revokeQrYes'){await request('revokeMemberQr',{id:m.backendId});closeSheet();notify('Member QR revoked.');return}
    if(a==='issueQr'){
      const result=await request('memberQr',owner()?{id:m.backendId}:{})
      const src=esc(result.image)
      sheet('Member QR','<img id="personal-qr" style="width:100%" alt="Personal check-in QR" src="'+src+'"><p>Expires '+esc(full(result.expires_at.slice(0,10)))+'</p><a class="btn wide" download="member-qr.png" href="'+src+'">Save QR image</a>')
      return
    }
    if(a==='file'){await download('export/'+id.toLowerCase()+'?type='+encodeURIComponent(ui.report||'Attendance'),'attendance-'+today()+'.'+id.toLowerCase());return}
    if(a==='read'){await mutate('read',{},'Marked all as read');return}
    if(a==='notice'){const n=db.inbox.find(n=>n.id===id);if(!n)return;await request('read',{id});await refresh();if(owner()&&n.target_path?.startsWith('member:')){const target=db.members.find(x=>x.backendId===n.target_path.slice(7));closeSheet();if(target){memberSheet(target.id);return}}render();sheet(n.title,'<div class="reading"><p>'+esc(n.body)+'</p><small>'+when(n.when)+'</small></div><div class="pair gapTop">'+(n.deleted_at?tag('In history'):btn('deleteNotice:'+id,'Delete notification','Trash2','btn outline'))+'</div>');return}
    if(a==='report'){const m=member(id);if(m)attendanceReport(m,db.visits.filter(v=>v.mid===m.id));return}
    if(a==='deletedMember'){const h=(db.memberHistory||[]).find(item=>item.id===id),m=h?.snapshot?.member;if(m)attendanceReport(m,h.snapshot.attendance||[]);return}
    if(a==='deleteMember'){confirmSheet('Permanently delete member?','This removes the account, memberships and attendance data. The owner history snapshot remains available. The email can be registered again later.','deleteMemberYes:'+id,'Delete permanently');return}
    if(a==='deleteMemberYes'){await mutate('deleteMember',{id:m?.backendId||id},'Member permanently deleted');return}
    if(a==='deleteNotice'){await mutate('deleteNotification',{id},'Notification moved to history');return}
    if(a==='campaign'){const c=db.campaigns.find(c=>c.id===id);if(!c)return;sheet(c.title,'<div class="reading"><p>'+esc(c.body)+'</p><small>'+esc(c.sent?'Sent':'Scheduled')+'</small></div><div class="pair gapTop">'+(c.deleted_at?tag('In history'):btn('editCampaign:'+id,'Edit','Pencil','btn outline')+btn('deleteCampaign:'+id,'Delete','Trash2','btn outline'))+'</div>');return}
    if(a==='editCampaign'){const c=db.campaigns.find(c=>c.id===id);if(c)composer('Announcement',{...c,id:c.id,aud:c.target||'all'});return}
    if(a==='deleteCampaign'){confirmSheet('Delete announcement?','It will leave the notification history for the owner and members.','deleteCampaignYes:'+id,'Delete');return}
    if(a==='deleteCampaignYes'){await mutate('deleteAnnouncement',{id},'Announcement moved to history');return}
    if(a==='retry'){await mutate('retry',{id:db.deliveries[id].id},'Retry queued');return}
    if(a==='delivery'){go('notifications');return}
    if(a==='publish'){const d=ui.draft;if(!d)return;const target=d.aud==='all'?null:member(d.aud)?.backendId;if(d.kind==='Announcement'&&d.id){await mutate('editAnnouncement',{id:d.id,title:d.title,body:d.body},'Announcement updated');return}await mutate(d.kind==='Advertisement'?'ad':'announce',{title:d.title,body:d.body,id:d.kind==='Advertisement'?undefined:target,target},d.kind==='Advertisement'?'Advertisement saved':'Announcement queued');return}
    if(a==='request'){await mutate('renewalRequest',{},'Renewal request sent');return}
    if(a==='push'){await togglePush();return}
    if(a==='camera'){await startCam();return}
    if(a==='correct'){const v=db.visits.find(v=>v.id===id);sheet('Edit check-in',form('correct:'+id,field('Time','at',v.at,'time')+field('Reason','reason','','text','required'),'Save changes'));return}
    if(a==='radius'||a==='gym'){const g=live.gym,lat=locationNumber(pickedLocation?.lat??g.latitude,20),lon=locationNumber(pickedLocation?.lon??g.longitude,78);sheet('Gym settings',form('gym',field('Gym name','name',g.name)+field('Address','address',g.address||'','text','')+field('Contact','contact',g.contact||'','text','')+'<div class="locationTools"><span><strong>Gym location</strong><small>Select the point used for member check-ins.</small></span>'+btn('location','Use current location','LocateFixed','btn outline')+btn('map','Pick on map','Map','btn outline')+'</div>'+field('Latitude','lat',lat,'number','step="any" readonly')+field('Longitude','lon',lon,'number','step="any" readonly')+field('Radius (metres)','radius',g.radius_m,'number','required min="10" max="2000"')+field('Maximum GPS error (metres)','accuracy',g.accuracy,'number','required min="1" max="500"')+field('Reminder days','reminders',g.reminders),'Save settings'));return}
    if(a==='map'){const g=live.gym;locationPicker(locationNumber(pickedLocation?.lat??g.latitude,20),locationNumber(pickedLocation?.lon??g.longitude,78));return}
    if(a==='location'){const position=await currentPosition();locationPicker(position.lat,position.lon);return}
    if(a==='mapSave'){if(!pickedLocation)throw Error('Select a location on the map first.');requestBusy=false;closeSheet();act('gym');return}
    if(a==='editprofile'){sheet('Edit profile',form('profile',field('Name','name',live.a.name)+field('Phone','phone',live.a.phone||'','tel','required')+'<label class="fileField"><span>Profile photo</span><input name="avatar" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG, or WebP up to 8 MB.</small></label>','Save profile'));return}
    if(a==='password'){sheet('Change password',form('password',field('Current password','current','','password')+field('New password','password','','password','required minlength="10" maxlength="200"'),'Save password'));return}
    if(a==='status'||a==='invite'){confirmSheet(a==='invite'?'Send account invitation?':'Change account status?',a==='invite'?'An account email will be sent to this member.':'This changes access and revokes existing sessions.',(a==='invite'?'inviteYes:':'statusYes:')+id,'Confirm');return}
    if(a==='statusYes'||a==='inviteYes'){await mutate(a==='statusYes'?'status':'invite',{id:m.backendId,...(a==='statusYes'?{status:m.status==='suspended'?'active':'suspended'}:{})},'Account updated');return}
    return originalAct(action)
  } catch(error) {notify(error.message||'Unable to complete this action.')} finally {requestBusy=false}
}
submit = async function(f) {
  if(requestBusy)return
  const [a,id='']=f.dataset.f.split(':'),d=Object.fromEntries(new FormData(f)),m=member(id)
  const error=f.querySelector('.error');if(error)error.textContent=''
  if(['filter','range'].includes(a))return originalSubmit(f)
  if(a==='compose'){ui.draft={...d,kind:id,id:d.recordId||''};sheet('Preview '+id.toLowerCase(),'<div class="reading"><h3>'+esc(d.title)+'</h3><p>'+esc(d.body)+'</p></div><div class="pair gapTop">'+btn('draft','Edit','Pencil','btn outline')+btn('publish',d.recordId?'Save changes':'Publish','Send')+'</div>');return}
  requestBusy=true
  const button=f.querySelector('button:not([type]),button[type=submit]');if(button)button.disabled=true
  try {
    if(a==='login'){const result=await request('auth/login',{role:loginRole==='owner'?'admin':'member',email:d.email.trim(),password:d.password,remember:!!d.remember});if(result.activation){setupToken=result.activation;activation=true;setupForm();return}await refresh();go('home');return}
    if(a==='forgot'){if(!turnstileToken)throw Error('Complete the CAPTCHA first.');await request('auth/forgot',{email:d.email.trim(),turnstileToken});turnstileToken='';closeSheet();notify('If the account exists, recovery instructions have been sent.');return}
    if(a==='setup'){await request('auth/setup',{token:setupToken,password:d.password,temp:d.temp});setupToken='';closeSheet();go('login');notify('Password saved. Sign in to continue.');return}
    if(a==='member'){await mutate(m?'edit':'create',{id:m?.backendId,name:d.name.trim(),email:d.email.trim(),phone:d.phone.trim(),notes:d.notes,plan:plan(d.plan)?.backendId,start:d.start},m?'Member saved':'Member added and invitation queued');return}
    if(a==='renew'){await mutate('renew',{id:m.backendId,plan:plan(d.renewPlan)?.backendId},'Membership renewed');return}
    if(a==='plan'){await mutate('plan',{id:plan(id)?.backendId,name:d.name,duration:+d.duration,price:+d.price,unit:d.unit},'Plan saved');return}
    if(a==='check'){await mutate('manual',{id:m.backendId,reason:d.reason},'Attendance recorded');return}
    if(a==='correct'){await mutate('correct',{id,time:d.at,reason:d.reason},'Check-in updated');return}
    if(a==='gym'){await mutate('settings',settingsBody(d),'Gym settings saved');return}
    if(a==='profile'){const avatar=await avatarData(d.avatar);await mutate('profile',{name:d.name,phone:d.phone,...(avatar?{avatar}: {})},'Profile saved');return}
    if(a==='password'){await request('password',{current:d.current,password:d.password});db.role='guest';go('login');notify('Password updated. Sign in again.');return}
    if(a==='scan-code'){await checkIn(d.payload.trim());return}
    throw Error('This form is unavailable.')
  } catch(cause){if(a==='forgot'&&turnstileWidget&&window.turnstile){window.turnstile.reset(turnstileWidget);turnstileToken=''}if(error?.isConnected)error.textContent=cause.message||'Unable to save.';else notify(cause.message||'Unable to save.')} finally {requestBusy=false;if(button?.isConnected)button.disabled=false}
}
// Remove residual demo text/IDs without changing the reference layout or assets.
const baseRender=render
render=function(){baseRender();if(page!=='login'){for(const node of app.querySelectorAll('small')){const match=node.textContent.match(/^AG-(\d+)/);if(match){const m=member(match[1]);if(m?.code)node.textContent=node.textContent.replace(match[0],m.code)}}}}
document.addEventListener('click',event=>{const map=event.target.closest?.('[data-map]');if(!map)return;const rect=map.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width-.5,y=(event.clientY-rect.top)/rect.height-.5,lat=locationNumber(map.dataset.lat,20)-y*.017,lon=locationNumber(map.dataset.lon,78)+x*.026/Math.max(.2,Math.cos(locationNumber(map.dataset.lat,20)*Math.PI/180));pickedLocation={lat,lon};map.dataset.lat=lat;map.dataset.lon=lon;const coords=$('#mapCoords');if(coords)coords.textContent=`${lat.toFixed(6)}, ${lon.toFixed(6)}`})
const dashboardHome = home
home = function() {
  return dashboardHome() + btn('camera','Scan member QR','Camera','btn gapTop') + panel('Opening advertisement',btn('popupManager','Manage popup','Megaphone','btn outline'),'','gapTop')
}
async function popupManager() {
  const {popup} = await request('popup?preview=1')
  const id = popup?.id || 'none'
  const status = !popup ? 'No image' : !popup.publication ? 'Draft' : popup.active ? 'Published · Active' : 'Published · Inactive'
  const control = (action,label) => '<button type="button" class="btn outline" data-popup="'+action+'">'+label+'</button>'
  sheet('Opening advertisement','<div class="stack" id="popupEditor"><strong>'+status+'</strong>'+
    '<img class="popupPreview" alt="Advertisement preview" hidden>'+
    '<label class="fileField">Advertisement image<input type="file" accept="image/jpeg,image/png,image/webp"></label>'+
    '<small>JPEG, PNG or WebP up to 5 MB. Saving a replacement takes the old image offline until you publish.</small>'+
    '<p role="alert"></p>'+control('upload',popup?'Replace with draft':'Save draft')+
    (popup ? control('publish',popup.publication?'Republish':'Publish')+
      (popup.publication ? popup.active ? control('deactivate','Deactivate') : control('activate','Activate') : '')+
      control('delete','Delete advertisement') : '')+'</div>')
  const editor = $('#popupEditor'), input = editor.querySelector('input'), preview = editor.querySelector('img')
  const message = editor.querySelector('[role=alert]'), saveButton = editor.querySelector('[data-popup=upload]')
  saveButton.disabled = true
  let uploadFile
  preview.onerror = () => { preview.hidden=true; message.textContent='Cannot preview this image.' }
  if(popup) {
    preview.src='/api/popup?preview=1&image='+encodeURIComponent(popup.publication || id)
    preview.hidden=false
  }
  input.onchange = async () => {
    const file = input.files[0]
    saveButton.disabled=true
    message.textContent=''
    if(!file)return
    for(const button of editor.querySelectorAll('[data-popup]'))button.disabled=true
    if(file.size>5242880){message.textContent='Image exceeds 5 MB.';return}
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)){message.textContent='Choose JPEG, PNG or WebP.';return}
    const sample = new Uint8Array(await file.slice(0,12).arrayBuffer())
    const signature = String.fromCharCode(...sample)
    if(!signature.startsWith('\xff\xd8\xff') && !signature.startsWith('\x89PNG\r\n\x1a\n') &&
       !(signature.startsWith('RIFF') && signature.slice(8)==='WEBP')){
      message.textContent='Cannot preview this image.'
      return
    }
    const url=URL.createObjectURL(file)
    try {
      const candidate=new Image()
      candidate.src=url
      await candidate.decode()
      const w=candidate.naturalWidth,h=candidate.naturalHeight
      if(Math.min(w,h)<32 || Math.max(w,h)>8192 || w*h>24000000){
        message.textContent='Use 32–8192 pixels per side and at most 24 megapixels.'
        return
      }
      let body=file
      // Keep large photos within serverless request limits.
      if(file.size>4000000){
        const canvas=document.createElement('canvas'), scale=Math.min(1,1920/Math.max(w,h))
        canvas.width=Math.round(w*scale)
        canvas.height=Math.round(h*scale)
        canvas.getContext('2d').drawImage(candidate,0,0,canvas.width,canvas.height)
        body=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.9))
        if(!body || body.size>4000000)throw Error()
      }
      if(input.files[0]!==file)return
      uploadFile=body
      preview.src=url
      preview.hidden=false
      await preview.decode()
      saveButton.disabled=false
    } catch { message.textContent='Cannot preview this image.' }
    finally { URL.revokeObjectURL(url) }
  }
  editor.onclick = async event => {
    const action=event.target.dataset.popup
    if(!action || (action==='delete' && !confirm('Delete the opening advertisement?')))return
    for(const control of editor.querySelectorAll('button,input'))control.disabled=true
    message.textContent='Saving…'
    try {
      if(action==='upload') {
        const response=await fetch('/api/popup-upload',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Popup-Id':id},body:uploadFile,signal:AbortSignal.timeout(30000)})
        if(!response.ok)throw Error((await response.json().catch(()=>({}))).error || 'Upload failed. Try a smaller image.')
      } else await request('popup',{id,action})
      if(editor.isConnected)await popupManager()
    } catch(error) {
      message.textContent=error.message || 'Save failed. Please retry.'
      input.disabled=false
      event.target.disabled=false
    }
  }
}
async function boot() {
  window.__gymStartup?.stage(2)
  const hash=location.hash.match(/^#(activation|reset)=(.+)$/)
  if(hash){setupToken=decodeURIComponent(hash[2]);activation=hash[1]==='activation';history.replaceState({},'', '/login')}
  try { await refresh();window.__gymStartup?.identity(live.gym.name);window.__gymStartup?.stage(3);const slug=location.pathname.split('/')[2];page=slug&&[...navList(),'profile','more'].includes(slug)?slug:'home';go(page) }
  catch(error){db.role='guest';page='login';render();if(!/Sign in again/.test(error.message))notify(error.message)}
  if(hash)setupForm()
  window.__gymStartup?.stage(4)
}
boot()
