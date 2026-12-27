// Exercise the editor with the still cup. No room or 3D renderer required.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const sizes=[
  [568,320],[740,360],[812,375],[1120,521],[800,600],[1024,600],
  [320,568],[375,667],[390,844],[393,788],[420,741],[430,932],[1440,900],
]
const server=await createServer({
  cacheDir:'node_modules/.vite-logo',logLevel:'error',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
})
await server.listen()
const browser=await chromium.launch({
  executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-webgl'],
})
const path=process.env.FRAMES||'frames/logo-layout'
try{
  await mkdir(path,{recursive:true})
  const page=await browser.newPage({hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(8000)
  page.setDefaultNavigationTimeout(30000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('.identity')
  await page.evaluate(()=>document.fonts.ready)
  const button=name=>page.getByRole('button',{name,exact:true})
  const click=name=>button(name).click()
  const shop=page.locator('#shop')
  async function shot(name){
    await page.screenshot({path:path+'/'+name+'.jpg',quality:90})
  }
  async function inspect(mode){
    for(const [width,height] of sizes) {
      await page.setViewportSize({width,height})
      const bad=await page.locator('.identity').evaluate(el=>{
        const problems=[]
        if(el.scrollWidth>innerWidth+1||el.scrollTop>0)problems.push('scroll '+el.scrollTop)
        const heading=el.querySelector('.brand-form:not(.print-form) h1')
        if(heading&&innerHeight<=344&&innerWidth>innerHeight){
          const mast=document.querySelector('.wordmark').getBoundingClientRect()
          const next=el.querySelector('.engraved').getBoundingClientRect()
          if(heading.getBoundingClientRect().top-mast.bottom<6)problems.push('crowded title')
          if(innerHeight-next.bottom<8)problems.push('bottom action too close to edge')
        }
        for(const item of el.querySelectorAll('.brand-form button, .brand-form input, .pen-paper svg')) {
          const {left,right,top,bottom,width,height}=item.getBoundingClientRect()
          if(!width||!height)continue
          const hit=document.elementFromPoint((left+right)/2,(top+bottom)/2)
          const id=item.getAttribute('aria-label')||item.innerText||item.id
          if(bottom>innerHeight+.5||top<0||left<0||right>innerWidth+.5||!item.contains(hit))
            problems.push(id+' top='+top.toFixed(0)+' bottom='+bottom.toFixed(0))
          if(item.matches('input[type=text],#shop')&&item.scrollWidth>item.clientWidth+1)
            problems.push(id+' overflow '+(item.scrollWidth-item.clientWidth))
        }
        return problems
      })
      if(bad.length)errors.push(mode+' '+width+'x'+height+' '+bad.join(', '))
      if((bad.length||[568,393,1120].includes(width))&&process.env.SHOTS)await shot(mode+width+'x'+height)
    }
  }
  await shop.fill('\u200B\u200B')
  assert.ok(await button('Set up menu').isDisabled())
  await shop.fill('دست\u200Cساز')
  assert.ok(await button('Set up menu').isEnabled())
  await shop.fill('W'.repeat(22))
  await inspect('opening')
  await shop.fill('Été')
  await click('Customize logo')
  await inspect('emblems')
  await click('Initials')
  await click('Arch')
  await page.locator('#initials').fill('É')
  await inspect('initials')
  await click('Draw')
  await inspect('drawing')
  const pen=page.getByRole('application',{name:'Draw your emblem'})
  await pen.tap()
  // A discarded tab or reload should bring back even an unapproved sketch.
  await page.reload()
  await pen.waitFor()
  assert.equal(await pen.locator('path').count(),2)
  await click('Clear')
  await click('Initials')
  await click('Draw')
  await click('Back')
  assert.equal(await shop.inputValue(),'Été')
  await shop.fill('Spring')
  await page.reload()
  assert.equal(await shop.inputValue(),'Spring')
  await click('Resume logo')
  assert.equal(await button('Draw').getAttribute('aria-pressed'),'true')
  await click('Restore')
  assert.ok(await button('Use this logo').isEnabled())
  await page.keyboard.press('Escape')
  assert.equal(await shop.inputValue(),'Spring')
  await click('Resume logo')
  await page.keyboard.press('Control+z')
  assert.ok(await button('Use this logo').isDisabled())
  await pen.tap()
  await click('Clear')
  await page.keyboard.press('Meta+z')
  assert.ok(await button('Use this logo').isEnabled())
  for(const [width,height] of [[568,320],[393,788],[1120,521],[320,568]]){
    await page.setViewportSize({width,height})
    const enlarge=button('Expand drawing pad')
    await enlarge.tap()
    const dialog=page.getByRole('dialog',{name:'Drawing pad'})
    await dialog.waitFor()
    const rect=await pen.boundingBox()
    assert.ok(rect.width>=210&&rect.height>=210,width+'x'+height+' '+JSON.stringify(rect))
    const done=await button('Done').boundingBox()
    assert.ok(done.y+done.height<=height&&done.x+done.width<=width)
    await pen.tap()
    assert.equal(await pen.locator('path').count(),3)
    await page.keyboard.press('Control+z')
    assert.equal(await pen.locator('path').count(),2)
    if(process.env.SHOTS)await shot('expanded'+width+'x'+height)
    if(width===568)await page.keyboard.press('Escape')
    else await button('Done').tap()
    await enlarge.waitFor()
    assert.equal(await button('Draw').getAttribute('aria-pressed'),'true')
  }
  await pen.tap()
  await click('Back')
  await click('Set up menu')
  const readBrand=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cafedays.state.v1')).game.brand)
  assert.equal((await readBrand()).logo,'sun')
  await click('Back to identity')
  await click('Resume logo')
  assert.equal(await pen.locator('path').count(),3)
  await click('Use this logo')
  await click('Set up menu')
  assert.equal((await readBrand()).strokes.length,2)
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('cafedays.sketch.v1')),null)
  console.log(errors)
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
