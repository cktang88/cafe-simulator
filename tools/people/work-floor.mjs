// Aim the live floor at a scheduled job and capture the actual room,
// service staff, equipment, display case and moving ticket at one time.
// FAST=1 OUT=frames/work node tools/people/work-floor.mjs till steam blend
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'

const {FAST,LOW,OWNER,SHADOWS,WIDTH='664',HEIGHT='508',OUT='frames/work-floor',LEVEL='0'}=process.env
const cases=process.argv.slice(2)
if(!cases.length)cases.push(OWNER?'stage':'till','grind','group','steam','pack','blend','ice','assemble')
const width=+WIDTH,height=+HEIGHT
await mkdir(OUT,{recursive:true})
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-staff-floor',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error'||msg.text().includes('INVALID_OPERATION'))errors.push(msg.text().slice(0,350))})
  await page.route('**/__floor',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Floor</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'__floor')
  await page.evaluate(async({fast,low,owner,shadows,level})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {room,aim}=await import('/src/world/room.ts')
    const {ready}=await import('/src/world/readiness.ts')
    const {fresh}=await import('/src/state.ts')
    const {hire,onDuty}=await import('/src/sim/index.ts')
    const {startShift}=await import('/src/sim/featured.ts')
    const {barPlan}=await import('/src/sim/barFlow.ts')
    const {serviceView,watchService}=await import('/src/world/serviceView.ts')
    const {loadServiceGrips}=await import('/src/world/prepGrip.ts')
    const g=fresh(50).game
    g.equipment.espresso.level=g.equipment.prep.level=level
    if(owner)await loadServiceGrips()
    else for(const id of ['jo','mei'])hire(g,id)
    startShift(g)
    g.weather='Sunny'
    const lead=g.staff.find(e=>e.hired&&e.role==='barista')
    const cashier=g.staff.find(e=>e.hired&&e!==lead)
    if(!owner&&(!lead||!cashier||![lead,cashier].every(e=>onDuty(g,e))))throw Error('Study requires a barista and cashier')
    const template=structuredClone(g.orders[0])
    const l=new Lens(document.querySelector('canvas'),!low)
    const {renderer,camera}=l
    l.resize(innerWidth,innerHeight)
    const venue=await room(l,g,'floor',fast)
    await ready()
    const proxy=fast?(await import('/src/world/fast.ts')).fast(l.scene):null
    aim(l,'floor',false)
    const staff=()=>l.actors.children.filter(q=>q.userData.customer===lead.name||q.userData.customer===cashier.name)
    const shots={
      till:[[1.832,1.614,1.453],[.925,1.27,.481],43],
      pack:[[.642,1.571,.867],[1.549,1.276,.431],41],
      blend:[[.164,1.714,3.15],[-.793,1.244,3.633],47],
      ice:[[-.834,1.57,3.323],[.222,1.208,3.584],39],
      assemble:[[-2.563,1.69,.917],[-1.505,1.293,.424],39],
      tea:[[-.874,1.692,3.11],[.183,1.186,3.744],44],
      customer:[[.136,1.494,-2.554],[.144,1.27,.648],51],
      bar:[[-2.733,1.61,1.173],[-1.594,1.292,.394],42],
      valve:[[-.306,1.67,.814],[-1.342,1.292,.399],42],
      grind:[[-2.796,1.566,.935],[-1.849,1.29,.411],43],
      handoff:[[-2.352,1.64,1.156],[-1.569,1.431,.564],39],
      overview:[[.422,1.704,2.787],[-.233,1.28,-.212],65]
    }
    let serial=0
    window.frame=async([kind,percent='50',view,person,recipe,toGo='1',request=''])=>{
      const productId=recipe||({ice:'lemonade-iced',pack:'croissant',blend:'smoothie-iced',whisk:'matcha-hot',
        filter:'filter-hot',assemble:'latte-iced',tea:'green-tea-hot'})[kind]||'latte-hot'
      const worker=owner?{name:'Owner',id:'player'}:person?g.staff.find(e=>e.id===person):kind==='till'||kind==='pack'?cashier:lead
      const items=productId.split('+').map(id=>{
        const p=g.products.find(item=>item.id===id)
        return {productId:id,qty:1,name:p.name,price:p.price}
      })
      const o=structuredClone(template)
      g.time=481+serial*5
      Object.assign(o,{id:'study'+serial++,status:'making',assigned:worker.id,startedAt:g.time,
        takeaway:toGo==='1',party:items.length,modifier:request.replaceAll('_',' '),items})
      g.orders=[o]
      Object.assign(o,barPlan(g,o,worker.id,4))
      o.readyAt=g.time+o.duration
      const cup=owner?Number(person||0):0
      const step=kind==='ice'?o.bar.findLast(j=>j.tool==='assemble'&&j.cup===cup):o.bar.find(j=>j.tool===kind&&j.cup===cup)
      if(kind==='till'){
        Object.assign(o,{status:'waiting',till:{id:worker.id,start:g.time},checkoutAt:g.time+.81,
          assigned:undefined,bar:undefined,startedAt:undefined,readyAt:undefined})
        g.time+=.81*percent/100
      }else{
        if(!step)throw Error(kind+' missing from '+productId)
        g.time=step.from+(kind==='pack'&&!owner?1.04:step.to-step.from)*percent/100
      }
      venue.sync(o)
      const [at,target,fov]=shots[view||kind]||shots[kind==='whisk'||kind==='filter'?'tea':'bar']
      camera.clearViewOffset()
      camera.position.set(...at)
      camera.lookAt(...target)
      camera.fov=fov
      camera.updateProjectionMatrix()
      l.config.focus.value=camera.position.distanceTo(camera.position.clone().set(...target))
      const station=owner?serviceView(g,o,()=>undefined):''
      if(station)watchService(l,station,innerWidth,innerHeight,level)
      for(let k=0;!owner&&k<240;k++){
        if(staff().length===2)break
        await new Promise(ok=>setTimeout(ok,50))
      }
      // Hold an individual booking while staff walk over so the close-up
      // is reproducible across machines. Use a running shift to assess travel.
      if(owner)venue.animate(.05,false,1,'',true,station)
      else for(let k=0;k<130;k++){venue.sync(o);venue.animate(.05,true)}
      const actor=owner?l.actors:staff().find(a=>a.userData.customer===worker.name)
      if(!actor)throw Error(worker.name+' absent')
      venue.syncDisplays()
      l.render(true,shadows)
      const pixels=renderer.domElement.toDataURL('image/png').split(',')[1]
      const {work,handTask,handBlend,activity}=actor.userData
      const brew=actor.getObjectByName('brew-'+items[cup].productId)
      if(kind==='finish'&&(!brew||!!brew.getObjectByName('cup-seal')!==o.takeaway))throw Error('Wrong finishing cup')
      if(owner){
        const hands=actor.getObjectByName('Owner hands')
        const grips=hands?.children.filter(c=>c.name.endsWith('glove')).map(c=>c.name)??[]
        const staged=actor.children.filter(c=>c.name.startsWith('Counter ')||c.name==='Drawn shot').map(c=>[c.name,c.userData.cup])
        if(!grips.length&&!['filter','tea','group'].includes(kind))throw Error('Unattended '+kind)
        return {pixels,kind,station,grips,staged}
      }
      return {pixels,kind,work,task:handTask?.tool,handBlend,activity,visible:actor.visible,
        worker:worker.name,where:actor.position.toArray()}
    }
    window.finish=()=>{venue.dispose();proxy?.dispose();l.dispose()}
  },{fast:!!FAST,low:!!LOW,owner:!!OWNER,shadows:!!SHADOWS,level:+LEVEL})
  const layers=[]
  for(const [index,id] of cases.entries()){
    const {pixels,...report}=await page.evaluate(args=>window.frame(args),id.split(':'))
    assert.deepEqual(errors,[])
    if(!OWNER){
      assert.equal(report.activity,'waiting',id)
      assert(report.visible,id+' outside the frame')
      if(report.kind==='finish')assert.equal(report.work,'brew',id)
      else if(!['whisk','filter','tea'].includes(report.kind)){
        assert.equal(report.task,report.kind==='ice'?'assemble':report.kind,id)
        assert(report.handBlend>.9,id+' missed the grip')
      }
    }
    const bytes=Buffer.from(pixels,'base64')
    await writeFile(OUT+'/'+id.replaceAll(':','-')+'.png',bytes)
    layers.push({input:bytes,left:index%2*width,top:Math.floor(index/2)*height})
    console.log(id,JSON.stringify(report))
  }
  await sharp({create:{width:2*width,height:height*Math.ceil(cases.length/2),channels:3,background:'#171412'}})
    .composite(layers).png().toFile(OUT+'/all.png')
  await page.evaluate(()=>window.finish())
}finally{
  await browser?.close()
  await server.close()
}
