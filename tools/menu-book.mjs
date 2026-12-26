// node --import tsx tools/menu-book.mjs
// Stable layout and menu controls can be checked without creating a GL context.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createGame,validateGame} from '../src/sim/index.ts'

const server=await createServer({cacheDir:'node_modules/.vite-menu-book',server:{port:0,host:'127.0.0.1',watch:null,hmr:false},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl','--no-sandbox']})
const page=await browser.newPage({viewport:{width:1312,height:780},reducedMotion:'reduce',hasTouch:true})
const role=(kind,name)=>page.getByRole(kind,{name,exact:typeof name==='string'}).last()
const click=name=>role('button',name).click()
const field=name=>role('textbox',name)
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')))
const errors=[]
const out=process.env.FRAMES??'frames/menu-book'
mkdirSync(out,{recursive:true})
page.setDefaultTimeout(30000)
page.on('pageerror',e=>errors.push(e.message))
const widths=[[1312,780],[960,640],[820,640],[667,375],[568,320],[390,844],[320,568]]
async function check(name,buttons=''){
  for(const [width,height] of widths){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>document.fonts.ready)
    const result=await page.evaluate(selector=>{
      const issues=[]
      for(const el of document.querySelectorAll('.desk,.mg,.recipe-page,.recipe-save,.mg-design,.starter-proof,.starter-changes,.starter-options,.mg-menu-row,.mg-production,.recipe-costs,.mg-choices')){
        if(el.clientWidth&&el.scrollWidth>el.clientWidth+1)issues.push(el.className+' overflow by '+(el.scrollWidth-el.clientWidth))
      }
      const preview=document.querySelector('.mg-preview-toggle')
      if(preview){
        const frame=preview.getBoundingClientRect()
        const icon=preview.querySelector('svg').getBoundingClientRect()
        if(icon.width&&(icon.left<frame.left||icon.right>frame.right||icon.top<frame.top||icon.bottom>frame.bottom))
          issues.push('Menu preview icon detached from its button')
      }
      if(selector){
        const buttons=[...document.querySelectorAll(selector)]
        if(!buttons.length)issues.push('Missing action')
        for(const button of buttons){
          const b=button.getBoundingClientRect()
          if(!b.width||b.left<0||b.right>innerWidth+.5||b.top<0||b.bottom>innerHeight+.5||!button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))
            issues.push(button.textContent+' obscured or outside window')
        }
      }
      const panel=document.querySelector('.recipe-page')??document.querySelector('.mg')
      const words=panel.innerText.split(/\s+/).length
      const controls=[...panel.querySelectorAll('button,input,select')].filter(el=>el.clientHeight&&!el.disabled).length
      return {issues,words,controls,depth:(panel.scrollHeight/panel.clientHeight).toFixed(1)}
    },buttons)
    if(result.issues.length)errors.push({name,width,...result})
    if([320,390,667,1312].includes(width)){
      console.log(name,width,result.words+' words',result.controls+' controls',result.depth+' screens')
      await page.screenshot({path:out+'/'+name+'-'+width+'.jpg',quality:94})
    }
  }
}

try{
  const game=createGame(42)
  await page.addInitScript(game=>{
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'menu'}))
  },game)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.mg-menu-pane').waitFor()
  await check('setup','.starter-options button')
  const drinks=await page.locator('.starter-options img').evaluateAll(els=>els.map(el=>el.src))
  assert.equal(new Set(drinks).size,3)
  const search=role('searchbox','Search menu')
  const category=role('combobox','Menu category')
  const switches=page.getByRole('switch')
  assert.equal(await switches.count(),game.products.filter(p=>p.enabled).length)
  await click('Preview menu board')
  await page.getByRole('region',{name:'Menu board preview'}).waitFor()
  await click('Edit selection')
  await search.fill('vanilla')
  await search.press('Escape')
  assert.equal(await search.inputValue(),'')
  assert.equal((await state()).stage,'menu')
  assert.equal(await category.inputValue(),'listed')
  await search.fill('cortado')
  assert.equal(await switches.count(),1)
  await category.selectOption('tea')
  assert.equal(await search.inputValue(),'cortado')
  assert.equal(await switches.count(),0)
  await search.fill('cortad')
  assert.equal(await category.inputValue(),'tea')
  await click('Search all items')
  assert.equal(await search.inputValue(),'cortad')
  await role('switch','Cortado on menu').click()
  await category.selectOption('listed')
  const toggle=role('switch','Cortado on menu')
  await toggle.click()
  assert.equal(await toggle.isChecked(),false)
  await search.press('Escape')
  await click('Espresso bar')
  assert.equal(await role('button','Espresso bar').getAttribute('aria-pressed'),'true')
  await click('Undo Espresso bar')
  await click('Latte special')
  await click('Espresso bar')
  await check('proof','.starter-actions button')
  await page.keyboard.press('Escape')
  await click('Latte special')
  await click('New recipe')
  await check('drink','.recipe-save button')
  const patterns=role('group','Milk art')
  assert.equal(await patterns.getByRole('button',{pressed:true}).textContent(),'Tulip')
  await click('Heart')
  await click('Iced')
  assert.equal(await patterns.count(),0)
  await click('Hot')
  assert.equal(await patterns.getByRole('button',{pressed:true}).textContent(),'Heart')
  await click('Tulip')
  await page.keyboard.press('Escape')
  assert.equal((await state()).stage,'menu')
  await click('New recipe')
  await field('Menu name').fill('Moonlight')
  await page.keyboard.press('Escape')
  await click('Keep editing')
  assert.equal(await field('Menu name').inputValue(),'Moonlight')
  await page.keyboard.press('Escape')
  await click('Discard')
  await click('Edit Latte')
  await click('Rosetta')
  assert.match(await page.locator('.mg-art-stage img').getAttribute('src'),/latte-hot-rosetta.webp$/)
  await field('Menu price').fill('5.67')
  await field('Menu price').press('Enter')
  await check('price','.recipe-save button')
  const prices=await page.locator('.recipe-costs strong').allTextContents()
  const [ingredients,here,away]=prices.map(text=>Number(text.replace('$','')))
  assert.equal(Math.round((here-away)*100),17)
  assert.equal(Math.round((ingredients+here)*100),567)
  await click('Save changes')
  const latte=(await state()).game.products.find(p=>p.id==='latte-hot')
  assert.equal(latte.price,5.67)
  assert.equal(latte.pour,'rosetta')
  await click('Edit Latte')
  await click('Create variation')
  assert.equal(await patterns.getByRole('button',{pressed:true}).textContent(),'Rosetta')
  await role('combobox','Topping').selectOption('foam')
  assert.equal(await patterns.count(),0)
  await click('Add to menu')
  assert.equal((await state()).game.products.at(-1).pour,undefined)
  assert(validateGame((await state()).game))
  await click('Bakery')
  await check('bakery')
  // Pressing the order button blurs the typed quantity. The old button
  // must never authorize the new quote, even if both cost zero.
  const beforeBaking=(await state()).game
  await field('Croissant batches').fill('4')
  await role('button','Bake 6 · use pantry stock').tap()
  assert.deepEqual((await state()).game.products,beforeBaking.products)
  assert.ok(await role('button','Bake 24 · use pantry stock').isVisible())
  await click('New bake')
  await check('bake','.recipe-save button')
  await click('Back to bakery')
  await click('Merch')
  await check('merch')
  for(const [width,height,press] of [[1312,780,'click'],[390,844,'tap']]){
    await page.setViewportSize({width,height})
    const units=field('Ceramic mug units')
    await units.fill('50')
    await role('button','Order · $7.00')[press]()
    assert.equal((await state()).game.money,beforeBaking.money)
    assert.ok(await role('button','Order · $350.00').isVisible())
    await units.fill('1')
    await units.press('Enter')
  }
  await page.setViewportSize({width:320,height:568})
  // Reproduce the tap-through that used to buy a third shirt after a
  // two-unit purchase, or go straight into the shop from the editor.
  const doubleTap=async (name,delay=0)=>{
    const button=role('button',name)
    await button.scrollIntoViewIfNeeded()
    const b=await button.boundingBox()
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
    if(delay)await page.waitForTimeout(delay)
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
  }
  await click('Order T-shirt')
  await click('Increase T-shirt units')
  const before=(await state()).game.money
  await doubleTap('Order · $23.00',425)
  const order=(await state()).game
  assert.equal(order.money,before-23)
  assert.equal(order.products.find(p=>p.id==='shirt').stock,2)
  await page.getByText('2 delivered · $23.00 paid').waitFor()
  await role('button','Order again').press('Enter')
  assert.equal((await state()).game.money,order.money)
  await doubleTap('Order · $11.50')
  assert.equal((await state()).game.products.find(p=>p.id==='shirt').stock,3)
  await click('Design item')
  await check('shirt','.recipe-save button')
  await doubleTap('Add & order 1 · $6.50',425)
  assert.equal((await state()).stage,'menu')
  assert.equal((await state()).game.money,before-41)
  await role('button','Enter café').press('Enter')
  await click('Menu')
  await click('New recipe')
  await check('live','.recipe-save button')
  await page.keyboard.press('Escape')
  await page.locator('.mg-menu-pane').waitFor()
  assert.ok(validateGame((await state()).game))
  assert.deepEqual(errors,[])
  console.log('Verified recipe navigation, mobile actions, cash and packaging in '+widths.length+' viewport sizes')
}finally{
  await browser.close()
  await server.close()
}
