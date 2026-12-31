import {test,expect} from '@playwright/test'
import pg from 'pg'
import sharp from 'sharp'
import {readFile} from 'node:fs/promises'
import {secret,digest} from '../../backend/security.mjs'

test('personal QR records one verified visit with the stored portrait',async({browser,page,baseURL},info)=>{
  test.setTimeout(90000)
  expect(baseURL).toBe('http://127.0.0.1:3108')
  expect(process.env.DATABASE_URL).toBe('postgresql://popupqa@127.0.0.1:55473/qrtest')
  const db=new pg.Client({connectionString:process.env.DATABASE_URL})
  await db.connect()
  const ctx=await browser.newContext({baseURL,viewport:{width:390,height:844}})
  const sql=async(query,...args)=>(await db.query(query,args)).rows
  const login=async(context,id)=>{
    const key=secret()
    await sql("insert into sessions values($1,$2,now()+interval '10 minutes')",digest(key),id)
    await context.addCookies([{name:'gym',value:key,url:baseURL}])
  }
  const post=(context,path,data)=>context.request.post('/api/'+path,{headers:{origin:baseURL},data})
  try{
    const [admin]=await sql("select id from accounts where role='admin' limit 1")
    const code='Q'+secret().slice(0,6)
    const [member]=await sql("insert into accounts(id,email,name,role,status,code) values(gen_random_uuid(),$1,'Sam Riley','member','active',$2) returning id",code.toLowerCase()+'@example.test',code)
    await sql("insert into memberships(id,member_id,plan_name,price_paise,starts_on,expires_on) values(gen_random_uuid(),$1,'QA',0,current_date-2,current_date+10)",member.id)
    await login(ctx,member.id)
    await login(page.context(),admin.id)
    const css=await readFile('frontend/app/reference.css','utf8')
    const asset=css.match(/avatar\.real\{background-image:url\((\/v3\/[a-f0-9]+\.webp)/)[1]
    const sprite=await readFile('frontend/public'+asset)
    const portrait=await sharp(sprite).extract({left:0,top:0,width:418,height:418}).resize(192,192).webp().toBuffer()
    const profile=await post(ctx,'profile',{name:'Sam Riley',phone:'9000000000',avatar:'data:image/webp;base64,'+portrait.toString('base64')})
    expect(profile.status(),await profile.text()).toBe(200)
    const tab=await ctx.newPage()
    await tab.goto('/member/membership')
    tab.once('dialog',dialog=>dialog.accept())
    await tab.getByRole('button',{name:'Create member QR'}).click()
    const src=await tab.getByRole('img',{name:'Personal check-in QR'}).getAttribute('src')
    await page.goto('/owner/qr')
    const upload=()=>page.locator('#member-qr-file').setInputFiles({name:'code.png',mimeType:'image/png',buffer:Buffer.from(src.split(',')[1],'base64')})
    const camera=await page.evaluate(()=>!!navigator.mediaDevices && !!HTMLCanvasElement.prototype.captureStream)
    if(camera)await page.evaluate(src=>{
      navigator.mediaDevices.getUserMedia=async()=>{
        const img=new Image()
        img.src=src
        await img.decode()
        const canvas=document.createElement('canvas')
        canvas.width=canvas.height=640
        const stream=canvas.captureStream(10)
        window.testCamera=stream
        const timer=setInterval(()=>stream.active?canvas.getContext('2d').drawImage(img,0,0):clearInterval(timer),80)
        return stream
      }
    },src)
    const response=page.waitForResponse(r=>r.url().endsWith('/api/scanMember'),{timeout:15000})
    if(camera)await page.getByText('Scan member QR',{exact:true}).click()
    else await upload()
    const scan=await response
    expect(scan.status(),await scan.text()).toBe(200)
    const result=await scan.json()
    const view=page.locator('.attendanceVerified')
    await expect(view).toContainText('Sam Riley')
    await expect(view).toContainText(code)
    await expect(view.locator('.verifiedLabel')).toHaveText('VERIFIED')
    await expect(view.locator('.successMark')).toHaveText('✓')
    await expect(view.locator('.successMark')).toHaveCSS('background-color','rgb(22, 132, 71)')
    const photo=view.locator('img')
    await expect(photo).toBeVisible()
    await expect(photo).toHaveAttribute('src','/api/avatar/'+member.id)
    await expect.poll(()=>photo.evaluate(img=>img.naturalWidth)).toBe(192)
    await expect(view.locator('.successMark')).toBeVisible()
    expect((await (await page.request.get('/api/avatar/'+member.id)).body()).equals(portrait)).toBe(true)
    if(camera)expect(await page.evaluate(()=>window.testCamera.active)).toBe(false)
    await view.screenshot({path:'playwright-report/verified-'+info.project.name+'.png'})
    const body=scan.request().postDataJSON()
    expect((await post(ctx,'scanMember',body)).status()).toBe(403)
    await page.locator('.sheethead button').click()
    await upload()
    await expect(page.locator('.attendanceVerified.already')).toBeVisible()
    await expect(page.locator('.successMark')).toHaveCount(0)
    const owner=page.context()
    expect((await post(owner,'revokeMemberQr',member)).ok()).toBeTruthy()
    expect((await post(owner,'scanMember',body)).status()).toBe(422)
    expect((await post(ctx,'memberQr',{})).status()).toBe(403)
    expect((await post(owner,'memberQr',member)).ok()).toBeTruthy()
    expect((await post(owner,'scanMember',body)).status()).toBe(422)
    const visits=await sql('select id,member_id,actor_id,method from attendance where member_id=$1 and gym_date=current_date',member.id)
    expect(visits).toEqual([{id:result.attendance.id,member_id:member.id,actor_id:admin.id,method:'qr'}])
    console.log('Verified PostgreSQL visit',visits[0].id)
  }finally{await ctx.close();await db.end()}
})
