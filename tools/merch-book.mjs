// node --import tsx tools/merch-book.mjs. Set WEBGL=1 to also check
// that an edited mockup reaches the live Three.js turntable.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createGame,validateGame} from '../src/sim/index.ts'

const server=await createServer({cacheDir:'node_modules/.vite-merch-book',server:{port:0,host:'127.0.0.1',watch:null,hmr:false},logLevel:'error'})
const out=process.env.FRAMES??'frames/merch-book'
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
  page.setDefaultTimeout(45000)
  page.on('pageerror',e=>errors.push(e.message))
  const game=createGame(42)
  await page.addInitScript(game=>{
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'menu'}))
  },game)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('.mg-menu-pane').waitFor()
  await click('Merch')
  await click('Design item')
  await role('combobox','Style').selectOption('shirt')
  await role('textbox','Menu name').fill('Night market tee')
  await click('Ink')
  await click('Label')
  await click('Bold')
  await click('Paper')
  const printed=async()=>{
    for(const option of ['Label','Bold','Paper'])assert.equal(await role('button',option).getAttribute('aria-pressed'),'true')
    if(process.env.WEBGL)await page.locator('.turntable.loaded').waitFor()
  }
  async function check(name){
    for(const [width,height] of [[1312,780],[960,640],[700,680],[667,375],[568,320],[390,844],[320,568]]){
      await page.setViewportSize({width,height})
      await page.evaluate(()=>document.fonts.ready)
      if(name==='stock')await page.locator('.mg').evaluate(el=>el.scrollTop=0)
      const issues=await page.evaluate(()=>{
        const list=[]
        for(const el of document.querySelectorAll('.desk,.mg,.recipe-page,.recipe-save,.mg-design,.mg-menu-row,.mg-production,.recipe-costs,.mg-choices,.merch-print,.print-line,.merch-wall')){
          if(el.clientWidth&&el.scrollWidth>el.clientWidth+1)list.push([el.className,el.scrollWidth-el.clientWidth])
        }
        return list
      })
      await page.screenshot({path:out+'/'+name+'-'+width+'.jpg',quality:95})
      assert.deepEqual(issues,[],name+' '+width+' '+JSON.stringify(issues))
    }
  }
  await printed()
  await page.reload()
  await printed()
  await check('editor')
  await role('button','Add & order 1 · $11.50').tap()
  const after=await state(),product=after.products.at(-1)
  assert.equal(product.name,'Night market tee')
  assert.equal(product.base,'shirt')
  assert.equal(product.color,'#263a41')
  assert.deepEqual(product.edition,{style:'label',ink:'#fff3da',size:'large',motif:'line',lettering:'serif'})
  assert.equal(product.stock,1)
  assert.equal(after.money,game.money-11.5)
  assert(validateGame(after))
  await click('Edit Night market tee')
  await page.getByText(/This print run is committed/).waitFor()
  assert.equal(await page.locator('.merch-print').count(),0)
  await click('Create variation')
  await role('textbox','Menu name').fill('Night market tee II')
  await printed()
  await click('Classic')
  await click('House ink')
  await click('Logo')
  await click('Add to menu')
  assert.equal((await state()).products.at(-1).edition,undefined)
  await click('Edit Night market tee II')
  await click('Name')
  await click('Room accent')
  await click('Small')
  await click('Save changes')
  assert.deepEqual((await state()).products.at(-1).edition,{style:'letters',ink:'#af5634',size:'small',lettering:'serif'})
  assert.deepEqual((await state()).products.find(p=>p.id===product.id),product)
  await click('Order Night market tee')
  await click('Spotlight Night market tee')
  assert.equal((await state()).products.find(p=>p.id===product.id).spotlight,true)
  assert.equal(await page.locator('.wall-stock strong').textContent(),'1 on display')
  await check('stock')
  await click('Order Ceramic mug')
  await click('Spotlight Ceramic mug')
  await click('Order · $7.00')
  const updated=await state()
  assert.equal(updated.products.find(p=>p.id===product.id).spotlight,undefined)
  assert.equal(updated.products.find(p=>p.id==='mug').spotlight,true)
  assert.equal(await page.locator('.wall-stock strong').textContent(),'4 on display · 1 in back')
  assert.equal(updated.money,after.money-7)
  assert.equal(updated.products.filter(p=>p.special).length,1)
  await role('switch','Ceramic mug on menu').click()
  assert.equal((await state()).products.find(p=>p.id==='mug').spotlight,undefined)
  assert.equal(await page.locator('.merch-wall').count(),0)
  assert.ok(validateGame(await state()))
  assert.deepEqual(errors,[])
  console.log('Print, locked runs, variations, shelf position, back stock and purchases passed at seven screen sizes')
}finally{
  await browser?.close()
  await server.close()
}
