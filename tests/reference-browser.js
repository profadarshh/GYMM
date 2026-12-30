async page => {
  const errors=[], requests=[], results=[]
  page.on('pageerror',e=>errors.push(e.message))
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})
  let role='admin', signedIn=false
  const fixture=()=>({a:{id:role==='admin'?'owner-id':'member-id',name:role==='admin'?'Gym Owner':'Isha Sharma',email:'test@example.test',role,status:'active',phone:'9000000000'},gym:{name:'Algions Gym',today,radius_m:120,accuracy:100,reminders:'7,1,0',latitude:22,longitude:78},members:[{id:'member-id',name:'Isha Sharma',email:'isha@example.test',code:'MF-TEST',phone:'9000000000',role:'member',status:'active',plan:'Monthly',plan_id:'plan-id',starts_on:today,expires_on:'2027-12-31',created_at:today}],plans:role==='admin'?[{id:'plan-id',name:'Monthly',months:1,duration_days:30,price_paise:100000}]:undefined,history:[{plan_id:'plan-id',price_paise:100000}],visits:[{id:'visit-id',member_id:'member-id',gym_date:today,checked_in_at:new Date().toISOString(),method:'qr'}],notes:[{id:'note-id',title:'Gym update',body:'A message from the gym',created_at:new Date().toISOString(),read_at:null}],ads:[],logs:[],jobs:[],qr:{payload:'valid-test-qr-value-0123456789',created_at:new Date().toISOString()},svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100"/></svg>'})
  await page.context().addInitScript(()=>localStorage.setItem('algions-preferences',JSON.stringify({still:true})))
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname.slice(5)
    if(req.method()==='POST')requests.push({path,body:req.postDataJSON()})
    if(path==='auth/login'){role=req.postDataJSON().role;signedIn=true}
    if(path==='logout')signedIn=false
    if(path==='state'&&!signedIn)return route.fulfill({status:401,json:{error:'Sign in again'}})
    return route.fulfill({json:path==='state'?fixture():{ok:true}})
  })
  await page.goto('http://127.0.0.1:4196/login')
  await page.locator('[data-f="login"]').waitFor()
  await page.screenshot({path:'C:/GYM/.playwright-cli/new-login-desktop.png'})
  await page.locator('[name=email]').fill('test@example.test')
  await page.locator('[name=password]').fill('Browser-fixture-only!')
  await page.getByRole('button',{name:'Sign in as owner'}).click()
  await page.locator('#main h1').waitFor()
  for(const account of ['admin','member']) {
    role=account
    for(const width of [320,390,768,1024,1440,1920]) {
      await page.setViewportSize({width,height:900})
      const prefix=account==='admin'?'owner':'member'
      const routes=account==='admin'?['home','members','attendance','plans','qr','reports','notifications','activity','settings','profile','more']:['home','membership','scan','attendance','notifications','settings','profile','more']
      for(const route of routes){
        await page.goto(`http://127.0.0.1:4196/${prefix}/${route==='home'?'':route}`)
        await page.locator('#main h1').waitFor()
        const info=await page.evaluate(()=>({heading:document.querySelector('h1')?.textContent,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,mainWidth:document.querySelector('#main')?.getBoundingClientRect().width}))
        results.push({role:account,route,...info})
        if(info.scrollWidth>width+1)errors.push(`Overflow ${account}/${route} at ${width}: ${info.scrollWidth}`)
        if(route==='home'&&[390,1440].includes(width))await page.screenshot({path:`C:/GYM/.playwright-cli/new-${prefix}-${width}.png`})
      }
    }
  }
  return {errors,requests,checked:results.length,results}
}
