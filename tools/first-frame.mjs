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
    ['const lighting=await light(l.scene,back,softwareShaders)','ibl'],
    ['const baking=applyAO','fixtures',true],
    ['const machine=place','street',true],
    ['const [decor,small','stations',true],
    ['steel=finish','models'],
    ['const cast=back','seating',true],
    ['setSun()\n const outside','visitors',true],
  ],
  'world/lens.ts':[
    ['if(visible&&shadow)castShadows(r,this.scene,this.camera)','shadows'],
    ['visible.trim(this.camera,this.raw.width,this.raw.height)','trim'],
    ['const c=this.camera\n    this.config.eye','room',true],
    ['const live=this.actors.children.length','optics',true],
  ],
}
if(!process.env.SKIP_BUILD)await build({
  logLevel:'error',build:{outDir:dist,emptyOutDir:true},
  plugins:[{name:'first-frame',enforce:'pre',transform(src,id){
    const name=id.split('/src/')[1],table=marks[name]
    if(!table)return
    for(const [pattern,label,before] of table){
      if(!src.includes(pattern))throw Error(name+' missing '+label)
      const mark='\nwindow.__times.'+label+'??=performance.now()\n'
      src=src.replace(pattern,before?mark+pattern:pattern+mark)
    }
    return src
  }}],
})
const server=await preview({build:{outDir:dist},preview:{host:'127.0.0.1',port:0},logLevel:'error'})
const launch={executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']}
const browser=await chromium.launch(launch)
const report=[]
try{
  const game=fresh(14).game
  if(process.env.OPEN)openDay(game)
  const page=await browser.newPage({viewport:{width:+process.env.W||960,height:+process.env.H||570}})
  const errors=[]
  page.setDefaultTimeout(180000)
  page.on('pageerror',e=>errors.push(e.message))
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
      const gl=document.querySelector('.viewport canvas.shown').getContext('webgl2')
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
    await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.__times.complete||false)
    const row=await page.evaluate(()=>{
      const times=Object.fromEntries(Object.entries(window.__times).map(([name,n])=>[name,Math.round(n)]))
      const resources=performance.getEntriesByType('resource').map(r=>[new URL(r.name).pathname,Math.round(r.startTime),Math.round(r.responseEnd),r.transferSize,r.decodedBodySize])
      return {times,pauses:window.__pauses,resources}
    })
    if(errors.length)throw Error(errors.join('\n'))
    report.push(row)
    writeFileSync(join(out,'timing.json'),JSON.stringify(report,null,1))
    console.log(JSON.stringify(row.times),Math.max(0,...row.pauses.map(p=>p[1])),'ms maximum input interval',row.resources.length,'transfers')
    if(process.env.STILLS)await page.screenshot({path:join(out,'frame-'+i+'.jpg'),quality:95})
  }
}finally{
  await browser.close()
  await server.close()
}
