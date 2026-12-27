// node --test src/backroom.test.mjs
// Mount the real work pad in isolation. The test never starts WebGL, loads
// the main scene or touches a café save.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const fixture = `
  import '@fontsource-variable/dm-sans'
  import '@fontsource-variable/cormorant-garamond'
  import '@fontsource/ibm-plex-mono/latin-500.css'
  import '/src/base.css'
  import '/src/opening.css'
  import '/src/floor.css'
  import React from 'react'
  import { createRoot } from 'react-dom/client'
  import { Backroom } from '/src/Backroom.tsx'
  import { createGame, openDay, tick, validateGame } from '/src/sim/index.ts'
  const g=window.game=createGame()
  let focus=null,room='stock'
  const root=createRoot(document.getElementById('root'))
  const draw=()=>root.render(React.createElement(Backroom,{
    game:g,room,focus,onFocus:f=>{focus=f;draw()},
    change:fn=>{const error=fn();if(error)throw Error(error);draw()},go:t=>window.opened=t,
  }))
  window.enter=v=>{room=v;focus=null;draw()}
  window.deepLink=()=>{focus={bay:'dairy',item:'oat'};draw()}
  window.walkUp=bay=>{focus={bay};draw()}
  window.openCafe=()=>{openDay(g);draw()}
  window.advance=seconds=>{tick(g,seconds);draw()}
  window.valid=()=>validateGame(g)
  window.placeHandle=()=>focus?.grip?.(.27,.46)
  window.placeShelves=(items)=>focus?.shelves?.(items??[{id:'cold',x:.4,y:.28,width:.12,height:.13,tag:{x:.47,y:.39,width:.06,height:.04}},{id:'milk',x:.18,y:.28,width:.12,height:.13}])
  window.gripDistance=()=>focus?.drag??0
  draw()
`
async function screen(t){
  const server=await createServer({
    cacheDir:'node_modules/.vite-boh-test',
    server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
    plugins:[{
      name:'work-pad-only',
      resolveId(id){if(id==='/boh-fixture.js')return id},
      load(id){if(id==='/boh-fixture.js')return fixture},
    }],
  })
  await server.listen()
  t.after(()=>server.close())
  const browser=await chromium.launch({args:['--disable-webgl'],
    executablePath:process.env.CHROME||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'})
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/boh-fixture.html',route=>route.fulfill({
    contentType:'text/html',body:`<!doctype html><html><body style="margin:0;background:#3f352a">
     <main class="floor" id="root"></main><script type="module" src="/boh-fixture.js"></script>
    </body></html>`,
  }))
  await page.goto(server.resolvedUrls.local[0]+'boh-fixture.html')
  const click=name=>page.getByRole('button',{name,exact:typeof name==='string'}).click()
  const shot=async name=>{
    if(process.env.BOH_CAPTURE){
      await page.evaluate(()=>document.fonts.ready)
      await page.locator('.boh-pad').screenshot({path:process.env.BOH_CAPTURE+'/'+name+'.png'})
    }
    assert.equal(await page.locator('.boh-pad').evaluate(el=>el.querySelector('.boh-scroll').scrollWidth<=el.querySelector('.boh-scroll').clientWidth+1),true)
  }
  return {click,page,errors,shot}
}

test('inventory orders, ready trays and quick bake work on desktop, phone and landscape', {timeout:65000},async t=>{
  const {click,page,errors,shot}=await screen(t)
  await page.evaluate(()=>walkUp('dairy'))
  await page.getByRole('combobox',{name:'Ingredient'}).waitFor()
  await page.evaluate(()=>placeShelves())
  await page.getByRole('button',{name:'Inspect Whole milk'}).waitFor()
  await click('Close station')
  await page.evaluate(()=>deepLink())
  await page.getByRole('combobox',{name:'Ingredient'}).waitFor()
  await page.evaluate(()=>placeShelves())
  await click('Inspect Whole milk')
  assert.equal(await page.getByRole('combobox',{name:'Ingredient'}).inputValue(),'milk')
  await click('Close station')
  await click('Cold storage')
  await shot('dairy')
  await click('More packs')
  await click('More packs')
  await page.getByRole('button',{name:'Receive 6,000 ml · $11.40'}).waitFor()
  await page.evaluate(()=>placeShelves())
  await page.locator('[aria-label="Inspect Cold brew concentrate"] i').click()
  assert.equal(await page.getByLabel('Ingredient').inputValue(),'cold')
  await page.getByRole('button',{name:'Receive 1,000 ml · $8.40'}).waitFor()
  await page.getByRole('button',{name:'Inspect Whole milk'}).press('Enter')
  assert.equal(await page.getByLabel('Ingredient').inputValue(),'milk')
  await click('More packs')
  const money=await page.evaluate(()=>game.money)
  await page.getByRole('button',{name:'Receive 4,000 ml · $7.60'}).dblclick()
  assert.equal(await page.evaluate(()=>game.inventory.milk.qty),10000)
  assert.equal(await page.evaluate(()=>game.money),money-7.6)
  await click('Fewer target packs')
  assert.equal(await page.evaluate(()=>game.inventory.milk.par),4000)
  await page.evaluate(()=>{game.inventory.milk.par=2001;advance(0)})
  await click('More target packs')
  assert.equal(await page.evaluate(()=>game.inventory.milk.par),4001)
  await click('Food & fruit')
  await page.getByLabel('Ingredient').selectOption('berries')
  await click('Receive 500 g · $4.50')
  assert.equal(await page.evaluate(()=>game.inventory.berries.qty),1000)
  await click('Order again')
  assert.equal(await page.evaluate(()=>game.inventory.berries.qty),1000)
  await page.getByRole('button',{name:'Receive 500 g · $4.50'}).waitFor()
  await page.keyboard.press('Escape')
  await click('Dry goods')
  await click('Coffee & tea')
  await page.getByLabel('Ingredient').selectOption('matcha')
  await click('More target packs')
  await click('Close station')
  await click('Receiving desk')
  await click('Receive order · $24.00')
  assert.equal(await page.evaluate(()=>game.inventory.matcha.qty),200)
  await page.getByRole('checkbox').uncheck()
  assert.equal(await page.evaluate(()=>game.autoRestock),false)
  await page.evaluate(()=>enter('kitchen'))
  await click('Cooling rack')
  await click('Take off menu')
  await click('Add to menu')
  assert.ok(await page.evaluate(()=>game.products.find(p=>p.id==='croissant').enabled))
  await click('Oven')
  await click('More trays')
  await click('Prepare 2 trays')
  await shot('loading')
  await click('Bake & cool')
  assert.equal(await page.evaluate(()=>game.products.find(p=>p.id==='croissant').stock),18)
  await shot('rack')
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>openCafe())
  await click('Oven')
  await page.getByLabel('Pastry').selectOption('cookie')
  await click('Prepare tray')
  await shot('staging-phone')
  await click('Slide in & start')
  assert.equal(await page.evaluate(()=>game.batches.length),1)
  await page.evaluate(()=>{
    window.savedFlour=game.inventory.flour
    game.inventory.flour={...savedFlour,qty:0,lots:[]}
    advance(0)
  })
  const bookingVisible=async()=>{
    const booking=page.getByRole('button',{name:'Book bake · $1.80',exact:true})
    assert.equal(await booking.getAttribute('aria-description'),'6 pieces · Delivery 7:30 AM · Ready 7:44 AM')
    assert.equal(await booking.locator('small').innerText(),'Delivery 7:30 AM · Ready 7:44 AM')
    const visible=await booking.evaluate(el=>{
      const r=el.getBoundingClientRect(),s=el.closest('.boh-scroll').getBoundingClientRect()
      return r.top>=s.top-1&&r.bottom<=s.bottom+1&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('button')===el
    })
    assert.ok(visible,'Book bake must stay in view with a running oven and a delivery pending')
  }
  await page.getByText(/Buy.*1\.80/).waitFor()
  await shot('oven-phone')
  await bookingVisible()
  await page.setViewportSize({width:844,height:390})
  await shot('oven-charged-landscape')
  await bookingVisible()
  assert.equal(await page.getByRole('button',{name:'Prepare tray',exact:true}).count(),0)
  assert.equal(await page.evaluate(()=>game.batches.length),1,'quoting delivery never occupies another oven slot')
  await page.evaluate(()=>{game.inventory.flour=savedFlour;advance(0)})
  await page.getByRole('button',{name:'Prepare tray',exact:true}).waitFor()
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>advance(10))
  await click(/Open door/)
  await shot('pull-phone')
  await click('Pull to cooling rack')
  assert.equal(await page.evaluate(()=>game.batches.length),0)
  assert.equal(await page.evaluate(()=>game.products.find(p=>p.id==='cookie').stock),12)
  await page.setViewportSize({width:844,height:390})
  await click('Oven')
  await shot('oven-landscape')
  const button=await page.getByRole('button',{name:'Prepare tray'}).boundingBox()
  assert.ok(button.y+button.height<390,'landscape oven action is clipped')
  for(const product of ['croissant','cookie']){
    await page.getByLabel('Pastry').selectOption(product)
    await click('Prepare tray')
    await page.evaluate(()=>placeHandle())
    const handle=page.getByRole('button',{name:'Push tray'})
    if(product==='croissant'){
      const rect=await handle.boundingBox()
      const x=rect.x+rect.width/2,y=rect.y+14
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x,y-16,{steps:3})
      await page.waitForFunction(()=>gripDistance()>.2)
      await page.mouse.up()
      assert.equal(await page.evaluate(()=>game.batches.length),0,'a short drag must not bake')
      await page.mouse.move(x,y)
      await page.mouse.down()
      await page.mouse.move(x,y-63,{steps:5})
      await page.mouse.up()
    }else await handle.press('Enter')
  }
  await page.waitForFunction(()=>game.batches.length===2)
  await page.evaluate(()=>advance(16))
  await page.getByText('Auto at 7:54 AM').waitFor()
  await page.getByText('Auto at 7:44 AM').waitFor()
  await click(/cookie.*Open door/i)
  await page.evaluate(()=>placeHandle())
  await click('Pull tray')
  assert.equal(await page.evaluate(()=>game.batches.length),1)
  await click('Oven')
  await click('Quick bake')
  assert.equal(await page.evaluate(()=>window.opened),'bakery')
  assert.equal(await page.evaluate(()=>valid()),true)
  assert.deepEqual(errors,[])
})


test('a sideways swipe, short drag or changing price never purchases supplier stock',{timeout:45000},async t=>{
  const {page,click,errors}=await screen(t)
  await page.setViewportSize({width:900,height:600})
  await page.evaluate(()=>{
    for(const id of ['flour','butter'])Object.assign(game.inventory[id],{qty:0,lots:[]})
    enter('kitchen')
  })
  await click('Oven')
  await page.getByLabel('Pastry').selectOption('cookie')
  await click('Prepare tray')
  await page.evaluate(()=>placeHandle())
  const button=page.getByRole('button',{name:'Push tray · $7.30'})
  const rect=await button.boundingBox()
  const x=rect.x+rect.width/2,y=rect.y+14
  const unchanged=async()=>{
    const [cash,pieces]=await page.evaluate(()=>[game.money,game.products.find(p=>p.id==='cookie').stock])
    assert.equal(cash,1150)
    assert.equal(pieces,6)
    assert.equal(await page.evaluate(()=>gripDistance()),0)
  }
  for(const [dx,dy] of [[133,0],[-130,-41],[0,-29],[0,110],[133,-70]]){
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:4})
    await page.mouse.up()
    await unchanged()
  }
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.evaluate(()=>{
    Object.assign(game.inventory.flour,{qty:1000,lots:[{qty:1000,expires:0}]})
    advance(0)
  })
  await page.getByRole('button',{name:'Push tray · $5.50'}).waitFor()
  await page.mouse.up()
  await unchanged()
  await click('Push tray · $5.50')
  assert.equal(await page.evaluate(()=>game.money),1144.5)
  assert.equal(await page.evaluate(()=>game.products.find(p=>p.id==='cookie').stock),12)
  assert.deepEqual(errors,[])
})
test('a bench stroke stages the chosen recipe, and quick bake uses the exact pack quote once',{timeout:65000},async t=>{
  const {page,click,errors,shot}=await screen(t)
  await page.evaluate(()=>{
    for(const id of ['flour','butter'])Object.assign(game.inventory[id],{qty:0,lots:[]})
    enter('kitchen')
  })
  await click('Prep bench')
  await shot('bench')
  await page.evaluate(()=>placeHandle())
  const button=page.getByRole('button',{name:'Drag to roll croissants'})
  const rect=await button.boundingBox()
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2
  for(const [dx,dy] of [[128,0],[0,42],[-167,-54],[0,-168]]){
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:4})
    await page.mouse.up()
    if(dy<-100)await page.getByRole('button',{name:'Carry to oven'}).waitFor()
    else await page.getByRole('button',{name:'Roll croissants',exact:true}).waitFor()
    assert.equal(await page.evaluate(()=>game.inventory.flour.qty),0)
    assert.equal(await page.evaluate(()=>game.money),1150)
  }
  await click('More trays')
  await click('Carry to oven')
  await page.getByText('12 pieces',{exact:true}).waitFor()
  await click('Return dough to bench')
  await page.getByText('12 pieces',{exact:true}).waitFor()
  await click('Shape again')
  await page.getByLabel('Pastry').selectOption('cookie')
  await click('Fewer trays')
  await page.evaluate(()=>placeHandle())
  await page.getByRole('button',{name:'Drag to press cookies'}).press('Enter')
  await page.getByRole('button',{name:'Carry to oven'}).waitFor()
  await page.getByRole('button',{name:'Bake now · $7.30'}).dblclick()
  assert.equal(await page.evaluate(()=>game.money),1142.7)
  assert.equal(await page.evaluate(()=>game.products.find(p=>p.id==='cookie').stock),12)
  assert.equal(await page.evaluate(()=>game.inventory.flour.qty),790)
  await page.setViewportSize({width:320,height:568})
  await page.evaluate(()=>openCafe())
  await click('Prep bench')
  await page.getByLabel('Pastry').selectOption('bagel')
  await shot('bench-phone')
  await click('Stretch rings')
  await shot('bench-done')
  await click('Carry to oven')
  await click('Slide in & start')
  assert.equal(await page.evaluate(()=>game.batches[0].productId),'bagel')
  assert.equal(await page.evaluate(()=>game.batches[0].qty),6)
  await page.setViewportSize({width:844,height:390})
  await click('Prep bench')
  await page.getByLabel('Pastry').selectOption('scone')
  await shot('bench-landscape')
  await click(/Start oven now/)
  assert.equal(await page.evaluate(()=>game.batches[1].productId),'scone')
  assert.equal(await page.evaluate(()=>valid()),true)
  assert.deepEqual(errors,[])
})

test('shelf inspections show usable stock, expiring ingredients and budget impact',{timeout:45000},async t=>{
  const {page,click,errors,shot}=await screen(t)
  await page.evaluate(()=>{
    game.budget=1
    game.products.find(p=>p.id==='croissant').stock=0
    Object.assign(game.inventory.butter,{qty:1000,lots:[{qty:150,expires:2},{qty:850,expires:10}]})
    enter('stock')
  })
  await click('Receiving desk')
  await click(/Butter/)
  const link='Use 150 g for Croissant'
  await page.getByRole('button',{name:link}).waitFor()
  await page.getByText(/over budget/).waitFor()
  await shot('butter')
  for(const [width,height,x,y] of [[1366,768,.04,.22],[320,568,.95,.36],[844,390,.43,.3]]){
    await page.setViewportSize({width,height})
    await page.evaluate(({x,y})=>placeShelves([{id:'butter',x,y,width:.08,height:.08}]),{x,y})
    const zone=page.getByRole('button',{name:'Inspect Butter'})
    await zone.hover()
    const detail=zone.locator('span')
    assert.equal(await zone.getAttribute('aria-description'),'1,000 g · Use today')
    assert.equal(await detail.evaluate(el=>getComputedStyle(el).opacity),'1')
    const text=await detail.boundingBox()
    const pad=await page.locator('.boh-pad').boundingBox()
    assert.ok(text.x>0&&text.x+text.width<width&&text.y>0&&text.y+text.height<height,'inspection fits on screen')
    assert.ok(text.x+text.width<pad.x||text.y+text.height<pad.y,'inspection clear of the clipboard')
    if(width===320)await shot('butter-phone')
  }
  await click(link)
  assert.equal(await page.evaluate(()=>window.opened),'visit:kitchen/croissant/1')
  assert.equal(await page.evaluate(()=>game.inventory.butter.qty),1000)
  assert.equal(await page.evaluate(()=>game.money),1150)
  await page.setViewportSize({width:1366,height:768})
  await page.evaluate(()=>{
    game.budget=0
    game.inventory.flour={qty:0,lots:[],par:1000}
    advance(0)
  })
  assert.equal(await page.getByText(/over budget/).count(),0)
  assert.equal(await page.getByRole('button',{name:link}).count(),0)
  await page.evaluate(()=>{game.budget=1;enter('kitchen')})
  await click('Prep bench')
  await page.getByLabel('Pastry').selectOption('cookie')
  await page.getByText(/over budget/).waitFor()
  await click('Oven')
  assert.equal(await page.getByLabel('Pastry').inputValue(),'cookie')
  await click('Prepare tray')
  await page.getByText(/over budget/).waitFor()
  await click('Prep bench')
  assert.equal(await page.getByLabel('Pastry').inputValue(),'cookie')
  assert.deepEqual(errors,[])
})
test('missing flour orders a single pack, then starts the booked tray only when the van arrives',{timeout:45000},async t=>{
  const {page,click,errors,shot}=await screen(t)
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>{
    game.inventory.flour={...game.inventory.flour,qty:0,lots:[]}
    enter('kitchen')
    openCafe()
  })
  await click('Oven')
  await page.getByLabel('Pastry').selectOption('cookie')
  const receipt=()=>page.evaluate(()=>({
    supplies:game.today.supplies,flour:game.inventory.flour.qty,stock:game.products.find(p=>p.id==='cookie').stock,
    packs:game.deliveries?.filter(d=>d.id==='flour').reduce((n,d)=>n+d.count,0)??0,
    trays:game.batches.length,due:game.batches[0]?.supplierAt,start:game.batches[0]?.startedAt,ready:game.batches[0]?.readyAt,
  }))
  const before=await receipt()
  await page.getByText('Delivery 7:30 AM · Ready 7:44 AM',{exact:true}).waitFor()
  await click('Book bake · $1.80')
  const booked=await receipt()
  assert.equal(booked.trays,1)
  assert.equal(booked.packs,1)
  assert.equal(booked.supplies,before.supplies+1.8)
  assert.equal(booked.flour,0)
  assert.equal(booked.due,450)
  assert.equal(booked.start,undefined)
  assert.equal(booked.ready,464)
  await shot('tray-reserved')
  await page.evaluate(()=>advance(19.9))
  assert.deepEqual(await receipt(),booked)
  await page.evaluate(()=>advance(.1))
  const baking=await receipt()
  assert.equal(baking.flour,1000-35*6)
  assert.equal(baking.packs,0)
  assert.equal(baking.due,undefined)
  assert.equal(baking.start,450)
  assert.equal(baking.stock,before.stock)
  assert.equal(baking.supplies,booked.supplies)
  await shot('delivery-baking')
  await page.evaluate(()=>advance(10))
  const done=await receipt()
  assert.equal(done.trays,0)
  assert.equal(done.stock,before.stock+6)
  assert.equal(done.flour,baking.flour)
  assert.equal(done.supplies,booked.supplies)
  assert.equal(await page.evaluate(()=>valid()),true)
  assert.deepEqual(errors,[])
})
