// Run node --import tsx tools/logo-palette.mjs. WEBGL=1 captures the
// actual room. The lightweight pass also exercises touch, undo and reload.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createGame,validateGame} from '../src/sim/index.ts'
import {collections} from '../src/sim/design.ts'
import {logoPalette} from '../src/design/logoPalette.ts'

const live=!!process.env.WEBGL
const path=process.env.OUT||'frames/logo-palette'
mkdirSync(path,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.vite-design-ux-v5',server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
const page=await browser.newPage({viewport:{width:1260,height:760},hasTouch:true})
page.setDefaultTimeout(live?240000:30000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(-100))})
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=name=>button(name).click()
const tap=name=>button(name).tap()
const match=button('Match my logo')
const pressed=async value=>assert.equal(await match.getAttribute('aria-pressed'),String(value))
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game)
const ink='#7d3747'
const shop='Plum & Petal'
const hex=name=>page.getByLabel(name+' hex code',{exact:true})
async function snap(name){
  if(live)await page.locator('.view-canvas[data-ready=true][data-state=ready]').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(live?500:260)
  await page.screenshot({path:path+'/'+name+'.jpg',quality:95})
  console.log(name)
}
async function fit(width,height){
  await page.setViewportSize({width,height})
  await match.scrollIntoViewIfNeeded()
  const stats=await match.evaluate(b=>{
    const r=b.getBoundingClientRect()
    return {
      hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),
      touch:r.height>=44&&r.width>=44,
      overflow:[b,b.parentElement,...document.querySelectorAll('.study-list button')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.textContent),
    }
  })
  assert.deepEqual(stats,{hit:true,touch:true,overflow:[]})
  console.log(width,height,stats)
}
try{
  if(live){
    const game=createGame(73)
    Object.assign(game.brand,{name:shop,color:ink})
    await page.addInitScript(game=>localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage:'menu'})),game)
  }
  await page.goto(server.resolvedUrls.local[0])
  if(!live){
    await page.locator('#shop').fill(shop)
    await click('Brand color '+ink)
    await snap('01-brand')
    await click('Set up menu')
  }
  await click(/Matcha & tea/i)
  if(!live)await snap('02-menu')
  const initial=await state()
  assert.equal(initial.brand.color,ink)
  await click('Design studio')
  await pressed(false)
  await snap('03-styles')
  if(!live){
    for(const [width,height] of [[320,640],[568,320],[390,844]]){
      await fit(width,height)
      await tap('Match my logo')
      await pressed(true)
      await fit(width,height)
      await snap('04-match-'+width)
      await tap('Match my logo')
      await pressed(false)
      assert.ok(await button('Undo').isEnabled())
    }
    await snap('04-styles-phone')
  }
  await match.focus()
  await page.keyboard.press('Space')
  await pressed(true)
  await snap('04b-logo')
  if(!live){
    await page.keyboard.press('Control+z')
    await pressed(false)
    await page.keyboard.press('Control+Shift+z')
    await pressed(true)
    await tap('Colors')
    await snap('05-colors-phone')
    await fit(1260,760)
    await snap('06-colors')
    assert.equal(await hex('Machine').inputValue(),ink)
    await click('Styles')
    for(const name of Object.values(collections).map(x=>x.name)){
      await click(new RegExp('^'+name))
      await pressed(true)
    }
  }
  await click(/^The Mill/)
  await pressed(true)
  await snap('08-mill')
  if(!live){
    await click('Colors')
    await click('Match my logo')
    assert.equal(await hex('Machine').inputValue(),collections.mill.design.enamel)
    await hex('Machine').fill('#2a3b45')
    await click('Match my logo')
    assert.equal(await hex('Machine').inputValue(),ink)
    await click('Match my logo')
    assert.equal(await hex('Machine').inputValue(),'#2a3b45')
    await click('Match my logo')
    await hex('Ink').scrollIntoViewIfNeeded()
    await snap('07-ink')
    assert.equal(await hex('Ink').inputValue(),ink)
    await click('Furniture')
    await snap('09-seats')
    await click('Layout')
    await snap('10-floor')
    await click('Review changes')
    await snap('11-estimate')
    assert.deepEqual((await state()).decor,initial.decor)
    await click('Apply design')
    await button('Enter café').waitFor()
    await snap('12-menu')
    await page.reload()
    await button('Design studio').waitFor()
    const saved=await state()
    assert.ok(validateGame(saved))
    assert.equal(saved.money,initial.money)
    assert.deepEqual(saved.products,initial.products)
    assert.deepEqual(saved.decor.design,logoPalette(collections.mill.design,ink))
    assert.equal(await page.locator('.mg-board').evaluate(e=>getComputedStyle(e).color),'rgb(125, 55, 71)')
    await click('Design studio')
    await pressed(true)
    await click('Match my logo')
    await click('Colors')
    assert.equal(await hex('Ink').inputValue(),collections.mill.design.ink)
    await page.keyboard.press('Escape')
    await click('Discard changes')
    assert.deepEqual((await state()).decor,saved.decor)
  }
  assert.deepEqual(errors,[])
  console.log('PASS')
}finally{
  await browser.close()
  await server.close()
}
