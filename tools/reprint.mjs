// node --import tsx tools/reprint.mjs
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createGame,setRefill,validateGame} from '../src/sim/index.ts'
import {setBranding} from '../src/sim/merchRuns.ts'

const server=await createServer({cacheDir:'node_modules/.vite-reprint',server:{port:0,host:'127.0.0.1',watch:null,hmr:false},logLevel:'error'})
const out=process.env.FRAMES??'frames/reprint'
mkdirSync(out,{recursive:true})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--no-sandbox',process.env.WEBGL?'--enable-unsafe-swiftshader':'--disable-webgl']})
  const page=await browser.newPage({viewport:{width:1312,height:780},reducedMotion:'reduce',hasTouch:true})
  const role=(kind,name)=>page.getByRole(kind,{name,exact:true}).last()
  const click=name=>role('button',name).click()
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
  const errors=[]
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  const game=createGame(42)
  const first=game.brand
  assert.equal(setRefill(game,'mug',8),null)
  const shop={name:'Night Train',logo:'cat',layout:'arch',color:'#99314a'}
  assert.equal(setBranding(game,shop),1)
  await page.addInitScript(game=>{
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'menu'}))
  },game)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.mg-menu-pane').waitFor()
  await click('Merch')
  const widths=[[1312,780],[960,640],[700,680],[667,375],[568,320],[390,844],[320,568]]
  const sizes=process.env.FAST?widths.filter(([width])=>[1312,320].includes(width)):widths
  async function check(name){
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await page.evaluate(()=>document.fonts.ready)
      await page.locator('.mg').evaluate(el=>el.scrollTop=0)
      await page.screenshot({path:out+'/'+name+'-'+width+'.jpg',quality:93})
      const issues=await page.evaluate(()=>{
        const list=[]
        for(const el of document.querySelectorAll('.desk,.mg,.mg-production,.order-slip-page,.print-run,.print-proofs,.print-proofs button,.mg-menu-row,.slip-receipt,.merch-wall')){
          if(el.clientWidth&&el.scrollWidth>el.clientWidth+1)list.push([el.className,el.scrollWidth-el.clientWidth])
        }
        return list
      })
      assert.deepEqual(issues,[],name+' '+width+' '+JSON.stringify(issues))
    }
  }
  assert.equal(await role('button','Previous print').getAttribute('aria-pressed'),'true')
  assert.equal((await page.locator('.print-proofs small').allTextContents()).join('/'),'Honey & Oak/Night Train')
  await check('previous')
  await click('Current print')
  const title='Ceramic mug · No. 2'
  await click('Increase '+title+' units')
  await role('checkbox','Move morning refill of 8 to this print').check()
  assert.equal((await state()).money,game.money)
  await check('current')
  await role('button','Order current print · $14.00').tap()
  await page.locator('.slip-receipt').waitFor()
  const shipped=await state(),previous=shipped.products.find(p=>p.id==='mug'),now=shipped.products.at(-1)
  assert.deepEqual(previous.printed,first)
  assert.deepEqual(now.printed,shop)
  assert.equal(shipped.money,game.money-14)
  assert.equal(previous.stock,4)
  assert.equal(previous.refill,0)
  assert.equal(now.name,title)
  assert.equal(now.refill,8)
  assert.equal(now.stock,2)
  assert(validateGame(shipped))
  assert.equal(await role('button','Order '+title).getAttribute('aria-expanded'),'true')
  await check('delivered')
  await page.reload()
  await page.locator('.mg-menu-pane').waitFor()
  await click('Merch')
  await click('Order Ceramic mug')
  await click('Order previous print · $7.00')
  await click('Current print')
  assert.match(await page.locator('.print-target').textContent(),/Restock/)
  await click('Order current print · $7.00')
  const restocked=await state()
  assert.equal(restocked.products.length,game.products.length+1)
  assert.equal(restocked.products.find(p=>p.id==='mug').stock,5)
  assert.equal(restocked.products.at(-1).stock,3)
  assert.equal(restocked.money,game.money-28)
  assert(validateGame(restocked))
  assert.deepEqual(errors,[])
  console.log('Compared artwork, ran both print plates, moved one standing order and reused the new design at '+sizes.length+' screen sizes.')
}finally{
  await browser?.close()
  await server.close()
}
