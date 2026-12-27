// Run with node --import tsx tools/first-frame.mjs. Build the actual game with
// timing marks, then load a saved shop in Chromium. No assets are mocked.
import {chromium} from 'playwright'
import {build,preview} from 'vite'
import {join,resolve} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import {fresh,key} from '../src/state.ts'
import {openDay} from '../src/sim/index.ts'

const out=resolve(process.env.OUT||'frames/start')
const dist=join(out,'game')
mkdirSync(out,{recursive:true})
const profile=!!process.env.PROFILE
const marks={
  'World.tsx':[
    ['const world=async()=>{','mounted'],
    ['const {lens:l}=home','imports',true],
  ],
  'world/drawing/drive.ts':[
    ['l.select(stage)','selected'],
    ['if(refresh||moving)l.render','submit',true],
    ['swap=!!fence','drawn'],
  ],
  'world/venue.ts':[
    ['const lens=new Lens(canvas,quality)','context'],
    ['await ready()','assets'],
    ['const simpler=software?fast(stage.scene):null','materials'],
    ['if(software)stage.visibility=softwareVisibility(stage.staticRoot)','culling'],
  ],
  'world/room.ts':[
    ['const lighting=await lightReady','ibl'],
    ['const baking=applyAO','fixtures',true],
    ['const machine=place','street',true],
    ['const [decor,small','stations',true],
    ['steel=finish','models'],
    ['const cast=back','seating',true],
    ['setSun()\n const outside','visitors',true],
  ],
  'world/lens.ts':[
    ['if(visible&&shadow)castShadows(r,this.scene,this.camera,visible)','shadows'],
    ['visible.trim(this.camera,this.raw.width,this.raw.height)','trim'],
    ['this.projection()\n    this.pass(this.post','room',true],
    ['const live=this.actors.children.length','optics',true],
    ['if(present)this.present()','composite',true],
  ],
}
// Module workers use a separate Rollup graph and their own navigation
// clock. Record worker timings relative to the same page navigation.
function measure(){
  return {name:'first-frame',enforce:'pre',transform(src,id){
    const name=id.split('/src/')[1],table=marks[name]
    if(name==='world/drawing/worker.ts')return 'globalThis.__times={started:performance.now()}\n'+src
    if(!table)return
    for(const [pattern,label,before] of table){
      if(!src.includes(pattern))throw Error(name+' missing '+label)
      const mark='\nif(globalThis.__times)globalThis.__times.'+label+'??=performance.now()\n'
      // WebGLRenderer resets its draw counts at each render. Sample the
      // static scene before the first full-screen lens pass replaces them.
      const stats=profile&&label==='shadows'?`
if(globalThis.__times&&visible&&shadow)globalThis.__shadows??={
  triangles:r.info.render.triangles,calls:r.info.render.calls
}
`:profile&&label==='room'?`
if(globalThis.__times)globalThis.__room??={
  triangles:r.info.render.triangles,calls:r.info.render.calls,
  programs:r.info.programs.length,textures:r.info.memory.textures,
  geometries:r.info.memory.geometries
}
`:''
      src=src.replace(pattern,before?mark+stats+pattern:pattern+mark+stats)
    }
    return src
  }}
}
if(!process.env.SKIP_BUILD)await build({
  logLevel:'error',build:{outDir:dist,emptyOutDir:true},
  plugins:[measure()],worker:{format:'es',plugins:()=>[measure()]},
})
const server=await preview({build:{outDir:dist},preview:{host:'127.0.0.1',port:0},logLevel:'error'})
const launch={executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']}
const browser=await chromium.launch(launch)
const client=profile?await browser.newBrowserCDPSession():null
async function gpu(){
  if(client){
    const {processInfo}=await client.send('SystemInfo.getProcessInfo')
    return processInfo.find(p=>p.type==='GPU')
  }
}
const report=[]
try{
  const game=fresh(14).game
  if(process.env.OPEN)openDay(game)
  const page=await browser.newPage({viewport:{width:+process.env.W||960,height:+process.env.H||570}})
  const errors=[]
  page.on('requestfailed',r=>console.log('Failed',new URL(r.url()).pathname,r.failure()?.errorText))
  page.on('response',r=>{if(r.status()>=400)console.log('Failed',r.status(),new URL(r.url()).pathname)})
  page.setDefaultTimeout(180000)
  page.on('pageerror',e=>{console.warn(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='warning'||m.type()==='error')console.log(m.text().slice(0,168))})
  page.on('console',m=>{if(/Could not initialize world|shader error/i.test(m.text()))errors.push(m.text().slice(0,200))})
  await page.addInitScript(({key,game})=>{
    localStorage.setItem(key,JSON.stringify({game,stage:'play'}))
    localStorage.setItem('cd.sound','off')
    const times=window.__times={}
    const pauses=window.__pauses=[]
    let last=performance.now()
    const timer=setInterval(()=>{
      const now=performance.now()
      if(now-last>65)pauses.push([Math.round(last),Math.round(now-last)])
      last=now
      if(times.complete)clearInterval(timer)
    },20)
    const observer=new MutationObserver(()=>{
      if(!document.querySelector('.viewport canvas.shown'))return
      observer.disconnect()
      const canvas=document.querySelector('.viewport canvas.shown')
      window.__renderer=canvas.dataset.renderer
      if(window.__renderer==='worker'){
        requestAnimationFrame(()=>requestAnimationFrame(()=>{times.complete=performance.now()}))
        return
      }
      const gl=canvas.getContext('webgl2')
      const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
      function check(){
        if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return requestAnimationFrame(check)
        gl.deleteSync(fence)
        times.complete=performance.now()
      }
      requestAnimationFrame(check)
    })
    observer.observe(document,{subtree:true,attributes:true,attributeFilter:['class']})
  },{key,game})
  for(let i=0;i<(+process.env.REPEAT||2);i++){
    const before=await gpu()
    await page.goto(server.resolvedUrls.local[0]+(process.env.LOCAL?'?renderer=local':''),{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__times.complete||false)
    const after=await gpu()
    const row=await page.evaluate(()=>{
      const times=Object.fromEntries(Object.entries(window.__times).map(([name,n])=>[name,Math.round(n)]))
      const resources=performance.getEntriesByType('resource').map(r=>[new URL(r.name).pathname,Math.round(r.startTime),Math.round(r.responseEnd),r.transferSize,r.decodedBodySize])
      return {times,pauses:window.__pauses,resources,renderer:window.__renderer,room:window.__room,shadows:window.__shadows}
    })
    if(row.renderer==='worker'){
      const worker=page.workers().find(w=>/\/worker-/.test(w.url()))
      if(!worker)throw Error('Background renderer is missing')
      const timeOrigin=await page.evaluate(()=>performance.timeOrigin)
      const detail=await worker.evaluate(origin=>{
        const start=performance.timeOrigin-origin
        const times=Object.fromEntries(Object.entries(globalThis.__times||{}).map(([name,n])=>[name,Math.round(start+n)]))
        const resources=performance.getEntriesByType('resource').map(r=>[new URL(r.name).pathname,Math.round(r.startTime+start),Math.round(r.responseEnd+start),r.transferSize,r.decodedBodySize])
        return {times,resources,room:globalThis.__room,shadows:globalThis.__shadows}
      },timeOrigin)
      row.times={...detail.times,...row.times}
      row.resources.push(...detail.resources)
      row.room=detail.room
      row.shadows=detail.shadows
    }
    if(after&&(!before||before.id===after.id)){
      row.gpuCpuMs=Math.round(1000*(after.cpuTime-(before?.cpuTime??0)))
    }
    if(profile)console.log('Shadows',row.shadows,'Static room',row.room,'GPU-process CPU',row.gpuCpuMs,'ms')
    if(errors.length)throw Error(errors.join('\n'))
    report.push(row)
    writeFileSync(join(out,'timing.json'),JSON.stringify(report,null,1))
    console.log(row.renderer,JSON.stringify(row.times),Math.max(0,...row.pauses.map(p=>p[1])),'ms maximum input interval',row.resources.length,'transfers')
    if(process.env.STILLS){
      const shot=name=>page.screenshot(process.env.LOSSLESS?
        {path:join(out,name+'-'+i+'.png')}:{path:join(out,name+'-'+i+'.jpg'),quality:95})
      await shot('frame')
      await page.waitForTimeout(800)
      await shot('settled')
    }
  }
}finally{
  await browser.close()
  await server.close()
}
