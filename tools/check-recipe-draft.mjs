// node --import tsx tools/check-recipe-draft.mjs
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
import {key} from '../src/state.ts'
import {createGame,validateGame} from '../src/sim/index.ts'

const {FRAMES}=process.env
if(FRAMES)await mkdir(FRAMES,{recursive:true})
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-recipe-draft',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--disable-dev-shm-usage','--disable-webgl']})
try{
  await server.listen()
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const button=name=>page.getByRole('button',{name,exact:true}).last()
  const tap=name=>button(name).tap()
  const text=name=>page.getByRole('textbox',{name,exact:true})
  const choice=name=>page.getByRole('combobox',{name,exact:true})
  const game=createGame(42)
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key)
  const saved=()=>page.evaluate(()=>sessionStorage.getItem('cafedays.recipe.v1'))
  const shot=async name=>{
    if(FRAMES){
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:FRAMES+'/'+name+'.jpg',quality:94})
    }
  }
  await page.addInitScript(({key,game})=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({stage:'menu',game}))
    localStorage.setItem('cd.sound','off')
  },{key,game})
  await page.goto(server.resolvedUrls.local[0])
  await tap('New recipe')
  await tap('Matcha')
  await tap('Iced')
  await choice('Flavor').selectOption('berry')
  await text('Menu name').fill('Lilac Hill')
  await text('Menu price').fill('7.45')
  await text('Menu price').press('Enter')
  const special=page.getByRole('checkbox',{name:'Feature as a special'})
  await special.check()
  await page.reload()
  assert.equal(await text('Menu name').inputValue(),'Lilac Hill')
  assert.equal(await text('Menu price').inputValue(),'7.45')
  assert.equal(await choice('Flavor').inputValue(),'berry')
  assert.equal(await button('Iced').getAttribute('aria-pressed'),'true')
  assert.ok(await special.isChecked())
  assert.deepEqual((await read()).products,game.products)
  await shot('drink')
  await tap('Bakery')
  await tap('Keep editing')
  await tap('Add to menu')
  assert.equal(await saved(),null)
  await tap('Edit Lilac Hill')
  await text('Menu name').fill('Morning Mist')
  await page.reload()
  assert.equal(await text('Menu name').inputValue(),'Morning Mist')
  await tap('Save changes')
  await tap('Edit Morning Mist')
  await tap('Create variation')
  await choice('Flavor').selectOption('rose')
  await page.reload()
  assert.equal(await choice('Flavor').inputValue(),'rose')
  await page.keyboard.press('Escape')
  await tap('Discard')
  assert.equal(await saved(),null)
  await tap('Bakery')
  await tap('New bake')
  await text('Menu name').fill('Rose gardens')
  await page.reload()
  assert.equal(await text('Menu name').inputValue(),'Rose gardens')
  await shot('bakery')
  await tap('Merch')
  await tap('Discard')
  assert.equal(await saved(),null)
  await tap('Design item')
  await tap('Clay')
  await text('Menu name').fill('Camp cup')
  await page.reload()
  assert.equal(await text('Menu name').inputValue(),'Camp cup')
  assert.equal(await button('Clay').getAttribute('aria-pressed'),'true')
  await shot('merch')
  await tap('Add to menu')
  assert.equal(await saved(),null)
  const cafe=await read()
  assert.equal(cafe.money,game.money)
  assert.equal(cafe.products.length,game.products.length+2)
  assert.equal(cafe.products.at(-1).name,'Camp cup')
  assert.equal(cafe.products.at(-1).stock,0)
  assert.equal(cafe.products.at(-2).name,'Morning Mist')
  assert.equal(cafe.products.at(-2).special,true)
  assert.ok(validateGame(cafe))
  for(const [width,height] of [[320,568],[390,844],[667,375],[1312,810]]){
    await page.setViewportSize({width,height})
    for(const out of [false,true]){
      const only=out?'tote':''
      const labels=out?'sold':'empty'
      const products=game.products.map(p=>({...p,special:false,enabled:p.id===only}))
      const shop={...game,products}
      assert.ok(validateGame(shop))
      await page.evaluate(({key,shop})=>localStorage.setItem(key,JSON.stringify({stage:'menu',game:shop})),{key,shop})
      await page.reload()
      await page.getByText(out?'Every listing is sold out':'No items listed',{exact:true}).waitFor()
      await shot(labels+'-'+width)
      if(out)await tap('Merch')
      await tap('Ready items')
      await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='switch')
      assert.equal(await choice('Menu category').inputValue(),'ready')
      assert.equal(await page.getByRole('switch',{name:'Canvas tote on menu'}).count(),0)
      const listing=page.getByRole('switch',{name:'Espresso on menu'})
      await shot(labels+'-ready-'+width)
      const bounds=await listing.boundingBox()
      assert.ok(bounds.x>0&&bounds.x+bounds.width<=width&&bounds.y>0&&bounds.y+bounds.height<=height)
      await listing.tap()
      await button('Enter café').waitFor()
      assert.ok((await read()).products.find(p=>p.id==='espresso-hot').enabled)
      assert.equal((await read()).money,game.money)
    }
  }
  console.log('Recovered empty and sold-out boards at four sizes without purchases')
  assert.deepEqual(errors,[])
  console.log('Reloaded new, edited and copied drinks, bakes and merch without purchases or duplicate listings')
}finally{
  await browser.close()
  await server.close()
}
