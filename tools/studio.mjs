// Run node --import tsx tools/studio.mjs. WEBGL=1 includes live spatial
// inspection, GPU synchronization and relocation of the shared shop canvas.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {createGame,validateGame} from '../src/sim/index.ts'

const live=!!process.env.WEBGL
const server=process.env.URL?null:await createServer({cacheDir:'node_modules/.vite-studio'+(live?'-webgl':'-fallback'),server:{port:0,watch:null,hmr:false,host:'127.0.0.1'}})
await server?.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage',live?'--enable-unsafe-swiftshader':'--disable-webgl']})
const page=await browser.newPage({viewport:{width:1400,height:856}})
const start=performance.now()
const time=(...s)=>console.log(Math.round((performance.now()-start)/1000),...s)
const errors=[]
page.setDefaultTimeout(live?160000:15000)
page.on('pageerror',e=>{time(e.message);errors.push(e.message.slice(0,220))})
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().slice(-100))})
page.on('console',m=>{if(live&&m.type()==='error')time(m.text().slice(0,190))})
const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
const click=name=>button(name).click()
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')))
const ready=async()=>{
  if(live)await page.locator('.view-canvas[data-ready="true"][data-state=ready]').waitFor()
  await page.evaluate(()=>document.fonts.ready)
}
const shot=async(name)=>{
  await ready()
  await page.waitForTimeout(400)
  await page.screenshot({path:'frames/studio-'+(live?'room-':'')+name+'.jpg',quality:94})
  time(name)
}
async function fit(){
  const bad=await page.evaluate(()=>{
    const issues=[]
    const camera=document.querySelector('.shot-select label')
    if(!camera||getComputedStyle(camera).color!=='rgb(255, 246, 227)')issues.push('Camera label lacks light-on-dark contrast')
    const hint=document.querySelector('.view-canvas[data-state=unavailable]~.finder-hint')
    if(hint&&(!hint.clientHeight||parseFloat(getComputedStyle(hint).fontSize)<10))issues.push('WebGL hint invisible')
    const compare=document.querySelector('.before-label')
    if(compare&&compare.getBoundingClientRect().top<document.querySelector('.drawing-tools').getBoundingClientRect().bottom)issues.push('Comparison label overlaps controls')
    for(const q of ['.drawing-pages','.drawing-book>footer','.drawing-tools','.shot-select','.floor-drawing','.floor-ideas','.floor-study','.study-diagram']){
      const e=document.querySelector(q)
      if(e&&e.scrollWidth>e.clientWidth+2)issues.push(q+' overflow by '+(e.scrollWidth-e.clientWidth))
    }
    for(const b of document.querySelectorAll('.drawing-book>footer button,.shot-select button,.drawing-tools button,.drawing-book nav button')){
      const r=b.getBoundingClientRect()
      if(r.left<-.5||r.right>innerWidth+.5)issues.push((b.textContent||b.title)+' outside viewport')
      if(!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))issues.push((b.getAttribute('aria-label')||b.textContent)+' overlapped')
      if(b.closest('nav'))for(const child of b.children){
        const q=child.getBoundingClientRect()
        if(q.top<r.top-.5||q.bottom>r.bottom+.5)issues.push(b.textContent+' extends past its tab')
      }
    }
    return issues
  })
  assert.deepEqual(bad,[])
}
try{
  mkdirSync('frames',{recursive:true})
  await page.addInitScript(({game,stage})=>{
    if(!localStorage.getItem('cafedays.state.v1'))localStorage.setItem('cafedays.state.v1',JSON.stringify({game,stage}))
  },{game:createGame(73),stage:live?'play':'menu'})
  await page.goto(process.env.URL??server.resolvedUrls.local[0])
  if(live)await page.waitForSelector('.viewport canvas.shown')
  time('start')
  await click('Design studio')
  await page.locator('.drawing-book').waitFor()
  await shot('library')
  await fit()
  await click('try a floor plan')
  const plans=page.locator('.floor-ideas')
  assert.equal(await plans.locator('.floor-study').count(),4)
  await click(/^Reading room/)
  await shot('reading')
  assert.equal(await page.getByLabel('Camera',{exact:true}).inputValue(),'floor')
  const activePlan=plans.locator('.floor-study[aria-pressed=true]')
  assert.match(await activePlan.innerText(),/15 seats · 10 by outlets/i)
  assert.match(await activePlan.innerText(),/252.50/)
  await fit()
  assert.deepEqual((await state()).game.decor.layout,createGame(73).decor.layout)
  if(!live){
    for(const [width,height] of [[320,640],[568,320]]){
      await page.setViewportSize({width,height})
      await plans.locator('button').first().scrollIntoViewIfNeeded()
      await shot('plans-'+width)
      await fit()
      await click(/^Family tables/)
      assert.match(await activePlan.innerText(),/18 seats/)
      await click('Undo')
      assert.match(await activePlan.innerText(),/Reading room/)
    }
    await page.setViewportSize({width:1400,height:856})
  }
  await click('Undo')
  assert.equal(await activePlan.count(),0)
  await click('Styles')
  await click(/The Mill/)
  await shot('mill')
  if(live){
    await fit()
    const lighting=page.getByLabel('Preview lighting')
    for(const mode of ['night','rain','morning']){
      await lighting.selectOption(mode)
      await page.locator('.view-canvas[data-state=ready][data-light='+mode+']').waitFor()
      await shot(mode)
      assert.equal((await state()).game.time,createGame(73).time)
    }
  }
  assert.equal((await state()).game.decor.design,undefined)
  await click('Room')
  await page.getByLabel('Floor',{exact:true}).selectOption('diamond')
  await page.getByRole('slider',{name:'Grout width'}).fill('8')
  await page.getByLabel('Field color hex code').fill('#F4E8D6')
  await shot('surfaces')
  const aisle=page.getByLabel('Center aisle',{exact:true})
  const camera=page.getByLabel('Camera',{exact:true})
  const runnerWidth=page.getByRole('slider',{name:'Aisle width'})
  assert.equal(await aisle.inputValue(),'mosaic')
  if(!live){
    await aisle.selectOption('none')
    assert.equal(await runnerWidth.count(),0)
    assert.equal(await page.getByLabel('Border color hex code').count(),0)
  }
  await aisle.selectOption('flatweave')
  await runnerWidth.fill('1320')
  await page.getByLabel('Runner color hex code').fill('#2B4839')
  await aisle.scrollIntoViewIfNeeded()
  assert.equal(await camera.inputValue(),'floor')
  await shot('runner')
  const windows=page.getByLabel('Window dressing',{exact:true})
  assert.equal(await windows.inputValue(),'etched')
  assert.equal(await page.getByRole('slider',{name:'Band height'}).count(),1)
  if(!live){
    await windows.selectOption('open')
    assert.equal(await page.getByLabel('Etch tint hex code').count(),0)
    assert.equal(await page.getByRole('slider',{name:'Band height'}).count(),0)
    await windows.selectOption('shutters')
    assert.equal(await page.getByLabel('Window fabric hex code').count(),0)
    await page.setViewportSize({width:320,height:640})
  }
  await windows.selectOption('linen')
  await page.getByRole('slider',{name:'Screen height'}).fill('590')
  await page.getByLabel('Window fabric hex code').fill('#FAEBDD')
  await windows.scrollIntoViewIfNeeded()
  assert.equal(await camera.inputValue(),'glazing')
  await shot('curtains')
  await fit()
  if(!live){
    await page.getByRole('slider',{name:'Window arch'}).fill('72')
    assert.equal(await camera.inputValue(),'window')
    await page.setViewportSize({width:1400,height:856})
  }
  if(!live){
    await click('Lights')
    const wall=page.getByLabel('Wall lights',{exact:true})
    await wall.selectOption('none')
    const level=page.getByRole('slider',{name:'Wall brightness'})
    assert.equal(await level.count(),0)
    await wall.selectOption('guard')
    await level.fill('105')
    assert.equal(await camera.inputValue(),'gallery')
    await wall.scrollIntoViewIfNeeded()
    await shot('sconces')
    await fit()
  }
  await click('Layout')
  await click(/^A4 ·/)
  const shade=page.getByLabel('Lamp shade',{exact:true})
  assert.equal(await shade.inputValue(),'schoolhouse')
  await click('Turn')
  assert.equal(await shade.count(),0)
  await click('Undo')
  await click(/^B4 ·/)
  assert.equal(await shade.count(),0)
  const fine=page.getByRole('slider',{name:'Furniture angle'})
  await fine.fill('32')
  await click('Square up')
  assert.equal(await fine.inputValue(),'0')
  await click('Undo')
  assert.equal(await fine.inputValue(),'32')
  await fine.scrollIntoViewIfNeeded()
  await shot('angle')
  await page.getByLabel('Table setting',{exact:true}).selectOption('lamp')
  await shade.selectOption('drum')
  await page.getByRole('slider',{name:'Warmth'}).fill('2500')
  const widthControl=page.getByRole('slider',{name:'Shade width'})
  await widthControl.fill('460')
  assert.equal(await widthControl.getAttribute('aria-valuetext'),'110 mm')
  await click('Turn')
  await page.getByLabel('Top shape',{exact:true}).selectOption('oval')
  const tableFinish=page.getByLabel('Top material',{exact:true})
  const topColor=page.getByLabel('Table color hex code',{exact:true})
  await tableFinish.selectOption('counter')
  assert.equal(await topColor.count(),0)
  await tableFinish.selectOption('marble')
  await topColor.fill('e2f7db')
  await page.getByLabel('Edge band',{exact:true}).selectOption('metal')
  await tableFinish.scrollIntoViewIfNeeded()
  await shot('surface')
  await page.getByRole('slider',{name:'Corner radius'}).fill('48')
  if(!live){
    const repeat=page.locator('.repeat-finish')
    await repeat.scrollIntoViewIfNeeded()
    await shot('repeat')
    await repeat.click()
    assert.ok(await repeat.isDisabled())
    await click(/^B3 ·/)
    assert.equal(await page.getByLabel('Top shape',{exact:true}).inputValue(),'oval')
    assert.equal(await tableFinish.inputValue(),'marble')
    assert.equal((await topColor.inputValue()).toLowerCase(),'#e2f7db')
    await click('Undo')
    assert.notEqual(await page.getByLabel('Top shape',{exact:true}).inputValue(),'oval')
    await click(/^B4 ·/)
  }
  await click('Move')
  await click(/^B2 ·/)
  await click('Undo')
  await click('Redo')
  await shot('piece')
  if(!live){
    for(const [width,height] of [[320,640],[568,320]]){
      await page.setViewportSize({width,height})
      await shade.scrollIntoViewIfNeeded()
      await shot('lamp-'+width)
      await fit()
      await shade.click({trial:true})
      await widthControl.click({trial:true})
      assert.equal(await shade.inputValue(),'drum')
    }
    await click('Compare original')
    for(const [width,height] of [[568,320],[667,375],[393,850],[360,720],[320,640],[768,1024],[844,390],[990,641],[1280,720]]){
      await page.setViewportSize({width,height})
      await shot(width)
      await fit()
    }
    await click('Compare original')
    await page.setViewportSize({width:1280,height:755})
  }
  if(!live){
    await click('Colors')
    for(const name of ['Ink','Paper'])await page.getByLabel(name+' hex code',{exact:true}).fill('#686868')
    const proof=page.locator('.print-proof')
    await proof.locator('figcaption').waitFor()
    assert.ok((await proof.innerText()).includes('Honey & Oak'))
    assert.equal(await page.getByLabel('Camera',{exact:true}).inputValue(),'tea')
    await proof.scrollIntoViewIfNeeded()
    await shot('proof')
    await click('Undo')
    await click('Undo')
  }
  await click('Review changes')
  await page.locator('.order-sheet').waitFor()
  await shot('estimate')
  if(!live){
    const included=page.locator('.included-finishes')
    assert.equal(await included.count(),1)
    await included.locator('summary').click()
    assert.match(await included.innerText(),/Flooring/)
    await included.locator('summary').click()
  }
  await click('Apply design')
  await page.locator('.drawing-book').waitFor({state:'detached'})
  const saved=await state()
  assert.ok(validateGame(saved.game))
  assert.equal(saved.game.decor.design.facing,'petal')
  assert.equal(saved.game.decor.design.floor,'diamond')
  assert.equal(saved.game.decor.design.tile,'#f4e8d6')
  assert.equal(saved.game.decor.design.joint,8)
  if(!live){
    assert.equal(saved.game.decor.design.sconce,'guard')
    assert.equal(saved.game.decor.design.wallLight,105)
  }
  assert.equal(saved.game.decor.design.aisle,'flatweave')
  assert.equal(saved.game.decor.design.aisleWidth,1320)
  assert.equal(saved.game.decor.design.aisleTint,'#2b4839')
  assert.equal(saved.game.decor.design.dressing,'linen')
  assert.equal(saved.game.decor.design.privacy,590)
  assert.equal(saved.game.decor.design.curtain,'#faebdd')
  assert.equal(saved.game.decor.layout[5],'bistro')
  assert.equal(saved.game.decor.pieces[5].turns,3)
  assert.equal(saved.game.decor.pieces[5].angle,32)
  assert.equal(saved.game.decor.pieces[5].corner,48)
  assert.equal(saved.game.decor.pieces[5].table,'oval')
  assert.equal(saved.game.decor.pieces[5].edging,'metal')
  assert.equal(saved.game.decor.pieces[5].tabletop,'marble')
  assert.equal(saved.game.decor.pieces[5].arrangement,'lamp')
  assert.equal(saved.game.decor.pieces[5].shade,'drum')
  assert.equal(saved.game.decor.pieces[5].diameter,460)
  assert.equal(saved.game.decor.pieces[5].bulb,2500)
  if(!live)await click('Enter café')
  else await page.waitForSelector('.viewport canvas.shown')
  await page.reload()
  await click('Design studio')
  await click(/Archive/)
  await page.keyboard.press('Escape')
  await click('Discard changes')
  assert.deepEqual((await state()).game.decor,saved.game.decor)
  assert.deepEqual(errors,[])
  time('Saved, restored, discarded, and kept original')
}catch(e){
  console.error(errors.slice(0,4))
  await page.screenshot({path:'frames/studio-error.jpg',quality:90})
  throw e
}finally{
  await browser.close();await server?.close()
}
