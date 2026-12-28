import {createElement,House,Users,CalendarCheck,CreditCard,QrCode,ChartColumn,Bell,History,Settings,User,LogOut,Moon,Menu,ScanLine} from 'lucide'
const $=s=>document.querySelector(s),root=$('#app'),dlg=$('dialog'),params=new URLSearchParams(location.search),role=params.get('portal')==='admin'?'admin':'member'
let D,G,A,M,admin,page='Home',range='',timer,stream,report,reg
const esc=(v='')=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=v=>v?new Date(v).toLocaleDateString('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',year:'numeric'}):'—',time=v=>new Date(v).toLocaleTimeString('en-US',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'}),stamp=v=>date(v)+' · '+time(v),shift=(d,n)=>new Date(Date.parse(d)+86400000*n).toISOString().slice(0,10)
const icon=i=>createElement(i).outerHTML,btn=(t,k,id='',c='')=>'<button type="button" class="'+c+'" aria-label="'+esc(({theme:'Toggle theme',menu:'Open menu',show:'Toggle password visibility'})[k]||(id==='Notifications'?'Notifications':''))+'" data-k="'+k+'" data-id="'+esc(id)+'">'+t+'</button>',primary=(t,k,id)=>btn(t,k,id,'primary')
function field(n,t,v='',type='text',optional=false){return '<label>'+t+(optional?' (optional)':'')+'<span><input name="'+n+'" type="'+type+'" '+(type==='password'?'autocomplete="'+(['temp','current'].includes(n)||t==='Password'?'current-password':'new-password')+'"':type==='number'?'step="any"':'')+' value="'+esc(v)+'" '+(optional?'':'required')+'>'+(type==='password'?btn('Show','show'):'')+'</span></label>'}
const select=(n,t,list,val)=>'<label>'+t+'<select name="'+n+'">'+list.map(x=>{let [id,label]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(id)+'" '+(id===val?'selected':'')+'>'+esc(label)+'</option>'}).join('')+'</select></label>'
const form=(op,fields,title='Save',id='')=>'<form data-op="'+op+'" data-id="'+id+'">'+fields+'<small role="alert"></small><button class="primary">'+title+'</button></form>'
const panel=(title,html)=>'<section><h2>'+title+'</h2>'+html+'</section>',line=(x,y)=>'<div class="line"><div>'+x+'</div><div>'+y+'</div></div>',badge=t=>'<em class="'+(['Active','active'].includes(t)?'good':'')+'">'+esc(t===t.toLowerCase()?'Account · '+t:'Plan · '+t)+'</em>',empty='<p>No records yet.</p>'
const person=id=>D.members.find(m=>m.id===id)||{},brand=()=>'<strong>'+icon(ScanLine)+esc(G.name)+'</strong>'
function toast(t){const el=$('output');(dlg.open?dlg:document.body).append(el);el.textContent=t;clearTimeout(timer);timer=setTimeout(()=>el.textContent='',5000)}
function modal(t,h){document.body.append($('output'));dlg.innerHTML=line('<h2>'+esc(t)+'</h2>',btn('Close','close'))+h;dlg.showModal()}
function stop(){stream?.getTracks().forEach(t=>t.stop());stream=null}
dlg.onclose=()=>{stop();document.body.append($('output'))};window.addEventListener('pagehide',stop)
document.onvisibilitychange=()=>{if(document.hidden&&stream){stop();dlg.close()}}
async function api(path,b){
 const r=await fetch('/api/'+path,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{})
 const data=await r.json().catch(()=>({}))
 if(r.status===401&&(path.startsWith('state')||path==='notifications')&&A){dlg.close();A=D=M=null;page='Home';login()}
 if(!r.ok)throw Error(data.error||'Request failed. Try again later.')
 return data
}
const pw=(n,t)=>field(n,t,'','password'),newPw=()=>pw('password','New password · 10+ characters')+pw('confirmation','Confirm new password')
function login(){
 const activation=location.hash.startsWith('#activation='),setup=activation||location.hash.startsWith('#reset=')
 root.innerHTML='<main class="signin">'+panel(brand(),setup?'<h1>Set your password</h1>'+form('auth/setup',(activation?pw('temp','Temporary password'):'')+newPw(),'Update password'):'<h1>'+(role==='admin'?'Owner':'Member')+' sign in</h1>'+form('auth/login',field('email','Email address','','email')+pw('password','Password')+'<label class="check"><input type="checkbox" name="remember">Remember me</label>','Sign in')+line(btn('Forgot password?','forgot'),'<a href="/?portal='+(role==='admin'?'member">Member':'admin">Owner')+' sign in</a>'))+'</main>'
}
const routes={Home:House,Members:Users,Attendance:CalendarCheck,Plans:CreditCard,'QR code':QrCode,Reports:ChartColumn,Notifications:Bell,Activity:History,Settings,Profile:User,Membership:CreditCard,Scan:ScanLine}
let unreadOnly=false,checking=false
function bell(){
 const count=D.notes.filter(n=>!n.read_at).length
 return icon(Bell)+(count?'<span class="count">'+count+'</span>':'')
}
function pushPanel(){
 const supported='Notification'in window&&'serviceWorker'in navigator&&'PushManager'in window
 const status=!D.firebase?'Off for this gym':!supported?'Unavailable in this browser':Notification.permission==='denied'?'Blocked in browser settings':D.deviceEnabled?'On for this session':'Off on this device'
 return '<div class="push-info">'+line('<b>Push notifications</b><p>'+status+' · In-app updates stay on</p>',D.firebase&&supported?btn(D.deviceEnabled?'Turn off':'Enable push','push'):'')+'</div>'
}
function inboxView(){
 const unread=D.notes.filter(n=>!n.read_at),list=unreadOnly?unread:D.notes
 const filters=btn('All','filterNotes','all',unreadOnly?'':'selected')+btn('Unread ('+unread.length+')','filterNotes','unread',unreadOnly?'selected':'')
 return '<div class="actions">'+filters+(unread.length?btn('Mark all read','read'):'')+'</div>'+
 (list.map(n=>'<div class="notice '+(n.read_at?'':'fresh')+'"><div><b>'+esc(n.title)+'</b><p>'+esc(n.body)+'</p><small>'+stamp(n.created_at)+(n.read_at?'':' · Unread')+'</small></div>'+(n.read_at?'':btn('Mark read','read',n.id))+'</div>').join('')||'<p>'+(unreadOnly?'You’re all caught up.':'Your updates will appear here.')+'</p>')
}
function preview(){
 const n=D.notes.find(n=>!n.read_at)
 return n?'<section class="latest">'+line('<div class="caption">Latest unread</div><b>'+esc(n.title)+'</b><p>'+esc(n.body)+'</p>',btn('View inbox','nav','Notifications'))+'</section>':''
}
function updateInbox(){
 const trigger=$('header [data-id=Notifications]')
 if(!trigger)return
 trigger.innerHTML=bell()
 trigger.setAttribute('aria-label','Notifications, '+D.notes.filter(n=>!n.read_at).length+' unread')
 if($('#inbox'))$('#inbox').innerHTML=inboxView()
 if($('#latest'))$('#latest').innerHTML=preview()
}
async function refreshInbox(){
 if(checking||document.hidden||!A||!$('header'))return
 checking=true
 const state=D
 try{
 const result=await api('notifications')
 if(D!==state)return
 if(result.account!==A.id)return location.reload()
 if(JSON.stringify(D.notes)===JSON.stringify(result.notes))return
 const fresh=result.notes.some(n=>!n.read_at&&!D.notes.some(old=>old.id===n.id))
 D.notes=result.notes;updateInbox()
 if(fresh&&!dlg.open&&page!=='Notifications')toast('New notification · Open the bell to read')
 }catch{ /* Retry on the next refresh. */ }finally{checking=false}
}
setInterval(refreshInbox,20000)
document.addEventListener('visibilitychange',refreshInbox)
async function load(){
 D=await api('state'+range);G=D.gym;A=D.a;admin=A.role==='admin';M=D.members[0];document.title=G.name;if(role!==A.role){location.replace('/?portal='+A.role+(params.has('inbox')?'&inbox=1':''));return}
 if(params.has('inbox')){page='Notifications';params.delete('inbox');history.replaceState(null,'','/?portal='+role)}
 const nav=admin?Object.keys(routes).slice(0,10):['Home','Attendance','Scan','Membership','Profile']
 root.innerHTML='<div class="'+(admin?'owner':'member')+'"><nav>'+brand()+nav.map(n=>btn(icon(routes[n])+n,'nav',n)).join('')+'</nav><main><header>'+(admin?btn(icon(Menu),'menu') :brand())+'<div>'+btn(icon(Moon),'theme')+btn(bell(),'nav','Notifications')+btn(esc(A.name),'nav','Profile')+'</div></header><article></article></main></div>'
 render()
}
const visits=rows=>rows.map(v=>line(admin?esc(person(v.member_id).name):date(v.gym_date),stamp(v.checked_in_at)+' · '+v.method+(admin?btn('Correct','correct',v.id):''))).join('')||empty
function render(){
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('selected',b.dataset.id===page))
 const t=G.today,V=D.visits,R=D.members
 let h='<h1>'+page+'</h1>'
 if(page==='Home'){
 const today=V.filter(v=>v.gym_date===t),soon=R.filter(m=>m.validity==='Expiring soon').sort((a,b)=>a.expires_on.localeCompare(b.expires_on))
 h='<p>'+(admin?'':'Welcome back · ')+date(t)+'</p><h1>'+esc(A.name)+'</h1>'
 if(admin)h+='<div class="actions">'+primary('Add member','create')+btn('Mark attendance','manual')+btn('Renew membership','nav','Members')+btn('View QR','nav','QR code')+'</div><div class="stats">'+[['Total members',R.length],['Current memberships',R.filter(m=>['Active','Expiring soon'].includes(m.validity)).length],['Check-ins today',today.length],['Expiring in 30 days',soon.length]].map(([k,v])=>panel(k,'<b>'+v+'</b>')).join('')+'</div><div class="grid">'+panel('Upcoming renewals',soon.slice(0,6).map(m=>line(btn(esc(m.name),'detail',m.id),date(m.expires_on))).join('')||empty)+panel('Memberships',line('Expired',R.filter(m=>m.validity==='Expired').length)+line('New this month',R.filter(m=>date(m.created_at).slice(3)===date(t).slice(3)).length)+D.plans.map(p=>line(esc(p.name),R.filter(m=>m.plan_id===p.id).length)).join(''))+'</div>'
 else h+=panel(today.length?'Checked in · '+time(today[0].checked_in_at):eligible()?'Ready to train?':'Membership '+M.validity.toLowerCase(),today.length?'':eligible()?primary(icon(ScanLine)+' Scan to Check In','scan'):'Check your membership dates or contact reception.')+card()+panel('Visits this month',V.filter(v=>v.gym_date.startsWith(t.slice(0,7))).length)
 h+='<div id="latest" aria-live="polite">'+preview()+'</div>'
 h+=panel('Recent attendance',visits(V.slice(0,6)))
 }
 if(page==='Members')h+='<div class="actions"><input aria-label="Search members" type="search" id="member-search" placeholder="Name, phone, email or ID">'+select('filter','Filter',['All','active','pending','suspended','deactivated','archived','Active','Upcoming','Expired','Expiring soon'])+select('sort','Sort',['Newest','Name','Expiry'])+btn('Clear','clear')+primary('Add member','create')+'</div><section id="rows"></section>'
 if(page==='Membership')h+=card()+D.history.map(m=>line(esc(m.plan_name),date(m.starts_on)+' – '+date(m.expires_on))).join('')
 if(page==='Plans')h+=primary('New plan','plan')+D.plans.map(p=>panel(esc(p.name),line((p.months?p.months+' months':p.duration_days+' days')+' · ₹'+p.price_paise/100,btn(p.archived?'Review & enable':'Edit','plan',p.id)))).join('')
 if(page==='Profile')h+=panel(esc(A.name),line(esc(A.email),admin?'Gym Owner':esc(M.code))+esc(A.phone||'')+'<p>'+esc(G.contact)+'</p>'+btn('Change password','password')+btn('Theme','theme')+btn(icon(LogOut)+' Log out','logout'))+pushPanel()+btn(icon(Bell)+' Notifications','nav','Notifications')
 if(page==='Notifications'){
 h+=(admin?primary('New announcement','announce'):'')+pushPanel()+'<section id="inbox" aria-live="polite">'+inboxView()+'</section>'
 if(admin)h+=panel('Announcements',D.campaigns.map(c=>line(esc(c.title),c.sent?'Published':stamp(c.due))).join('')||empty)+panel('Delivery history',D.jobs.map(j=>line(esc(j.title)+' · '+j.channel+'<p>'+esc(person(j.target).email||A.email)+'</p>',esc(j.status)+(j.status==='Failed'?btn('Retry','retry',j.id):''))).join('')||empty)
 }
 if(page==='Activity')h+=D.logs.map(l=>line(esc(l.actor)+' · '+esc(l.operation)+' '+esc(person(l.target_id).code||'')+' '+esc(l.reason),stamp(l.created_at))).join('')
 if(page==='Settings')h+=panel(G.lanFallback?'Wi-Fi test mode · GPS skipped on the local HTTPS portal':G.latitude==null?'Location not configured':'Location configured',form('settings',field('name','Gym name',G.name)+field('contact','Contact email',G.contact,'email',true)+field('address','Address',G.address,'text',true)+field('lat','Latitude',G.latitude,'number',true)+field('lon','Longitude',G.longitude,'number',true)+btn('Use current location','locate')+btn('Test saved location','test')+field('radius','Radius (m)',G.radius_m,'number')+field('accuracy','Maximum uncertainty (m)',G.accuracy,'number')+field('reminders','Reminder days before expiry',G.reminders)))
 if(page==='QR code')h+=panel(G.lanFallback?'Wi-Fi test mode · GPS skipped on the local HTTPS portal':G.latitude==null?'Location required':G.radius_m+' m radius',D.qr?'<div class="poster">'+brand()+'<h2>Scan to check in</h2>'+D.svg+'Open the app · Tap Scan · Scan this code</div>'+line('Active since '+date(D.qr.created_at),['png','svg','pdf'].map(f=>'<a href="/api/qr/'+f+'">'+(f==='pdf'?'PDF poster':f.toUpperCase())+'</a>').join(' '))+btn('Print','print')+btn('Replace','replace')+btn('Revoke','revoke'):primary('Generate QR','generate'))
 if(['Attendance','Reports'].includes(page))h+=field('month','Month',range.slice(6,13)||t.slice(0,7),'month')+(admin?btn('Manual check-in','manual'):'')+(page==='Reports'?reportUI():calendar())
 $('article').innerHTML=h;updateInbox()
 if(page==='Members')rows()
 if(page==='Reports')makeReport()
}
function card(){return '<section class="card">'+brand()+'<h2>'+esc(M.name)+' · '+esc(M.code)+'</h2>'+line(esc(M.plan),M.validity)+line(date(M.starts_on)+' – '+date(M.expires_on),Math.max(0,(Date.parse(M.expires_on)-Date.parse(G.today))/86400000)+' days left')+(G.contact?'<a href="mailto:'+esc(G.contact)+'">Contact gym to renew</a>':'Contact reception to renew')+'</section>'}
let debounce,offset=0
function rows(){
 const input=$('#member-search');if(!input)return
 const term=input.value.trim().toLowerCase(),filter=$('[name=filter]').value,sort=$('[name=sort]').value
 const list=D.members.filter(m=>(filter==='All'||[m.status,m.validity].includes(filter))&&([m.name,m.phone,m.email,m.code].join(' ').toLowerCase().includes(term)||(/^[+ 0-9()-]+$/.test(term)&&(m.phone||'').replace(/\D/g,'').includes(term.replace(/\D/g,'')))))
 if(sort!=='Newest')list.sort((a,b)=>String(a[sort==='Name'?'name':'expires_on']).localeCompare(b[sort==='Name'?'name':'expires_on']))
 $('#rows').innerHTML=line(list.length+' of '+D.members.length+' members',btn('Refresh','refresh'))+(list.slice(offset,offset+25).map(m=>line(btn(esc(m.name),'detail',m.id)+'<p>'+esc(m.code)+' · '+esc(m.email)+'</p>',esc(m.plan)+' · '+date(m.expires_on)+'<br>'+badge(m.status)+badge(m.validity))).join('')||'<p>No matching members</p>')+(offset?btn('Previous','prev'):'')+(offset+25<list.length?btn('Next','next'):'')
}
function calendar(){
 const month=range.slice(6,13)||G.today.slice(0,7),start=month+'-01',vs=D.visits.filter(v=>v.gym_date.startsWith(month))
 return panel(vs.length+' visits · '+vs.filter(v=>v.gym_date>=shift(G.today,-6)).length+' in the last week','<div class="calendar">Sun Mon Tue Wed Thu Fri Sat'.replace(/Sun Mon Tue Wed Thu Fri Sat/,'SMTWTFS'.split('').map(d=>'<span>'+d+'</span>').join(''))+'<span></span>'.repeat(new Date(start).getUTCDay())+Array.from({length:31},(_,i)=>shift(start,i)).filter(d=>d.startsWith(month)).map(d=>'<span class="'+(vs.some(v=>v.gym_date===d)?'selected':'')+'">'+Number(d.slice(-2))+'</span>').join('')+'</div>')+visits(vs)
}
const options=()=>[['','All members'],...D.members.map(m=>[m.id,m.name+' · '+m.code])]
function reportUI(){return form('range',field('from','From',range.slice(6,16)||G.today.slice(0,7)+'-01','date')+field('to','To',range.split('to=')[1]||G.today,'date'),'Apply period')+select('report','Report',['Attendance','Manual','Corrections','Renewals','Current','Expired','Expiring soon'])+select('target','Member',options())+['CSV','XLSX','PDF'].map(f=>btn(f,'download',f)).join('')+'<section id="results"></section>'}
function makeReport(){
 const type=$('[name=report]').value,id=$('[name=target]').value,from=range.slice(6,16)||G.today.slice(0,7)+'-01',to=range.split('to=')[1]||G.today
 const match=i=>!id||id===i,within=d=>d>=from&&d<=to,local=d=>new Date(d).toLocaleDateString('sv-SE',{timeZone:'Asia/Kolkata'})
 let data=D.visits.filter(v=>match(v.member_id)&&within(v.gym_date)&&(type!=='Manual'||v.method==='manual')).map(v=>[v.member_id,stamp(v.checked_in_at),v.method])
 if(type==='Corrections')data=D.logs.filter(l=>l.operation==='correct'&&match(l.after_data.member_id)&&within(local(l.created_at))).map(l=>[l.after_data.member_id,stamp(l.created_at),l.reason])
 if(type==='Renewals')data=D.history.filter(m=>['renew','extend'].includes(m.action)&&match(m.member_id)&&within(local(m.created_at))).map(m=>[m.member_id,date(m.created_at),m.plan_name])
 if(['Current','Expired','Expiring soon'].includes(type))data=D.members.filter(m=>match(m.id)&&(type==='Current'?m.starts_on<=to&&m.expires_on>=to:type==='Expired'?m.expires_on<to:m.expires_on>=to&&m.expires_on<=shift(to,30))).map(m=>[m.id,date(m.expires_on),m.plan])
 report=[[G.name,type,date(from)+' – '+date(to),stamp(new Date())+' IST'],['ID','Member','When / expiry','Details'],...data.map(([i,d,v])=>[person(i).code,person(i).name,d,v]),['Total',data.length]]
 $('#results').innerHTML=report.map(r=>line(esc(r.slice(0,2).join(' · ')),esc(r.slice(2).join(' · ')))).join('')
}
async function download(f){
 await api('export',{format:f,type:$('[name=report]').value})
 if(f==='PDF')return window.print()
 const file=G.name+'-'+report[0][1]
 if(f==='XLSX'){
 const {default:write}=await import('write-excel-file/browser')
 return write(report.map((r,i)=>r.map(value=>({value,fontWeight:i<2?'bold':'normal'}))),{columns:[20,35,35,50].map(width=>({width}))}).toFile(file+'.xlsx')
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+report.map(r=>r.map(v=>'"'+String(v).replace(/^([\s=+@\-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}));a.download=file+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
document.oninput=e=>{
 if(e.target.id==='member-search'){offset=0;clearTimeout(debounce);debounce=setTimeout(rows,150)}
 if(e.target.form){e.target.form.dataset.dirty='1';e.target.form.querySelector('small').textContent=''} 
}
document.onchange=async e=>{
 const n=e.target.name
 if(['filter','sort'].includes(n)){offset=0;rows()}
 if(['target','report'].includes(n)&&$('#results'))makeReport()
 if(n==='month'&&e.target.value){
 const from=e.target.value+'-01',to=shift(new Date(Date.parse(from)+32*86400000).toISOString().slice(0,7)+'-01',-1)
 range='?from='+from+'&to='+to;await load()
 }
}
function locationFix(){return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(({coords,timestamp})=>resolve({lat:coords.latitude,lon:coords.longitude,accuracy:coords.accuracy,time:timestamp}),()=>reject(Error('Location unavailable. Enable precise location and retry.')),{enableHighAccuracy:true,timeout:15000,maximumAge:0}))}
const eligible=()=>M.status==='active'&&M.starts_on<=G.today&&M.expires_on>=G.today
async function scan(){
 if(!eligible())return toast('A current membership is required to check in.')
 modal('Scan to check in','<video muted playsinline></video><p>'+(D.localScan?'Local network · GPS not required. ':'')+'Centre the reception QR in the frame.</p>')
 try{
 const video=$('video'),{default:decode}=await import('jsqr')
 const feed=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}})
 if(!video.isConnected||!dlg.open){feed.getTracks().forEach(t=>t.stop());return}
 video.srcObject=stream=feed;await video.play()
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
 c.width=600;c.height=600*video.videoHeight/video.videoWidth
 while(stream===feed){
 ctx.drawImage(video,0,0,c.width,c.height)
 const code=decode(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height)
 if(code){stop();video.hidden=true;$('dialog p').textContent=D.localScan?'Checking QR…':'Checking location…'
 const pos=D.localScan?{}:await locationFix();if(!dlg.open||!video.isConnected)return
 await api('scan',{...pos,payload:code.data});dlg.close();toast(G.name+' · Checked in');await load();return}
 await new Promise(r=>setTimeout(r,160))
 }
 }catch(e){stop();if(dlg.open)modal('Check-in unavailable','<p>'+esc(e.name==='Error'?e.message:'Allow camera access in a supported browser.')+'</p>'+btn('Retry','scan'))}
}

const historyFor=id=>D.history.filter(h=>h.member_id===id).map(h=>line(esc(h.plan_name)+' · '+esc(h.action),date(h.starts_on)+' – '+date(h.expires_on))).join('')
window.addEventListener('focus',async()=>{if(page==='Members'&&!dlg.open&&$('#member-search')){try{D=await api('state');rows()}catch(e){toast(e.message)}}})
document.onclick=async e=>{
 const el=e.target.closest('[data-k]');if(!el)return
 const {k,id}=el.dataset,m=D?.members.find(x=>x.id===id)||{}
 const reason=field('reason','Reason')
 try{
 if(k==='show'){const i=el.previousElementSibling;i.type=i.type==='password'?'text':'password';el.textContent=i.type==='password'?'Show':'Hide';return}
 if(k==='close'){if(!$('dialog form[data-dirty]')||confirm('Discard changes?'))dlg.close();return}
 if(k==='menu')return $('nav').classList.toggle('open')
 if(k==='theme'){localStorage.theme=document.documentElement.classList.toggle('dark')?'dark':'light';return}
 if(k==='forgot')return modal('Recover account',form('auth/forgot',field('email','Registered email','','email'),'Send reset link'))
 if(k==='filterNotes'){unreadOnly=id==='unread';updateInbox();return}
 if(k==='read'){
 el.disabled=true
 const state=D,notes=D.notes
 await api('read',{id})
 if(state===D){for(const n of notes)if(!n.read_at&&(!id||n.id===id))n.read_at=new Date().toISOString();updateInbox();await refreshInbox()}
 return}
 if(k==='nav'&&id!=='Scan'){
 if($('article form[data-dirty]')&&!confirm('Discard unsaved changes?'))return
 unreadOnly=false;page=id;range='';offset=0;await load();window.scrollTo(0,0);return}
 if(k==='scan'||id==='Scan')return scan()
 if(k==='password')return modal('Change password',form(k,pw('current','Current password')+newPw()))
 if(k==='detail')return modal(m.name,'<p>'+esc(m.code)+' · '+esc(m.email)+' · '+esc(m.phone)+'</p>'+badge(m.status)+badge(m.validity)+'<p>'+esc(m.notes)+'</p><div class="actions">'+[['Edit','edit'],['Renew','renew'],['Extend','extend'],['Change plan','assign'],['Check in','manual'],['Account status','status'],['Message','announce'],[m.status==='pending'?'Resend invitation':'Send password reset','invite']].map(([t,a])=>btn(t,a,id)).join('')+'</div><h2>Membership history</h2>'+historyFor(id)+'<h2>Recent visits</h2>'+visits(D.visits.filter(v=>v.member_id===id)))
 if(['edit','create','renew','extend','assign'].includes(k)){
 let f=''
 if(['edit','create'].includes(k))f=field('name','Full name',m.name)+field('email','Email',m.email,'email')+field('phone','Phone',m.phone,'tel')+field('notes','Private notes',m.notes,'text',true)
 if(k!=='edit'){
 const plans=D.plans.filter(p=>!p.archived).map(p=>[p.id,p.name+' · ₹'+p.price_paise/100])
 if(!plans.length)return modal('Set up a plan first',btn('Create plan','plan'))
 f+=select('plan','Membership plan',plans,m.plan_id)+(['renew','extend'].includes(k)&&m.expires_on>=G.today?'<p>Added to current expiry · '+date(m.expires_on)+'</p>':field('start','Start date',G.today,'date'))+field('expiry','Override expiry','','date',true)}
 if(k==='create')f+='<p>'+(D.mail.transport==='brevo'?'Brevo will email the temporary password and setup link to this address.'+(D.mail.lan?' <b>Requires gym Wi-Fi and a trusted test device.</b>':D.mail.origin.startsWith('http://127.')||D.mail.origin.startsWith('http://localhost')?' <b>The setup link works only on the host computer.</b>':''):'Test email goes to Mailpit.')+'</p>'
 modal(el.textContent,form(k,f,k==='create'?'Create and send invitation':'Save',id))
 if(k==='edit')$('dialog [name=email]').readOnly=true
 return}
 if(k==='status')return modal(m.name,form(k,select('status','Change status to',['active','suspended','deactivated','archived'],m.status)+reason,'Update status',id))
 if(k==='plan'){const p=D.plans.find(x=>x.id===id)||{}
 return modal('Membership plan',form(k,field('name','Name',p.name)+field('price','Price (₹)',p.price_paise/100||0,'number')+field('duration','Duration',p.months||p.duration_days||1,'number')+select('unit','Unit',['Months','Days'],p.duration_days&&!p.months?'Days':'Months'),'Save and enable',id))}
 if(k==='manual'||k==='correct')return modal(el.textContent,form(k,(k==='correct'?field('time','Time (IST)','','time'):id?esc(m.name):select('id','Member',options().slice(1)))+reason,'Confirm',id))
 if(k==='announce'&&id&&m.status!=='active')throw Error('Activate this account before messaging.')
 if(k==='announce')return modal('Announcement',form(k,select('id','Audience',[['','All active members'],...D.members.filter(a=>a.status==='active').map(a=>[a.id,a.name+' · '+a.code])],id)+field('title','Subject')+field('body','Message')+field('due','Schedule (IST)','','datetime-local',true),'Preview'))
 if(k==='clear'){offset=0;render();return $('#member-search').focus()}
 if(k==='refresh'){D=await api('state');offset=0;return rows()}
 if(k==='next'||k==='prev'){offset+=k==='next'?25:-25;return rows()}
 if(k==='locate'){const p=await locationFix();$('[name=lat]').value=p.lat;$('[name=lon]').value=p.lon;return toast('Accuracy ±'+Math.round(p.accuracy)+' m · Save to confirm')}
 if(k==='test')return toast((await api(k,await locationFix())).message)
 if(k==='print')return window.print()
 if(k==='download'){if($('form[data-op=range][data-dirty]'))throw Error('Apply the dates before exporting.');return await download(id)}
 if(['invite','replace','revoke'].includes(k)&&!confirm(el.textContent+'? Existing links or codes will stop working.'))return
 const b={id}
 if(k==='push'&&!D.deviceEnabled){
 if(await Notification.requestPermission()!=='granted')throw Error('Allow notifications in browser settings.')
 const {initializeApp}=await import('firebase/app'),{getMessaging,getToken}=await import('firebase/messaging')
 b.token=await getToken(getMessaging(initializeApp(D.firebase)),{vapidKey:D.vapid,serviceWorkerRegistration:await reg})}
 el.disabled=true;await api(k,b);dlg.close()
 if(k==='logout')return location.replace('/?portal='+A.role)
 await load();toast(k==='invite'?'Email queued':'Saved')
 }catch(err){toast(err.message)}finally{el.disabled=false}
}
document.onsubmit=async e=>{
 e.preventDefault()
 const f=e.target,{op,id}=f.dataset,b=Object.fromEntries(new FormData(f)),submit=f.querySelector('.primary'),error=f.querySelector('small')
 if(submit.disabled)return
 error.textContent='';submit.disabled=true
 try{
 if(id)b.id=id
 if('confirmation'in b&&b.confirmation!==b.password)throw Error('New passwords do not match.')
 if(op==='auth/login'){b.role=role;toast('')}
 if(op==='auth/setup')b.token=location.hash.split('=')[1]
 if(op==='range'){if(b.from>b.to)throw Error('Check dates')
 const type=$('[name=report]').value,target=$('[name=target]').value
 range='?'+new URLSearchParams(b);await load();$('[name=report]').value=type;$('[name=target]').value=target;makeReport();return}
 if(op==='announce'&&!confirm((person(b.id).name||'All members')+' · '+(b.due||'Now')+'\n'+b.title+'\n'+b.body))return
 const result=await api(op,b)
 dlg.close()
 if(result.activation){history.replaceState(null,'','#activation='+result.activation);return login()}
 if(op==='auth/setup'||op==='password'){const portal=result.role||A.role;history.replaceState(null,'','/?portal='+portal);A=M=D=null;page='Home';range='';login();return toast('Password updated. Please sign in.')}
 if(op==='auth/forgot')return toast('If the account is active, check your email.')
 if(op==='create'){page='Members';offset=0}
 await load()
 if(op!=='auth/login')toast(op==='create'?'Member created · Invitation queued':'Saved')
 }catch(err){error.textContent=err.message}finally{submit.disabled=false}
}
document.documentElement.classList.toggle('dark',localStorage.theme==='dark')
if('serviceWorker'in navigator)reg=navigator.serviceWorker.register('/sw.js',{type:'module'})
async function boot(){
 try{G=await api('health');document.title=G.name;if(location.hash||!G.signedIn)return login()
 try{await load()}catch(e){login();if(e.message!=='Sign in again')toast(e.message)}
 }catch{root.textContent='Service unavailable. Refresh to try again.'}
}
window.addEventListener('hashchange',()=>{if(location.hash)login();else boot()})
boot()
