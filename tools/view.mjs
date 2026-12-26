import { chromium } from 'playwright'
import { preview } from 'vite'
import { mkdirSync,existsSync } from 'node:fs'
import assert from 'node:assert/strict'

const server=process.env.URL?null:await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const url=process.env.URL??server.resolvedUrls.local[0]
const args=['--no-sandbox','--disable-dev-shm-usage',process.env.LIGHT?'--disable-webgl':'--enable-unsafe-swiftshader']
const b=await chromium.launch({executablePath:process.env.CHROME||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args})
const width=Number(process.env.W||1366),height=Number(process.env.H||790)
const p=await b.newPage({viewport:{width,height}})
const start=Date.now()
const stamp=()=>Number(((Date.now()-start)/1000).toFixed(1))
const errors=[]
const trace=(...m)=>console.log(stamp(),...m)
p.on('pageerror',e=>{errors.push(e.message.slice(0,250));trace(e.message.slice(0,250))})
p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(-80))})
p.on('console',m=>{if(m.type()==='error')trace(m.text().slice(0,150))})
p.setDefaultTimeout(90000)
mkdirSync('frames',{recursive:true})
async function snap(name,delay=400){
 await p.waitForTimeout(delay)
 await p.screenshot({path:'frames/'+(process.env.PREFIX||'game')+'-'+name+'.jpg',quality:93})
 trace(name)
}
const button=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=name=>button(name).click()
const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')))
try{
 await p.goto(url,{waitUntil:'domcontentloaded'})
 await button('Set up menu').waitFor()
 trace('UI ready')
 if(!process.env.LIGHT)await p.locator('.hero-world canvas.shown').waitFor()
 await snap('start')
 await p.getByLabel('Café name').fill('Little Finch')
 await click('leaf logo')
 await snap('custom',600)
 await click('Set up menu')
 await snap('setup')
 await click('Enter café')
 if(!process.env.LIGHT)await p.locator('.viewport canvas.shown').waitFor()
 await snap('planning',700)
 await click('Open café')
 await snap('service',2600)
 await click('Make by hand')
 await snap('make')
 for(let i=0;i<4&&await p.locator('.technique').count();i++){
   await click('Tap in the green')
   await p.waitForTimeout(850)
 }
 await click(/^Serve /)
 const game=(await save()).game
 assert.equal(game.brand.name,'Little Finch')
 assert.equal(game.today.served,1)
 assert.ok(game.today.sales>0)
 trace('sale recorded',game.today.sales)
 await click('Pause')
 await snap('pause')
 await p.reload()
 await button('Resume').waitFor()
 assert.equal((await save()).game.today.served,1)
 assert.deepEqual(errors,[])
 trace('PASS')
} catch(e){
 trace(e.message.slice(0,600));trace(errors)
 await snap('failed').catch(()=>{})
 process.exitCode=1
} finally{
 await b.close()
 await server?.close()
}
