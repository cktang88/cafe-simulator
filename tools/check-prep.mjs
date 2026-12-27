// W=390 H=844 node tools/check-prep.mjs matcha-iced
// SHOP=1 node tools/check-prep.mjs latte-hot espresso-hot
// SHOP=worker node tools/check-prep.mjs filter-hot
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {mkdir} from 'node:fs/promises'
import {createServer} from 'vite'

const enabled=!process.env.NO_GL
const viewport={width:+process.env.W||1280,height:+process.env.H||750}
const reduced=!!process.env.REDUCED
const directory=process.env.FRAMES||'frames/prep'
const items=process.argv.slice(2)
if(!items.length)items.push('latte-hot','matcha-iced','mug','cookie')
const server=await createServer({
  cacheDir:'node_modules/.vite-prep',logLevel:'warn',
  optimizeDeps:{include:['react','react/jsx-runtime','react-dom/client','lucide-react','three']},
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false},
})
await server.listen()
const browser=await chromium.launch({
  executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox',enabled?'--enable-unsafe-swiftshader':'--disable-webgl','--disable-dev-shm-usage'],
})
try{
  await mkdir(directory,{recursive:true})
  const page=await browser.newPage({viewport})
  page.setDefaultTimeout(90000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  const query=new URLSearchParams()
  if(process.env.SHOP){
    query.set('shop','1')
    // Only the in-page renderer can lend its canvas to manual prep.
    if(process.env.SHOP!=='worker')query.set('renderer','local')
  }
  const url=server.resolvedUrls.local[0]+'tools/check-prep.html?'+query
  await page.goto(url)
  await page.waitForFunction(()=>typeof window.screenRecipe==='function')
  await page.waitForLoadState('networkidle')
  if(process.env.SHOP){
    await page.waitForSelector('.viewport canvas.shown')
    await page.locator('.viewport canvas').evaluate(el=>{window.shared=el})
  }
  for(const id of items){
    let start=Date.now()
    await page.evaluate(([id,r,toGo])=>window.screenRecipe(id,r,toGo),[id,reduced,!!process.env.TO_GO])
    await page.waitForSelector('.hands')
    for(let i=0;i<4;i++){
      await page.waitForSelector('.hands:not(.loading)')
      const info=await page.evaluate(()=>({
        label:document.querySelector('.technique h2').innerText,
        canvas:document.querySelector('.manual-scene canvas')?.width,
        borrowed:window.shared&&window.shared===document.querySelector('.manual-scene canvas'),
        overflow:[...document.querySelectorAll('.hands-header,.prep-ticket,.technique,.prep-action,.prep-gauge,.prep-operation,.prep-stages,.hands')]
          .filter(el=>{
            const {left,top,right,bottom}=el.getBoundingClientRect()
            return left<-.5||top<-.5||right>innerWidth+.5||bottom>innerHeight+.5
          }).map(el=>el.className),
      }))
      console.log(id,i,Date.now()-start+'ms',info)
      await page.waitForTimeout(enabled?780:120)
      // The physical dial uses the input clock, even in a still preview.
      const meters=await page.evaluate(()=>[
        document.querySelector('.prep-readout span:last-child')?.textContent,
        document.querySelector('.technique-label output').textContent,
      ])
      if(meters[0])assert.equal(meters[0],meters[1])
      await page.screenshot({path:directory+'/'+id+'-'+viewport.width+'-'+i+'.jpg',quality:94})
      assert.deepEqual(info.overflow,[])
      if(enabled)assert(info.canvas)
      if(process.env.SHOP)assert.equal(info.borrowed,process.env.SHOP!=='worker')
      if(process.env.SKIP){
        await page.getByRole('button',{name:'Use quick prep'}).click()
        break
      }
      const gauge=page.locator('.prep-gauge')
      const action=page.locator('.prep-action')
      assert((await action.innerText()).includes('Tap in the green'))
      if(i%3===0)await gauge.locator('.range-track').click()
      else if(i%3===1)await action.click()
      else await page.keyboard.press('Space')
      assert(await gauge.isDisabled())
      assert(await action.isDisabled())
      await page.waitForFunction(n=>document.querySelector('#result')||
        document.querySelector('.prep-stages')?.getAttribute('aria-label')?.startsWith('Step '+n+' of '),i+2)
      if(await page.locator('#result').count())break
      start=Date.now()
    }
    const score=Number(await page.locator('#result').textContent())
    if(process.env.SKIP)assert.equal(score,-1)
    else assert(score>=0&&score<=1)
    if(process.env.SHOP)assert(await page.evaluate(()=>window.shared===document.querySelector('.viewport canvas')))
    assert.deepEqual(errors,[])
  }
}finally{
  await browser.close()
  await server.close()
}
