async page=>{
 const url='http://127.0.0.1:4174/',inbox='http://127.0.0.1:8026/api/v1/',owner='shivam@example.com',name='Kavya Sharma',email='kavya.qa'+Date.now()+'@example.com',phone='9000001234'
 const l=s=>page.locator(s),click=s=>l(s).first().click({timeout:4000}),fill=(n,v)=>l('[name="'+n+'"]').fill(v,{timeout:4000}),wait=s=>l(s).first().waitFor({timeout:5000}),submit=()=>click('form .primary'),nav=n=>click('nav [data-id="'+n+'"]'),act=k=>click('[data-k="'+k+'"]')
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)}
 const login=async(email,password)=>{await fill('email',email);await fill('password',password);await submit()}
 const check=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+await l('h1').innerText())
 const mail=async()=>{
 for(let i=0;i<30;i++){
 const hit=(await (await fetch(inbox+'messages')).json()).messages.find(x=>x.To[0].Address===email&&x.Subject.includes('Activate'))
 if(hit)return (await(await fetch(inbox+'message/'+hit.ID)).json()).HTML
 await page.waitForTimeout(600)
 }throw Error('No invitation')}
 await page.setViewportSize({width:1366,height:820})
 await wait('.owner')
 await nav('Plans');await wait('article [data-k=plan]')
 if(!await l('article h2').filter({hasText:'QA Monthly'}).count()){
 await act('plan');await fill('name','QA Monthly');await fill('price','1000');await submit();await wait('article h2:text("QA Monthly")')}
 await nav('Members');await wait('#member-search');await act('create')
 await fill('name',name);await fill('email',email);await fill('phone',phone)
 const plan=await l('option').filter({hasText:'QA Monthly'}).first().getAttribute('value')
 await l('[name=plan]').selectOption(plan)
 await submit();await wait('#rows >> text='+email);await check()
 const search=l('#member-search')
 await search.click()
 for(const v of [name,'abcdefghijklmnopqrst',phone,email]){
 await search.press('Control+a')
 let n=0
 for(const c of v){
 await page.keyboard.type(c,{delay:v===name?170:2})
 assert(await search.evaluate((el,n)=>document.activeElement===el&&el.selectionStart===n&&el.value.length===n,++n),'focus or caret')
 }
 await page.waitForTimeout(220)
 assert((await l('#rows').innerText()).includes(email)===(v.length!==20),'results')
 }
 await search.press('Home');await search.press('ArrowRight');await search.press('Backspace');await page.keyboard.type(email[0])
 assert(await search.inputValue()===email,'edit')
 await page.context().grantPermissions(['clipboard-read','clipboard-write'])
 await page.evaluate(v=>navigator.clipboard.writeText(v),phone)
 await search.press('Control+a');await search.press('Control+v');await page.waitForTimeout(230)
 assert(await search.inputValue()===phone,'paste')
 await act('clear');await wait('#rows');assert(await search.inputValue()==='','clear')
 await page.screenshot({path:'.playwright-cli/admin.png'})
 const html=await mail(),temp=html.match(/Temporary password: ([a-f0-9]+)/)[1],link=html.match(/href="([^"]+)"/)[1]
 await nav('Profile');await act('logout');await wait('.signin')
 await page.setViewportSize({width:375,height:812});await page.goto(url);await login(email,temp);await wait('[name=temp]');await check()
 assert((await page.request.get(url+'api/state')).status()===401,'early access')
 await page.goto(link);await wait('[name=temp]')
 await fill('temp',temp);await fill('password','Test-Member!2026');await fill('confirmation','wrong')
 await submit();await wait('small:text("do not match")')
 await fill('confirmation','Test-Member!2026')
 for(const el of await l('[data-k=show]').all()){await el.click();await el.click()}
 await submit();await wait('[name=email]');await login(email,temp);await wait('small:text("Invalid")')
 await login(email,'Test-Member!2026');await wait('.member')
 await page.screenshot({path:'.playwright-cli/mobile.png'})
 for(const width of [320,375,430,768,1024,1440]){
 await page.setViewportSize({width,height:850})
 for(const n of ['Attendance','Membership','Profile','Home']){await nav(n);await wait('nav .selected[data-id="'+n+'"]');await check()}}
 return {email,name,passed:true}
}
