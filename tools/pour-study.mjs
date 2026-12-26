// With npm run dev running, study the same 3D steps as the manual station.
// OUT=frames/pours node tools/pour-study.mjs latte-hot:heart matcha-hot:rosetta
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {URL='http://localhost:5173/',OUT='frames/pours',W=960,H=625,CHROME,NATIVE,PHASES}=process.env
const viewport={width:+W,height:+H}
const browser=await chromium.launch({executablePath:CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage',
]})
try{
  await mkdir(OUT,{recursive:true})
  const errors=[]
  const page=await browser.newPage({viewport})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text().slice(0,2000))})
  await page.route('**/pour-study',r=>r.fulfill({contentType:'text/html',body:'<link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  // Exercise the full material path on GPU-less CI, including both shader
  // hooks. This does not turn SwiftShader into a hardware benchmark.
  if(NATIVE)await page.addInitScript(()=>{
    const proto=WebGL2RenderingContext.prototype
    const get=proto.getExtension
    proto.getExtension=function(name){return name==='WEBGL_debug_renderer_info'?null:get.apply(this,arguments)}
  })
  await page.goto(URL+'pour-study')
  await page.evaluate(async()=>{
    const {prepViewport}=await import('/src/world/prepViewport.ts')
    const {prepStep}=await import('/src/world/prepSteps.ts')
    const {motion}=await import('/src/world/prepStage.ts')
    const {preparation}=await import('/src/sim/preparation.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const g=createGame()
    const c=document.querySelector('canvas')
    const v=prepViewport(c,true,g.decor)
    const f={width:innerWidth,height:innerHeight,x:20,y:innerHeight*.128,w:innerWidth-40,h:innerHeight*.553}
    const wait=async()=>{
      const until=performance.now()+30000
      while(!v.ready()){
        if(performance.now()>until)throw Error('Frame timed out')
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
    }
    window.prep=async key=>{
      const [id,pattern,stage,orderType]=key.split(':')
      const source=g.products.find(p=>p.id===id)
      const p=pattern?{...source,pour:pattern}:source
      const order={takeaway:orderType==='go',modifier:orderType==='light'?'Light ice':''}
      const steps=preparation(p,order)
      const step=steps.at(stage?+stage:-1)
      const s=await prepStep({product:p,order,brand:g.brand,detail:!v.software},step)
      await v.stage(s)
      v.frame(f,motion(0,0,0))
      await wait()
      return [step.label,v.software?'fast':'full']
    }
    window.capture=async progress=>{
      const sample=motion(progress*2.1,Math.min(progress,.51),Math.max(0,(progress-.51)*4))
      if(!v.draw(sample))throw Error('Missed pose')
      await wait()
      return c.toDataURL('image/png')
    }
    window.done=()=>v.dispose()
  })
  const items=process.argv.length>2?process.argv.slice(2):['latte-hot','matcha-hot','matcha-iced::-2']
  for(const key of items){
    const type=await page.evaluate(id=>window.prep(id),key)
    console.log(key,...type)
    assert.deepEqual(errors,[])
    for(const phase of PHASES?.split(',').map(Number)??[.075,.21,.375,.51,.61,.76]){
      const frame=await page.evaluate(value=>window.capture(value),phase)
      await writeFile(OUT+'/'+key.replaceAll(':','-')+'-'+String(Math.round(phase*1000)).padStart(3,'0')+'.png',Buffer.from(frame.split(',')[1],'base64'))
    }
    assert.deepEqual(errors,[])
  }
  await page.evaluate(()=>window.done())
}finally{await browser.close()}
