import {test,expect} from '@playwright/test'
import pg from 'pg'
import sharp from 'sharp'
import {secret,digest} from '../../backend/security.mjs'

test('owner publishes a protected opening image for every destination',async({browser,page,baseURL})=>{
  test.setTimeout(120000)
  expect(baseURL).toBe('http://127.0.0.1:3108')
  expect(process.env.DATABASE_URL).toBe('postgresql://popupqa@127.0.0.1:55473/slotsqa')
  const db=new pg.Client({connectionString:process.env.DATABASE_URL})
  await db.connect()
  const row=async()=> (await db.query('select * from advertisements where popup_image is not null')).rows[0]
  const headers={origin:baseURL}
  const binary={...headers,'content-type':'application/octet-stream','x-popup-id':'none'}
  const session=async(ctx,role)=>{
    const key=secret()
    await db.query("insert into sessions select $1,id,now()+interval '10 minutes' from accounts where role=$2 limit 1",[digest(key),role])
    await ctx.addCookies([{name:'gym',value:key,url:baseURL}])
  }
  const image=await sharp({create:{width:640,height:480,channels:3,background:'#118244'}}).png().toBuffer()
  const open=async()=>page.getByText('Manage popup',{exact:true}).click()
  const button=label=>page.getByRole('button',{name:label,exact:true})
  const preview=page.locator('.popupPreview')
  const visit=async(role,width,height,active=true,broken=false)=>{
    const ctx=await browser.newContext({baseURL,viewport:{width,height}})
    try{
      if(role)await session(ctx,role)
      const tab=await ctx.newPage()
      if(broken)await tab.route('**/api/popup?image=*',route=>route.fulfill({status:404}))
      await tab.goto('/login')
      const popup=tab.locator('dialog.openingAd')
      const target=tab.locator(role?'#main':'input[name=email]')
      await expect(target).toBeVisible({timeout:18000})
      if(active){
        await expect(popup).toHaveCount(1)
        await expect(popup).toBeVisible()
        await expect(tab.locator('#app')).toHaveAttribute('inert','')
        expect(await popup.locator('img').evaluate(i=>[i.naturalWidth,i.naturalHeight,i.clientWidth>0,i.clientHeight>0])).toEqual([640,480,true,true])
        await tab.keyboard.press('Escape')
        await tab.mouse.click(1,1)
        await expect(popup).toBeVisible()
        await popup.getByRole('button',{name:'Close advertisement'}).click()
      }
      await expect(tab.locator('#app:not([inert])')).toBeVisible()
      await expect(popup).toHaveCount(0)
      if(role==='member'){
        await expect(tab.getByText('Manage popup')).toHaveCount(0)
        expect((await ctx.request.post('/api/popup-upload',{headers:binary,data:image})).status()).toBe(403)
        for(const action of ['delete','publish','deactivate'])
          expect((await ctx.request.post('/api/popup',{headers,data:{action,id:(await row()).id}})).status()).toBe(403)
        await tab.locator('nav .navitem:visible').filter({hasText:'Attendance'}).first().click()
        await expect(tab).toHaveURL(/attendance/)
      }
      if(active){
        await tab.reload()
        await expect(tab.locator('#app:not([inert])')).toBeVisible()
        await expect(popup).toHaveCount(0)
      }
    }finally{await ctx.close()}
  }
  try{
    await db.query("insert into accounts(id,email,name,role,status,code) values(gen_random_uuid(),'member@example.test','Test Member','member','active','TEST') on conflict do nothing")
    await session(page.context(),'admin')
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.goto('/owner')
    await open()
    const input=page.locator('#popupEditor input[type=file]')
    const choose=buffer=>input.setInputFiles({name:'poster.png',mimeType:'image/png',buffer})
    await expect(button('Choose image')).toBeEnabled()
    await choose(Buffer.alloc(5242881))
    await expect(page.locator('#popupEditor [role=alert]')).toContainText('5 MB')
    const bad=Buffer.from('<svg></svg>')
    await choose(bad)
    await expect(button('Save draft')).toBeDisabled()
    for(const data of [bad,image.subarray(0,40),Buffer.from('<html>')])
      expect((await page.request.post('/api/popup-upload',{headers:binary,data})).status()).toBe(400)
    expect((await page.request.post('/api/popup-upload',{headers:{...binary,origin:'https://example.invalid'},data:image})).status()).toBe(403)
    for(const label of ['Save draft','Replace with draft']){
      await choose(image)
      await expect(page.locator('#popupEditor canvas')).toBeVisible()
      await button(label).click()
      await expect(button('Publish')).toBeEnabled()
      await expect.poll(()=>preview.evaluate(i=>i.naturalWidth)).toBe(640)
      expect((await row()).active).toBe(false)
      expect((await (await page.request.get('/api/popup')).json()).popup).toBeNull()
      await button('Publish').click()
      await expect(button('Deactivate')).toBeVisible()
      const saved=await row()
      const file=await page.request.get('/api/popup?image='+saved.publication)
      expect((await file.body()).equals(Buffer.from(saved.popup_image.split(',')[1],'base64'))).toBe(true)
      await visit(null,360,800)
    }
    for(const slot of [2,3]){
      await button('Ad '+slot+' · Empty').click()
      await choose(image)
      await button('Save draft').click()
      await button('Publish').click()
      await expect(button('Deactivate')).toBeVisible()
    }
    await expect(page.getByText('3/3 slots used · 3 live')).toBeVisible()
    expect((await page.request.post('/api/popup-upload',{headers:{...binary,'x-popup-slot':'4'},data:image})).status()).toBe(400)
    expect((await page.request.post('/api/popup-upload',{headers:{...binary,'x-popup-slot':'2'},data:image})).status()).toBe(409)
    const live=(await (await page.request.get('/api/popup')).json()).popups
    expect(live.length).toBe(3)
    const browse=await browser.newPage({baseURL,viewport:{width:360,height:800}})
    await browse.goto('/login')
    for(let n=1;n<=3;n++){
      await expect(browse.locator('.openingAd img')).toHaveAttribute('src','/api/popup?image='+live[n-1].publication)
      await browse.getByText('Next · '+n+'/3').click()
    }
    await browse.getByRole('button',{name:'Close advertisement'}).click()
    await expect(browse.locator('.openingAd')).toHaveCount(0)
    await browse.close()
    await button('Deactivate').click()
    await expect(page.getByText('3/3 slots used · 2 live')).toBeVisible()
    expect((await page.request.get('/api/popup?image='+live[2].publication)).status()).toBe(404)
    for(const slot of [3,2]){
      if(slot===2)await button('Ad 2 · Live').click()
      page.once('dialog',d=>d.accept())
      await button('Delete advertisement').click()
      await expect(button('Ad '+slot+' · Empty')).toBeVisible()
    }
    await button('Ad 1 · Live').click()
    await visit('member',768,1024)
    await visit('admin',1366,768)
    await visit(null,390,844,false,true)
    await button('Deactivate').click()
    await expect(button('Activate')).toBeVisible()
    await visit(null,390,844,false)
    await button('Activate').click()
    await expect(button('Deactivate')).toBeVisible()
    page.once('dialog',d=>d.accept())
    await button('Delete advertisement').click()
    await expect(button('Save draft')).toBeVisible()
    expect(await row()).toBeUndefined()
    await visit(null,390,844,false)
  }finally{await db.end()}
})
