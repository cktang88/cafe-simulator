// node --import tsx tools/deliveries.mjs
// Follow one pre-opening receipt and a live courier through the stockroom,
// the management book and back again. The live renderer is not required.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {buyStock,closeDay,createGame,dismissOrder,nextDay,openDay,tick,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'
const server=await createServer({
  cacheDir:'node_modules/.vite-deliveries',logLevel:'error',
  plugins:[{name:'skip-room-renderer',enforce:'pre',load(id){
    if(id.endsWith('/src/Turntable.tsx'))return 'export function Turntable(){return null}'
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export {World as WalkPad,World as CupPreview}'
  }}],
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-webgl','--disable-dev-shm-usage']})
const page=await browser.newPage({reducedMotion:'reduce'})
page.setDefaultTimeout(10000)
const issues=[]
page.on('pageerror',e=>issues.push(e.message))
const state=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).game,key)
const role=(kind,name)=>page.getByRole(kind,{name,exact:typeof name==='string'}).last()
const click=name=>role('button',name).click()
const words=text=>page.getByText(text,{exact:true}).last().waitFor()
const shot=async name=>{
  await page.evaluate(()=>document.fonts.ready)
  const overflow=await page.evaluate(()=>[...document.querySelectorAll(
    '.boh-pad,.boh-list,.boh-line,.delivery-choice,.mg,.order-slip-page,.recipe-page,.slip-receipt'
  )].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth-e.clientWidth]))
  assert.deepEqual(overflow,[])
  if(process.env.NO_SHOTS)return
  await page.screenshot({path:'frames/deliveries/'+name+'-'+page.viewportSize().width+'.jpg',quality:94})
}
async function load(g){
  assert.ok(validateGame(g))
  await page.evaluate(({game,key})=>{
    localStorage.setItem(key,JSON.stringify({stage:'play',game}))
    localStorage.setItem('cd.sound','off')
  },{game:g,key})
  await page.reload()
}
try{
  if(!process.env.NO_SHOTS)mkdirSync('frames/deliveries',{recursive:true})
  await page.goto(server.resolvedUrls.local[0])
  const day=createGame()
  await load(day)
  await click('Stockroom')
  await click('Cold storage')
  await click('More packs')
  await click('Receive 4,000 ml · $7.60')
  assert.equal((await state()).inventory.milk.qty,day.inventory.milk.qty+4000)
  const g=createGame()
  assert.equal(openDay(g),null)
  g.inventory.oat={qty:0,par:2000,lots:[]}
  for(const [width,height] of [[390,844],[667,375],[1280,780]]){
    await page.setViewportSize({width,height})
    await load(g)
    await click('Stock')
    await click(/^Oat milk/)
    await click('Inspect Oat milk on the shelf')
    await click(/^Courier/)
    await shot('shelf')
    await click('Order 1,000 ml · $8.00')
    await words('Paid · 1,000 ml')
    await page.keyboard.press('Escape')
    await click('Receiving desk')
    await words('Paid deliveries')
    await shot('desk')
    await click('Place order · $3.40')
    await words('Orders cover all targets.')
    const paid=await state()
    assert.equal(paid.deliveries.length,2)
    assert.equal(paid.inventory.oat.qty,0)
    assert.equal(paid.money,g.money-11.4)
    assert.ok(validateGame(paid))
    await click('Full inventory')
    await words('Paid · 2 packs · next delivery 7:08 AM')
    await shot('book')
    if(width===390){
      await load(paid)
      await click('Office')
      await words('Due 7:08 AM')
      await shot('contents')
    }
    tick(paid,20)
    assert.equal(paid.inventory.oat.qty,2000)
    assert.ok(validateGame(paid))
    console.log(width+'px · receiving desk, express and route receipts agree.')
  }
  await page.setViewportSize({width:390,height:844})
  await load(g)
  await click('Merch')
  await words('Due next opening · 96 max')
  await click('Increase Ceramic mug units')
  await click('Order · $14.00')
  const printed=await state()
  assert.ok(validateGame(printed))
  assert.equal(printed.money,g.money-14)
  assert.equal(printed.products.find(p=>p.id==='mug').stock,4)
  assert.equal(printed.deliveries[0].count,2)
  await words('2 in print · Paid · Due next opening')
  await shot('merch')
  await click('Edit Ceramic mug')
  await page.getByText(/Create a variation to change/).waitFor()
  assert.equal(await page.locator('.merch-print').count(),0)
  await shot('locked')
  await click('Create variation')
  await role('textbox','Menu name').fill('Summer mug')
  await click('Clay')
  await words('Print for next opening')
  await click('Add & order 1 · $7.00')
  const copy=await state()
  assert.ok(validateGame(copy))
  assert.equal(copy.products.at(-1).stock,0)
  assert.notEqual(copy.products.at(-1).color,copy.products.find(p=>p.id==='mug').color)
  assert.equal(copy.deliveries[1].count,1)
  await words('Next opening · 1 in print')
  await words('At print shop')
  await shot('variation')
  assert.equal(buyStock(copy,'oat',1),null)
  for(const o of [...copy.orders])assert.equal(dismissOrder(copy,o.id),null)
  assert.equal(closeDay(copy),null)
  assert.equal(copy.phase,'report')
  await load(copy)
  await words('Already paid · 1 ingredient pack · 3 printed items')
  await shot('closed')
  await click('Start day 2')
  await page.locator('.report').waitFor({state:'detached'})
  assert.equal(nextDay(copy),null)
  const dawn=await state()
  assert.ok(validateGame(dawn))
  assert.equal(dawn.deliveries,undefined)
  assert.equal(dawn.products.at(-1).stock,1)
  assert.equal(dawn.products.find(p=>p.id==='mug').stock,6)
  assert.equal(dawn.inventory.oat.qty,2000)
  assert.equal(copy.money,dawn.money)
  assert.equal(dawn.today.supplies,3.4)
  console.log('Print runs, design lock, prepaid delivery and overnight refill reconciled.')
  assert.deepEqual(issues,[])
}finally{
  await browser.close()
  await server.close()
}
