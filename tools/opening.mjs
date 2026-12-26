import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdirSync,existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const server = await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const browser = await chromium.launch({executablePath:process.env.CHROME||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1440,height:900}})
const start=Date.now(),errors=[]
page.on('pageerror',e=>errors.push(e.message.slice(0,200)))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,200))})
mkdirSync('frames',{recursive:true})
try {
 await page.goto(server.resolvedUrls.local[0])
 await page.locator('.hero-world canvas.shown').waitFor({timeout:60000})
 console.log('First render',Date.now()-start)
 await page.evaluate(()=>document.fonts.ready)
 async function snap(name,width,height){
  await page.setViewportSize({width,height})
  await page.waitForTimeout(470)
  await page.screenshot({path:'frames/brand-'+name+'.jpg',quality:94})
  console.log(name,Date.now()-start,await page.locator('.identity').evaluate(e=>[e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]))
 }
 await snap('desktop',1440,900)
 const edit=Date.now()
 await page.getByLabel('Café name').fill('Wild Thyme')
 await page.getByRole('button',{name:'wheat logo'}).click()
 await page.getByRole('button',{name:'Brand color #9c4529'}).click()
 console.log('Editing took',Date.now()-edit)
 await snap('laptop',1280,720)
 await snap('phone',390,844)
 await snap('tablet',820,1180)
 await snap('wide',1920,810)
 await snap('small',360,680)
 await page.getByRole('button',{name:'Set up menu'}).click()
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game.brand.name),'Wild Thyme')
 assert.deepEqual(errors,[])
}finally{
 console.log(errors)
 await browser.close()
 await server.close()
}
