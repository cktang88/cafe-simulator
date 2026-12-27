// node --import tsx tools/dawn-bake.mjs
// Exercise the order sheet, actual bench, overnight plan and service using
// the real UI and simulation without allocating a graphics context.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {addProduct,closeDay,createGame,dismissOrder,openDay,setPar,setRefill,validateGame} from '../src/sim/index.ts'
import {key} from '../src/state.ts'
const server=await createServer({
  cacheDir:'node_modules/.vite-dawn-bake',logLevel:'error',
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
    '.boh-pad,.boh-list,.boh-line,.bake-shift,.mg,.order-slip-page,.recipe-page,.slip-receipt,.bake-timing,.recipe-save,.report'
  )].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth-e.clientWidth]))
  assert.deepEqual(overflow,[])
  if(process.env.NO_SHOTS)return
  await page.screenshot({path:'frames/dawn-bake/'+name+'-'+page.viewportSize().width+'.jpg',quality:94})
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
  if(!process.env.NO_SHOTS)mkdirSync('frames/dawn-bake',{recursive:true})
  await page.goto(server.resolvedUrls.local[0])
  const four=async()=>{
    const field=role('textbox','Croissant batches')
    await field.fill('4')
    await field.press('Enter')
  }
  const day=createGame()
  const busy=createGame()
  busy.inventory.flour={qty:0,par:2000,lots:[]}
  assert.equal(openDay(busy),null)
  const report=createGame()
  const croissant=report.products.find(p=>p.id==='croissant')
  assert.equal(addProduct(report,{...croissant,name:'Honey butter crescent'}),null)
  for(const id of ['croissant',report.products.at(-1).id])assert.equal(setRefill(report,id,4),null)
  assert.equal(setPar(report,'flour',5000),null)
  assert.equal(setPar(report,'butter',3000),null)
  assert.equal(openDay(report),null)
  for(const o of [...report.orders])assert.equal(dismissOrder(report,o.id),null)
  assert.equal(closeDay(report),null)
  for(const [width,height] of [[1280,780],[390,844],[667,375],[320,568]]){
    await page.setViewportSize({width,height})
    await load(day)
    await click('Bakery')
    await four()
    await words('26 min prep · 60 min rest · 24 min bake')
    await shot('ready')
    await click('Bake 24 · use pantry stock')
    await click('Bake again')
    await four()
    await words('Ready at 7:16 AM')
    await shot('late')
    await click('Shape by hand')
    await words('4 trays · Ready at 7:16 AM')
    await shot('bench')
    await click('Bake now · $7.30')
    await words('Trays at opening')
    await shot('oven')
    const baked=await state()
    assert.equal(baked.products.find(p=>p.id==='croissant').stock,30)
    assert.equal(baked.money,1142.7)
    assert.equal(baked.batches.length,1)
    assert.equal(baked.batches[0].readyAt,436)
    assert.ok(validateGame(baked))
    await click('Quick bake')
    await words('52 / 120 min used')
    await shot('full')
    await load(busy)
    await click('Bakery')
    await words('Ingredients due 7:30 AM · Automatic bake')
    await click('Shape by hand')
    await click('Book bake · $1.80')
    await words('Delivery 7:30 AM')
    await shot('waiting')
    const booked=await state()
    assert.equal(booked.batches[0].supplierAt,450)
    assert.equal(booked.batches[0].loadedAt,undefined)
    assert.ok(validateGame(booked))
    await load(busy)
    await click('Bakery')
    await click('New bake')
    await role('combobox','Base').selectOption('croissant')
    await role('combobox','Flavor').selectOption('')
    await role('textbox','Menu name').fill('House crescent')
    await words('Delivery 7:30 AM · Ready at 7:54 AM')
    await shot('editor')
    await click('Add, restock & bake 6 · $1.80')
    const designed=await state()
    assert.equal(designed.products.at(-1).name,'House crescent')
    assert.equal(designed.batches[0].supplierAt,450)
    assert.equal(designed.batches[0].readyAt,474)
    assert.equal(designed.products.at(-1).stock,0)
    assert.ok(validateGame(designed))
    await load(report)
    await words('7:16 AM')
    await role('checkbox','Croissant tomorrow').scrollIntoViewIfNeeded()
    await shot('closing')
    await role('checkbox','Croissant tomorrow').uncheck()
    await words('At open')
    await words('Bakery prep · 26 of 120 min')
    console.log(width,'bake, reservation and closing plan passed')
  }
  assert.deepEqual(issues,[])
}catch(error){
  console.log((await page.locator('body').innerText()).slice(-1000),issues)
  throw error
}finally{
  await browser.close()
  await server.close()
}
