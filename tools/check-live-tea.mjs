// Render simultaneous real bar bookings at their absolute clock times.
// OUT=frames/drinks node tools/check-live-tea.mjs
// LEVEL=2 CONDITION=25 node tools/check-live-tea.mjs bar side close dials
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const folder=process.env.OUT||'frames/drinks'
await mkdir(folder,{recursive:true})
const server=await createServer({cacheDir:'node_modules/.vite-live-tea',logLevel:'warn',
  server:{port:0,host:'127.0.0.1',watch:null,hmr:false}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
  const page=await browser.newPage({viewport:{width:+process.env.W||928,height:+process.env.H||532}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,850))})
  await page.route('**/tea',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><link rel="icon" href="/bean.svg"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'tea')
  await page.evaluate(async({fast,level,condition,hour})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {room,aim}=await import('/src/world/room.ts')
    const {teaX,teaY,teaZ,barX,barY}=await import('/src/world/shop.ts')
    const {createGame,openDay}=await import('/src/sim/index.ts')
    const {barPlan}=await import('/src/sim/barFlow.ts')
    const g=createGame(1)
    g.equipment.prep.level=level
    g.equipment.espresso.level=level
    g.equipment.espresso.condition=condition
    openDay(g)
    const ticket=g.orders[0],start=g.time
    g.orders=[]
    const lens=new Lens(document.querySelector('canvas'))
    const {renderer,camera,config}=lens
    const cafe=await room(lens,g,'tea',fast)
    if(hour!==null)cafe.setSun(hour)
    await ready()
    const optimized=fast?(await import('/src/world/fast.ts')).fast(lens.scene):null
    const gl=renderer.getContext()
    const closeups=['close','drops','finish']
    const barNames=['bar','side','dials','idle','clear','bar-finish','milk',...closeups]
    const coffees=Array(level+1).fill('latte-hot')
    let last=''
    window.draw=(mode)=>{
      g.time=start
      g.orders=[]
      const bar=barNames.includes(mode)
      const recipes={
        rush:['black-tea-hot','matcha-hot','filter-hot'],
        taps:['green-tea-hot','lemonade-iced'],
        ice:['lemonade-iced','lemonade-iced'],
        steep:['herbal-tea-hot','green-tea-hot','black-tea-hot','green-tea-hot','herbal-tea-hot'],
        blend:['smoothie-iced'],filter:['filter-hot'],whisk:['matcha-hot'],
      }
      const people=['player','jo','sam']
      const offset={rush:.34,ice:.478,taps:.11,steep:1.12,blend:.48,filter:1.23,whisk:.16}[mode]
      const batch=bar?(mode==='idle'||mode==='clear'?[]:coffees):recipes[mode]
      for(const [i,id] of batch.entries()){
        const o=structuredClone(ticket)
        o.status='making'
        o.id=mode+i
        o.assigned=people[i%3]
        o.takeaway=bar&&i!==(level?1:0)
        o.items=[{...o.items[0],productId:id,qty:1,modifier:''}]
        o.modifier=mode==='ice'&&i?'Light ice':''
        o.bar=barPlan(g,o,o.assigned,5).bar
        g.orders.push(o)
      }
      // Catch the overlap between the last group's initial beads and
      // the first pump cutting out, including on a three-group bar.
      const shots=bar?g.orders.map(o=>o.bar.find(job=>job.tool==='group')):[]
      const simultaneous=shots.length?(shots.at(-1).from+shots[0].to)*.5:start
      g.time=bar?(mode==='milk'?start+1.14:mode==='bar-finish'?start+.676:simultaneous):start+offset
      if(mode==='drops'||mode==='finish'){
        const shot=shots[level===2?1:0]
        g.time=shot.from+(shot.to-shot.from)*(mode==='drops'?.021:.985)
      }
      cafe.animate(.04,false)
      const live=lens.actors.getObjectByName(bar?'Running coffee bar':'Running drink station')
      const tools=live.children.filter(c=>c.visible).map(c=>c.name)
      if(!tools.length&&batch.length)throw Error(mode+' did not start')
      if(mode==='bar'){
        const flow=live.getObjectByName('Backplate reflections').material.uniforms.flow.value
        if(shots.some(job=>flow.getComponent(job.lane)<=0))throw Error('Missed overlapping shots')
      }
      if(bar){
        aim(lens,'bar')
        if(closeups.includes(mode)||mode==='side'||mode==='dials'){
          const side=mode==='side',dial=mode==='dials'
          camera.position.set(barX+(side?.392:dial?.054:.022),barY+(side?.33:dial?.45:.257),side?.67:dial?.643:.712)
          camera.lookAt(barX,barY+(dial?.369:.182),.107)
          camera.fov=dial?24:side?34:29
          config.focus.value=dial?.476:side?.672:.575
          config.aperture.value=1.72
          camera.updateProjectionMatrix()
        }
      }else{
        aim(lens,'tea')
        const center={ice:[-.143,.085,.092],blend:[.961,.259,-.082],filter:[.18,.141,.095],whisk:[0,.064,.274]}[mode]
        const [x,y,z]=center??[0,.124,.075]
        camera.position.set(teaX-x-(center?.124:.061),teaY+y+(center?.235:.414),teaZ-z-(center?.49:.748))
        camera.lookAt(teaX-x,teaY+y,teaZ-z)
        camera.fov=center?mode==='whisk'?24:mode==='blend'?61:38:42
        config.focus.value=center?.52:.795
        config.aperture.value=1.36
        camera.updateProjectionMatrix()
      }
      const angle=bar?(closeups.includes(mode)?'close':['side','dials'].includes(mode)?mode:'bar'):['rush','taps','steep'].includes(mode)?'wide':mode
      const refresh=angle!==last
      lens.render(refresh,refresh)
      last=angle
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL station capture failed')
      return {tools,data:renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1]}
    }
    window.quit=()=>{cafe.dispose();optimized?.dispose();lens.dispose()}
  },{fast:!!process.env.FAST,level:+(process.env.LEVEL??2),condition:+(process.env.CONDITION??100),
      hour:process.env.HOUR?+process.env.HOUR:null})
  const modes=process.argv.slice(2)
  let idle
  for(const mode of modes.length?modes:['rush','taps','steep','filter','whisk','blend','ice']){
    const {tools,data}=await page.evaluate(mode=>window.draw(mode),mode)
    if(mode==='idle')idle=data
    if(mode==='clear'&&idle)assert.equal(data===idle,true,'A cup or its reflection survived handoff')
    await writeFile(folder+'/'+mode+'.jpg',Buffer.from(data,'base64'))
    console.log(mode,tools.join(' '))
  }
  await page.evaluate(()=>window.quit())
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
