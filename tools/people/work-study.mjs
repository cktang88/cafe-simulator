// One work bench, a single Rocketbox employee and an actual scheduled task.
// OUT=frames/work FAST=1 node tools/people/work-study.mjs steam:0:1:45:right pack:1:0:60
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
const dir=process.env.OUT||'frames/work'
const cases=process.argv.slice(2)
if(!cases.length)cases.push('grind','group','steam','pack:1','till:1','blend:2')
const {FAST,SHADOWS,SIZE='410',COLS='3'}=process.env
const size=+SIZE,cols=+COLS
await mkdir(dir,{recursive:true})
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-staff-work',
 server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
 await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
   args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:size,height:size}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/__work',r=>r.fulfill({contentType:'text/html',body:'<title>Work</title><link rel="icon" href="data:,"><canvas></canvas>'}))
 await page.goto(server.resolvedUrls.local[0]+'__work')
 await page.evaluate(async({fast,shadows,size})=>{
  const {Lens}=await import('/src/world/lens.ts')
  const {makePerson}=await import('/src/world/people.ts')
  const {box,mat,place,dispose}=await import('/src/world/build.ts')
  const {light}=await import('/src/world/light.ts')
  const {relight}=await import('/src/world/daylight.ts')
  const {createGame,hire,openDay}=await import('/src/sim/index.ts')
  const {barPlan}=await import('/src/sim/barFlow.ts')
  const {crewJobs,beginDuty,equipDuty}=await import('/src/world/crew.ts')
  const {surfaces}=await import('/src/world/interior.ts')
  const {makeBar,makeTea}=await import('/src/world/bar.ts')
  const {barX,barY,teaX,teaY,teaZ,fixtures}=await import('/src/world/shop.ts')
  const {liveBar}=await import('/src/world/liveBar.ts')
  const {liveTea}=await import('/src/world/liveTea.ts')
  const {coffeeAnchors}=await import('/src/world/barLayout.ts')
  const {Group,PointLight}=await import('/node_modules/three/build/three.module.js')
  const l=new Lens(document.querySelector('canvas'))
  const {scene,camera}=l
  const lights=await light(scene,false,fast)
  relight(l,lights,9,'Sunny')
  lights.sun.castShadow=shadows
  lights.sun.shadow.mapSize.set(512,512)
  lights.sun.intensity*=.26
  lights.bounce.intensity=.94
  const fill=new PointLight(0xfff2e8,1.2,3,1.65)
  scene.add(fill)
  scene.background.set(0x766455)
  const proxy=fast?(await import('/src/world/fast.ts')).fast(scene):null
  l.resize(size,size)
  const staff=new Map(),machines=new Map()
  const floor=new Group()
  l.staticRoot.add(floor)
  camera.clearViewOffset()
  window.work=async([kind,index='0',tier='0',percent='50',view='left',side='0',requested='',toGo='1',request=''])=>{
    const g=createGame(4)
    const id=+index,level=+tier,progress=+percent/100
    g.equipment.espresso.level=g.equipment.prep.level=level
    const employee=g.staff[id],lead=g.staff.find(e=>e.id!==employee.id)
    hire(g,employee.id)
    hire(g,lead.id)
    if(kind==='till'||kind==='pack')employee.role='cashier'
    openDay(g)
    const o=g.orders[0]
    g.orders=[o]
    const info=kind==='blend'?'smoothie-iced':kind==='whisk'?'matcha-hot':
      kind==='assemble'||kind==='ice'?'lemonade-iced':kind==='filter'?'filter-hot':kind==='pack'?'croissant':'latte-hot'
    const productId=g.products.find(p=>p.id===(requested||info)).id
    o.takeaway=toGo==='1'
    o.modifier=request.replaceAll('_',' ')
    o.items=[{...o.items[0],productId,qty:1,name:g.products.find(p=>p.id===productId).name}]
    o.status='making'
    o.assigned=employee.id
    Object.assign(o,barPlan(g,o,employee.id,5))
    o.startedAt=g.time
    o.readyAt=g.time+o.duration
    const step=kind==='ice'?o.bar.findLast(j=>j.tool==='assemble'):o.bar.find(j=>j.tool===kind)
    if(kind==='till'){
      o.till={id:employee.id,start:g.time}
      o.checkoutAt=g.time+.57
      o.status='waiting'
      delete o.assigned
      delete o.bar
      g.time+=.57*progress
    }else{
      if(!step)throw Error(kind+' step missing')
      step.lane=+side
      g.time=step.from+(step.to-step.from)*progress
    }
    const job=crewJobs(g,[employee,lead],new Map()).get(employee.id)
    if(job.task?.pack)g.time=job.task.from+(job.task.to-job.task.from)*progress
    const rear=job.at.z>2,casework=kind==='pack'||kind==='till'
    const key=casework?'case':(rear?'rear':'front')+level
    let stand=machines.get(key)
    if(!stand){
      stand=new Group()
      if(casework)stand.add(fixtures(surfaces('oak'),g))
      else if(rear){
        place(stand,makeTea(level),teaX,teaY,teaZ,Math.PI)
        box(stand,mat(0xad9983),0,teaY-.046,3.92,3.6,.092,.884,.005)
      }else{
        place(stand,makeBar(level),barX,barY,0)
        box(stand,mat(0xad9983),barX,barY-.046,0,3.6,.092,.96,.005)
      }
      machines.set(key,stand)
    }
    floor.clear()
    floor.add(stand)
    const service=casework?null:rear||step?.tool==='assemble'?liveTea(l.actors,g,teaX,teaY,teaZ,()=>job.work==='mix'):liveBar(l.actors,g,barX,barY)
    service?.sync()
    if(!staff.has(id))staff.set(id,await makePerson(id,'staff'))
    const person=staff.get(id),root=person.root
    l.actors.add(root)
    root.position.set(job.at.x,0,job.at.z)
    root.rotation.y=job.at.yaw
    beginDuty(root,job,g.time)
    for(let i=0;i<41;i++)person.update(.033,false,false)
    const accessory=equipDuty(root,job)
    const {grinder,group,jug}=coffeeAnchors(level,+side)
    const x=kind==='till'?.91:kind==='pack'?1.42:kind==='blend'?-.81:job.task?.cup?job.task.cup.x:rear?.19:
      barX+(kind==='steam'?jug*(+side?-1:1):kind==='grind'?grinder+.087:group)
    const focus=rear?3.624:.395,h=kind==='blend'?1.29:kind==='pack'?1.28:kind==='group'?1.37:1.25
    const from=rear?-1:1
    const turn=view==='right'||view==='high-right'?1:-1
    const high=view.startsWith('high'),top=view==='top',front=view==='front',wide=view==='wide'
    camera.position.set(x+(front?0:top?.505:wide?1.39:.932)*turn,
      top?2.53:high?1.93:wide?1.58:1.525,focus+from*(wide?1.527:front?-1.27:top?.327:.39))
    camera.lookAt(x,h,focus)
    camera.fov=wide?37:54
    camera.updateProjectionMatrix()
    l.config.focus.value=camera.position.distanceTo(root.position.clone().set(x,h,focus))
    fill.position.set(x+.106,1.874,focus+from*.44)
    l.render(true,shadows)
    const image=l.renderer.domElement.toDataURL('image/png').split(',')[1]
    const report={image,work:job.work,at:job.at,kind,product:job.product?.id}
    if(accessory){accessory.removeFromParent();dispose(accessory)}
    root.removeFromParent()
    service?.dispose()
    return report
  }
  window.done=()=>{
    staff.forEach(person=>person.dispose())
    proxy?.dispose()
    l.dispose()
  }
 },{fast:!!FAST,shadows:!!SHADOWS,size})
 const layers=[]
 for(const [i,id] of cases.entries()){
   const {image,...report}=await page.evaluate(args=>window.work(args),id.split(':'))
   assert.deepEqual(errors,[])
   const bytes=Buffer.from(image,'base64')
   await writeFile(dir+'/'+id.replaceAll(':','-')+'.png',bytes)
   console.log(id,JSON.stringify(report))
   layers.push({input:bytes,left:(i%cols)*size,top:Math.floor(i/cols)*size})
 }
 await sharp({create:{width:size*cols,height:Math.ceil(cases.length/cols)*size,channels:3,background:'#181412'}})
    .composite(layers).png().toFile(dir+'/all.png')
 await page.evaluate(()=>window.done())
}finally{
 await browser?.close()
 await server.close()
}
