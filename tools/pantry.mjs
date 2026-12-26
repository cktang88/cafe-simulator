// node --import tsx tools/pantry.mjs
// Exercise inventory and furniture previews without loading a 3D renderer.
import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,ingredients,openDay,validateGame} from '../src/sim/index.ts'
const server=await createServer({cacheDir:'node_modules/.vite-pantry',logLevel:'error',
  // Keep the real routing, inventory and back-room controls. Avoid importing
  // the renderer and its assets in this fast, screen-size-specific check.
  plugins:[{name:'skip-pantry-webgl',enforce:'pre',load(id){
    if(id.endsWith('/src/World.tsx'))return 'export function World(){return null} export {World as WalkPad,World as CupPreview}'
  }}],
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-webgl','--disable-dev-shm-usage']})
const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:390,height:844}})
page.setDefaultTimeout(15000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
const role=(kind,name)=>page.getByRole(kind,{name,exact:typeof name==='string'}).last()
const click=name=>role('button',name).click()
const shot=async name=>{
  await page.evaluate(()=>document.fonts.ready)
  if(process.env.NO_SHOTS)return
  await page.waitForTimeout(100)
  await page.screenshot({path:'frames/pantry/'+name+'.jpg',quality:94})
}
const size=(width,height)=>page.setViewportSize({width,height})
const checkVisible=async locator=>{
  await locator.waitFor()
  const result=await locator.evaluate(el=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return [x>=-1,y>=-1,x+width<innerWidth+1,y+height<innerHeight+1,
      el.contains(document.elementFromPoint(x+width/2,y+height/2))]
  })
  assert.ok(result.every(Boolean),'Not visible '+await locator.innerText()+' '+result)
}
async function load(g){
  assert.ok(validateGame(g))
  await page.evaluate(game=>{
    localStorage.setItem('cafedays.state.v1',JSON.stringify({stage:'play',game}))
    localStorage.setItem('cd.sound','off')
  },g)
  await page.reload()
  await click('Stock')
}
try{
  if(!process.env.NO_SHOTS)mkdirSync('frames/pantry',{recursive:true})
  await page.goto(server.resolvedUrls.local[0])
  await load(createGame(355))
  await click('Décor')
  for(const [w,h] of [[390,844],[320,568],[667,375],[1300,754]]){
    await size(w,h)
    await click(/^Bookcase/)
    await shot('bookcase-'+w)
    await checkVisible(page.getByText('A3 · Bookcase',{exact:true}))
    if(h>500)await checkVisible(role('button','Space A3, Bookcase'))
    await checkVisible(role('button',/^Place ·/))
    assert.equal((await state()).decor.layout[2],null)
    await click('Cancel')
    await page.getByText('A3 · Open space',{exact:true}).waitFor()
  }
  const before=(await state()).money
  await click(/^Bookcase/)
  await click(/^Place ·/)
  assert.equal((await state()).decor.layout[2],'shelf')
  assert.equal((await state()).money,before-135)
  await click(/^Window bench/)
  await page.getByText('A3 · Window bench',{exact:true}).waitFor()
  await page.getByText(/50% trade-in on Bookcase/).waitFor()
  await click('Cancel')
  await click(/^Empty/)
  await page.getByText('A3 · Open space',{exact:true}).waitFor()
  await click('Cancel')
  await click('Move')
  await click(/^Space B2/)
  assert.equal((await state()).decor.layout[5],'shelf')
  assert.equal((await state()).money,before-135)
  assert.ok(validateGame(await state()))
  console.log('Bookcase, replacement and removal previews reflect the staged item. Cancel, charge and move passed.')
  const metrics=async()=>{
    const m=await page.locator('.desk').evaluate(book=>{
      const viewport=book.querySelector('.mg')
      const overflow=[book,viewport,...book.querySelectorAll('.supply-label,.mg-stepper,.buy-size,.slip-actions,.supply-slip,.pantry-header,.supply-tabs,.supply-search,.supplies,.stock-tools')]
       .filter(el=>el.clientWidth+1<el.scrollWidth)
       .map(el=>[el.className,el.scrollWidth-el.clientWidth])
      return {controls:book.querySelectorAll('button:not(:disabled),input,select').length,
        words:book.innerText.trim().split(/\s+/g).length,screens:+(viewport.scrollHeight/viewport.clientHeight).toFixed(2),overflow}
    })
    assert.deepEqual(m.overflow,[])
    return m
  }
  await click('Stock')
  for(const [w,h] of [[1300,754],[1100,850],[390,844],[320,568],[667,375],[568,320]]){
    await size(w,h)
    await page.locator('.desk .mg').evaluate(el=>el.scrollTop=0)
    await shot('all-'+w)
    const m=await metrics()
    console.log([w,h],m)
    assert.ok(m.controls<=42)
    assert.equal(await page.locator('.supply-label').count(),ingredients.length)
    assert.equal(await page.locator('.mg-stepper').count(),0)
    await click(/^Espresso beans/)
    await shot('order-'+w)
    await checkVisible(role('button',/^Buy 1 pack of Espresso beans/))
    await metrics()
    await click('Increase Espresso beans packs')
    await click(/^Whole milk/)
    assert.equal(await role('textbox','Whole milk packs').inputValue(),'1')
    assert.equal(await page.locator('.mg-stepper').count(),2)
    await shot('milk-'+w)
    await metrics()
    await click('Close order')
  }
  const special=createGame(123)
  const dated=createGame(114)
  dated.inventory.berries.lots[0].expires=dated.day+2
  dated.inventory.cream.lots[0].expires=dated.day+1
  for(const [w,h] of [[1280,800],[390,844],[320,568]]){
    await size(w,h)
    await load(dated)
    await click(/^Expiring/)
    await click(/^Berries/)
    const feature=role('button',/^Feature today · Berry smoothie/)
    await checkVisible(feature)
    await shot('feature-'+w)
    await metrics()
    await feature.click()
    const after=await state()
    assert.ok(validateGame(after))
    assert.equal(after.products.find(p=>p.base==='smoothie').daySpecial,'off')
    assert.deepEqual(after.inventory,dated.inventory)
    assert.equal(after.money,dated.money)
    await click('Inspect Berries on the shelf')
    await checkVisible(role('button',/^End special · Berry smoothie/))
    await shot('shelf-feature-'+w)
    await click(/^End special · Berry smoothie/)
    assert.deepEqual((await state()).products,dated.products)
    await click('Full inventory')
    await click(/^Heavy cream/)
    await click(/^Bake 6 & feature today · Custard tart/)
    await shot('featured-bake-'+w)
    await metrics()
    const baked=await state()
    assert.ok(validateGame(baked))
    assert.equal(baked.inventory.cream.qty,332)
    assert.equal(baked.products.find(p=>p.base==='tart').stock,6)
    assert.equal(baked.money,dated.money)
    await click(/^End special · Custard tart/)
    assert.equal((await state()).products.find(p=>p.base==='tart').enabled,false)
    assert.equal((await state()).products.find(p=>p.base==='tart').stock,6)
    console.log(w,'stockroom ↔ inventory special and real pantry use passed')
  }
  special.inventory.egg={qty:0,par:12,lots:[]}
  special.inventory.berries.lots[0].expires=2
  special.inventory.milk={qty:500,par:6000,lots:[{qty:300,expires:2},{qty:200,expires:4}]}
  special.budget=30
  await size(390,844)
  await load(special)
  await shot('low')
  await metrics()
  await click(/^Eggs/)
  const target=role('textbox','Eggs target')
  await target.fill('0')
  await target.press('Enter')
  await click(/^Low ·/)
  await page.getByText(/Eggs · Low with no refill target/).waitFor()
  await click(/^Buy 1 pack.*Eggs/)
  assert.equal((await state()).inventory.egg.qty,12)
  assert.equal(await page.getByRole('button',{name:/^Eggs/}).count(),0)
  await click(/^Whole milk/)
  await click('Set 3 packs')
  assert.equal(await role('textbox','Whole milk packs').inputValue(),'3')
  await page.getByText('Use by day 1',{exact:true}).click()
  await page.getByText('300 ml',{exact:true}).waitFor()
  await page.getByText('200 ml',{exact:true}).waitFor()
  await shot('expiry')
  await metrics()
  await click(/^Buy 3 packs.*Whole milk/)
  assert.equal((await state()).inventory.milk.qty,6500)
  assert.equal((await state()).inventory.milk.lots.length,3)
  assert.equal((await state()).money,special.money-15.25)
  assert.ok(validateGame(await state()))
  await click('All')
  await click(/^Whole milk/)
  await click('Inspect Whole milk on the shelf')
  assert.equal(await role('combobox','Ingredient').inputValue(),'milk')
  await shot('shelf')
  await click('Full inventory')
  const search=role('searchbox','Search supplies')
  await search.fill('matcha')
  await search.press('Escape')
  assert.equal(await search.inputValue(),'')
  assert.equal(await page.locator('.supply-label').count(),ingredients.length)
  await search.fill('beans')
  assert.equal(await page.locator('.supply-label').count(),2)
  await click(/^Espresso beans/)
  await click('Inspect Espresso beans on the shelf')
  assert.equal(await role('combobox','Ingredient').inputValue(),'beans')
  await click('Full inventory')
  await click('Visit stockroom')
  await click('Dry goods')
  await click('Full inventory')
  const rush=createGame(702)
  assert.equal(openDay(rush),null)
  const held=rush.orders[0].ingredients.beans
  rush.inventory.beans={qty:held,par:1500,lots:[{qty:held,expires:4}]}
  await size(667,375)
  await load(rush)
  await page.getByText('Reserved',{exact:true}).waitFor()
  await click(/^Espresso beans/)
  await page.getByText(held+' g reserved for tickets.').waitFor()
  await shot('held')
  await metrics()
  await click(/^Refill all/)
  assert.equal((await state()).inventory.beans.qty,2000+held)
  assert.equal((await state()).money,rush.money-44)
  assert.ok(validateGame(await state()))
  const safe=createGame(371)
  safe.inventory.beans.par=2000
  safe.budget=20
  await size(1100,850)
  await load(safe)
  await page.getByText('A full refill would put spending $54.00 over budget.').waitFor()
  const auto=role('checkbox','Refill automatically overnight')
  await auto.uncheck()
  assert.equal((await state()).autoRestock,false)
  await auto.check()
  assert.equal((await state()).autoRestock,true)
  await click(/^Espresso beans/)
  await role('textbox','Espresso beans target').fill('3000')
  await click(/^Refill all/)
  assert.equal((await state()).inventory.beans.par,3000)
  assert.equal((await state()).money,safe.money,'price changed between press and release')
  await role('textbox','Espresso beans packs').fill('3')
  await click(/^Buy 1 pack of Espresso beans/)
  assert.equal((await state()).money,safe.money,'pack count changed between press and release')
  await page.getByText('Would put spending $98.00 over budget').waitFor()
  await role('button',/^Buy 3 packs of Espresso beans/).dblclick()
  assert.equal((await state()).money,safe.money-66)
  assert.equal((await state()).inventory.beans.qty,4000)
  assert.ok(validateGame(await state()))
  await click('Increase Espresso beans packs')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.supply-slip').count(),0)
  assert.equal(await page.locator('.supply-label').count(),ingredients.length)
  assert.ok(await role('button',/^Espresso beans/).evaluate(el=>el===document.activeElement))
  const tight=createGame(719)
  tight.money=3
  tight.inventory.beans.par=2000
  await size(320,568)
  await load(tight)
  await page.getByText('Short by $19.00. Order individual packs below.').waitFor()
  assert.ok(await role('button',/^Refill all/).isDisabled())
  await click(/^Espresso beans/)
  assert.ok(await role('button',/^Buy 1 pack of Espresso beans/).isDisabled())
  await shot('cash')
  await metrics()
  console.log('Pack quantities, first-use order, stockroom routes, reservations, cash, budget and automatic refill passed.')
  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
