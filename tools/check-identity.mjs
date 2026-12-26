import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const server=await createServer({
  cacheDir:'node_modules/.vite-identity',logLevel:'warn',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
})
await server.listen()
const path=process.env.FRAMES||'frames/identity'
const browser=await chromium.launch({
  executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage',process.env.NO_GL?'--disable-webgl':'--enable-unsafe-swiftshader'],
})
const errors=[]
const site=server.resolvedUrls.local[0]
try{
  await mkdir(path,{recursive:true})
  const page=await browser.newPage({viewport:{width:1180,height:920},hasTouch:true,reducedMotion:'reduce'})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(site+'tools/imprints.html')
  await page.locator('canvas').last().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const rows=await page.locator('main > svg, main > canvas').evaluateAll(els=>els.map(e=>{
    const {x,y,width,height}=e.getBoundingClientRect()
    return {left:Math.round(x),top:Math.round(y),width,height}
  }))
  const shot=await page.screenshot({path:path+'/proof.png',fullPage:true})
  assert.equal(rows.length,66)
  // The inner arch and the acute accent need a band of bare paper between them.
  const clear=await page.locator('canvas[aria-label="Été arch"]').evaluate(canvas=>{
    const c=canvas.getContext('2d')
    const ink=(y,h)=>c.getImageData(78,y,22,h).data.some((v,i)=>i%4===3&&v>0)
    return ink(11,10)&&!ink(24,4)&&ink(30,18)
  })
  assert.ok(clear,'The accent touches the arch')
  let worst=0
  for(let i=0;i<rows.length;i+=2) {
    const pixels=await Promise.all(rows.slice(i,i+2).map(r=>sharp(shot).extract(r).raw().toBuffer()))
    const diff=pixels[0].reduce((sum,v,j)=>sum+Math.abs(v-pixels[1][j]),0)/pixels[0].length
    worst=Math.max(worst,diff)
    if(diff>1.5)console.warn('pair',i/2,diff)
  }
  console.log('Worst mean channel error',worst)
  assert.ok(worst<2)
  // Simulate a slow chunk on first launch. The counter should already carry
  // the owner's chosen name before a WebGL renderer can be constructed.
  let loadCup
  const gate=new Promise(done=>{loadCup=done})
  await page.route('**/src/world/displayCup.ts*',async route=>{
    await gate
    await route.continue()
  },{times:1})
  await page.goto(site,{waitUntil:'domcontentloaded'})
  const shop=page.locator('#shop')
  const original=await shop.inputValue()
  await shop.fill('Milk Glass')
  await page.getByRole('img',{name:'Milk Glass emblem'}).waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:path+'/cold.jpg',quality:95})
  await page.getByRole('button',{name:'Undo'}).click()
  assert.equal(await shop.inputValue(),original)
  loadCup()
  await page.locator(process.env.NO_GL?'.fallback-stamp':'.hero-world canvas.shown').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const button=name=>page.getByRole('button',{name,exact:true})
  const click=name=>button(name).click()
  const name=page.getByLabel('Café name',{exact:true})
  const custom=page.getByLabel('Custom color',{exact:true})
  const initial=page.getByLabel('One to three letters')
  const pen=page.getByRole('application',{name:'Draw your emblem'})
  const outliers=[]
  async function snap(id,width,height){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(250)
    await page.screenshot({path:path+'/'+id+'.jpg',quality:95})
    const state=await page.locator('.identity').evaluate(el=>{
      const hint=el.querySelector('.cup-hint')
      if(hint?.clientWidth&&Number(getComputedStyle(hint).opacity)>0){
        const h=hint.getBoundingClientRect()
        for(const control of el.querySelectorAll('.brand-form button,.brand-form input')){
          const b=control.getBoundingClientRect()
          if(b.top<h.bottom&&b.left<h.right&&b.right>h.left&&b.bottom>h.top)
            throw Error('Cup hint overlaps '+control.innerText)
        }
      }
      const action=el.querySelector('.engraved').getBoundingClientRect()
      return [el.scrollWidth-el.clientWidth,el.scrollTop,action.bottom-innerHeight]
    })
    if(Math.max(...state)>1)outliers.push({id,state})
  }
  await snap('desk',1440,900)
  const suggestions=[await name.inputValue()]
  for(let i=0;i<8;i++){
    await click('Generate another name')
    suggestions.push(await name.inputValue())
  }
  assert.equal(new Set(suggestions).size,suggestions.length)
  await click('Undo')
  assert.equal(await name.inputValue(),suggestions.at(-2))
  await name.fill('Wild Thyme')
  await click('wheat logo')
  await click('Brand color #9c4529')
  await snap('phone',390,844)
  await snap('small',320,568)
  await snap('landscape',740,360)
  await snap('laptop',1280,720)
  await click('Customize logo')
  await snap('options',1440,900)
  await click('Wordmark')
  await click('Initials')
  assert.equal(await initial.getAttribute('placeholder'),'WT')
  await initial.fill('a-éñ0o')
  assert.equal(await initial.inputValue(),'AÉÑ')
  await initial.press('Escape')
  await click('Resume logo')
  assert.equal(await button('Wordmark').getAttribute('aria-pressed'),'true')
  assert.equal(await initial.inputValue(),'AÉÑ')
  await initial.fill('WÉ')
  await snap('letters',1440,900)
  await click('Use this logo')
  await click('Undo')
  assert.equal(await button('wheat logo').getAttribute('aria-pressed'),'true')
  await click('Customize logo')
  await click('Arch')
  await click('Draw')
  assert.ok(await button('Use this logo').isDisabled())
  await pen.focus()
  for(const key of ['Space','ArrowDown','ArrowRight','Space'])await page.keyboard.press(key)
  assert.ok(await button('Use this logo').isEnabled())
  await click('Clear')
  assert.ok(await button('Use this logo').isDisabled())
  await click('Restore')
  await click('Undo')
  assert.ok(await button('Use this logo').isDisabled())
  await pen.tap()
  assert.ok(await button('Use this logo').isEnabled())
  await click('Undo')
  const box=await pen.boundingBox()
  const [x,y,d]=[box.x,box.y,box.width]
  await page.mouse.move(x+d*.5,y+d*.8)
  await page.mouse.down()
  for(const [i,j] of [[15,50],[10,40],[14,22],[31,18],[50,35],[70,18],[88,20],[91,42],[82,56],[50,80]])
    await page.mouse.move(x+d*i/100,y+d*j/100,{steps:4})
  await page.mouse.up()
  await snap('drawing',1440,900)
  await snap('tablet-drawing',820,1180)
  await snap('small-drawing',320,568)
  await snap('phone-drawing',390,844)
  await click('Use this logo')
  await custom.fill('#ffe7a8')
  await snap('pale',390,844)
  await click('Customize logo')
  await snap('pale-drawing',390,844)
  await click('Back')
  if(!process.env.NO_GL){
    const cup=page.locator('.hero-world canvas')
    const pixels=async()=>{
      const box=await cup.boundingBox()
      const png=await page.screenshot({clip:{x:box.x+40,y:box.y+150,width:110,height:90}})
      return sharp(png).raw().toBuffer()
    }
    await page.waitForTimeout(160)
    const front=await pixels()
    await cup.focus()
    await cup.press('ArrowLeft')
    await cup.press('ArrowLeft')
    await page.waitForFunction(()=>document.querySelector('canvas.shown.turned'))
    await page.waitForTimeout(500)
    const angled=await pixels()
    const difference=data=>front.reduce((sum,value,i)=>sum+Math.abs(value-data[i]),0)/front.length
    assert.ok(difference(angled)>1)
    await cup.press('Home')
    await page.waitForTimeout(950)
    assert.ok(difference(await pixels())<difference(angled))
  }
  await click('Set up menu')
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game.brand)
  assert.equal(saved.name,'Wild Thyme')
  assert.equal(saved.logo,'drawing')
  assert.equal(saved.layout,'arch')
  assert.equal(saved.color,'#ffe7a8')
  assert.equal(saved.strokes.length,1)
  assert.ok(saved.strokes[0].length>16)
  await click('Back to identity')
  await page.reload()
  await click('Customize logo')
  assert.equal(await button('Arch').getAttribute('aria-pressed'),'true')
  assert.equal(await button('Draw').getAttribute('aria-pressed'),'true')
  assert.equal(await pen.locator('path').count(),2)
  assert.deepEqual(outliers,[])
  console.log('Printed all layouts, tested mouse, keyboard and touch, and reloaded the hand-drawn logo')
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
