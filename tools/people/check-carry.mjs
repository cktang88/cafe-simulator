// Test the production walking captures and wrist solver without the café.
// Add OUT=frames/carry for an isolated render sheet, FAST=1 for software GL.
// ROSTER=1 tests all portrait names. GUEST_NAME='Chris B.' selects one later visitor.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import sharp from 'sharp'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-carry',
  server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
const dir=process.env.OUT,size=+(process.env.SIZE||368)
const args=['--no-sandbox','--disable-dev-shm-usage',dir?'--enable-unsafe-swiftshader':'--disable-webgl']
const ids=process.argv.length>2?process.argv.slice(2).map(Number):Array.from({length:16},(_,i)=>i)
let browser
try{
  await server.listen()
  if(dir)await mkdir(dir,{recursive:true})
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args})
  const page=await browser.newPage({viewport:{width:size,height:size}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(process.env.DEBUG_GRIP)console.log(m.text());if(m.type()==='error')errors.push(m.text())})
  await page.route('**/__carry',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Carry</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(new URL('/__carry',server.resolvedUrls.local[0]).href)
  await page.evaluate(async({render,fast,angle,size,zoom,pickup,beside,frame,debug})=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {collectAt,stepToPickup}=await import('/src/world/collection.ts')
    const {pickupStand}=await import('/src/world/pickup.ts')
    const {carryOrder}=await import('/src/world/carryOrder.ts')
    const {createGame,openDay}=await import('/src/sim/index.ts')
    const {dispose}=await import('/src/world/build.ts')
    const g=createGame()
    openDay(g)
    let lens
    if(render){
      const {Lens}=await import('/src/world/lens.ts')
      const {light}=await import('/src/world/light.ts')
      const {relight}=await import('/src/world/daylight.ts')
      lens=new Lens(document.querySelector('canvas'))
      const lights=await light(lens.scene,false,fast)
      relight(lens,lights,11,'Overcast')
      lights.sun.shadow.mapSize.set(512,512)
      lights.sun.intensity=.85
      lens.scene.background.set(0x886950)
      if(fast)(await import('/src/world/fast.ts')).fast(lens.scene)
      lens.resize(size,size)
    }
    const {dressGuest}=await import('/src/world/wardrobe.ts')
    window.person=async({portrait:id,name})=>{
      const person=await makePerson(id,'guest'),root=person.root
      if(name)dressGuest(root,id,name,0)
      lens?.actors.add(root)
      const arm=['L','R'].map(side=>['UpperArm','Forearm','Hand','Finger2','Finger21','Finger22'].map(n=>root.getObjectByName(side+n)))
      const v=root.position.clone()
      const pos=o=>o.getWorldPosition(v.clone())
      const angleAt=(a,b,c)=>pos(b).sub(pos(a)).angleTo(pos(c).sub(pos(b)))*180/Math.PI
      const pictures=[],rows=[]
      for(const [productId,qty,takeaway] of [['latte-hot',1,true],['matcha-iced',3,true],['mug',1,true],['espresso-hot',1,false]]){
        Object.assign(root.userData,{customer:name??'Eli',activity:'waiting',task:'line',main:true})
        for(let n=0;n<12;n++)person.update(.05,false,true)
        const order={...g.orders[0],takeaway,items:[{productId,qty}]}
        const stance=beside?{x:.624,z:-.91,yaw:-.16}:{x:0,z:-.88,yaw:0}
        let item
        if(pickup){
          const stand=pickupStand(root,g)
          order.status='ready'
          const saved=g.orders
          g.orders=[order]
          stand.sync(order,beside?order:undefined)
          item=stand.take(order)
          stand.dispose()
          g.orders=saved
          collectAt(stance,item)
          if(!item.userData.collect)throw Error('Unreachable order')
        }else item=carryOrder(g,order)
        const kind=item.userData.kind
        Object.assign(root.userData,{carry:item,activity:'moving',task:takeaway?'leave':'seat',main:false})
        root.add(item)
        const row={id,name,productId,elbow:0,bend:0,miss:0,slip:0,low:Infinity,high:-Infinity,roll:0,shoulder:0,arm:0,hip:0,z:0}
        const previous=[]
        for(let f=0;f<48;f++){
          const collecting=pickup&&stepToPickup(stance,item,.05)
          person.update(.05,!collecting,false)
          root.updateMatrixWorld(true)
          for(const [side,[shoulder,elbow,wrist,finger,middle,tip]] of arm.entries()){
            if(side&&kind!=='tray')continue
            row.shoulder=Math.max(row.shoulder,Math.round(pos(shoulder).y*1000))
            row.arm=Math.round((pos(elbow).distanceTo(pos(wrist))+pos(shoulder).distanceTo(pos(elbow)))*1000)
            row.hip=Math.round(pos(shoulder).x*1000)
            row.z=Math.round(pos(shoulder).z*1000)
            if(pickup&&f<6)continue
            if(pickup&&kind==='bag'&&f<23&&debug){
              const read=b=>pos(b).toArray().map(x=>Math.round(x*1000)).join(',')
              console.log('wrist',f,Math.round(angleAt(elbow,wrist,finger)),Math.round(angleAt(shoulder,elbow,wrist)),...([shoulder,elbow,wrist,finger,item].map(read)))
            }
            row.elbow=Math.max(row.elbow,Math.round(angleAt(shoulder,elbow,wrist)))
            row.bend=Math.max(row.bend,Math.round(angleAt(elbow,wrist,finger)))
            const actual=pos(wrist)
            const offset=item.position.clone()
            const tall=root.userData.rig==='m'
            if(kind==='tray')offset.set(side?-.164:.164,tall?-.0375:-.032,-.078)
            else if(kind==='bag')offset.set(tall?.029:.026,tall?.094:.098,-.024)
            else offset.set(item.userData.radius+(tall?.042:.036),item.userData.grip+(item.userData.grip<.03?-.003:.009),-.088)
            if(kind==='bag'&&collecting)offset.applyQuaternion(item.userData.collect.wrist)
            offset.applyQuaternion(item.quaternion).add(item.position)
            row.miss=Math.max(row.miss,Math.round(actual.distanceTo(offset)*1000))
            if(previous[side])row.slip=Math.max(row.slip,Math.round(previous[side].distanceTo(actual)*1000))
            previous[side]=actual
            const {x,w}=elbow.quaternion
            row.roll=Math.max(row.roll,Math.round(Math.abs(Math.atan(x/w))*360/Math.PI))
            for(const node of [middle,tip]){
              const relative=item.worldToLocal(pos(node))
              const d=kind==='cup'?Math.hypot(relative.x,relative.z)-item.userData.radius:
                kind==='bag'?Math.hypot(relative.x,relative.y):-relative.y
              row.low=Math.min(row.low,Math.round(d*1000))
              row.high=Math.max(row.high,Math.round(d*1000))
            }
          }
          if(f===17&&id<7){
            const digits=[]
            for(let j=0;j<5;j++)digits.push(['','1','2'].map(k=>{
              const b=root.getObjectByName('LFinger'+j+k)
              return item.worldToLocal(pos(b)).toArray().map(n=>Math.round(n*1000))
            }))
            row.digits=digits
          }
          if(lens&&f===frame){
            const c=lens.camera
            const at=item.position.clone()
            at.y+=kind==='bag'?-.077:.07
            if(zoom<1){at.x*=.4;at.y+=.19}
            c.position.set(at.x+1.1*Math.sin(angle),at.y+.21,at.z+1.1*Math.cos(angle))
            c.lookAt(at);c.fov=(kind==='bag'?38:30)/zoom;c.updateProjectionMatrix()
            lens.config.focus.value=1.12
            lens.render(true,true)
            pictures.push(lens.renderer.domElement.toDataURL('image/png').split(',')[1])
          }
        }
        rows.push(row)
        dispose(item)
        delete root.userData.carry
        for(let i=0;i<15;i++)person.update(.05,true,false)
      }
      person.dispose()
      return {rows,pictures}
    }
  },{debug:!!process.env.DEBUG_GRIP,pickup:!!process.env.PICKUP,beside:!!process.env.BESIDE,frame:+(process.env.FRAME||17),render:!!dir,fast:!!process.env.FAST,angle:+(process.env.ANGLE||.27),size,zoom:+(process.env.ZOOM||1)})
  const sheets=[],all=[]
  const guests=process.env.ROSTER||process.env.GUEST_NAME?await page.evaluate(async({ids,filter})=>{
    const {portraitRoster,customerPortrait}=await import('/src/sim/customers.ts')
    const roster=filter?[{name:filter,portrait:customerPortrait(filter)}]:portraitRoster()
    return roster.filter(p=>ids.includes(p.portrait))
      .sort((a,b)=>a.portrait-b.portrait)
  },{ids,filter:process.env.GUEST_NAME}):ids.map(portrait=>({portrait}))
  assert.ok(guests.length,'No guests matched this name and portrait selection')
  for(const [index,guest] of guests.entries()){
    const id=guest.name?guest.portrait+'-'+guest.name:guest.portrait
    const {rows,pictures}=await page.evaluate(person=>window.person(person),guest)
    for(const [i,photo] of pictures.entries()){
      const input=Buffer.from(photo,'base64')
      sheets.push({input,left:i*size,top:index*size})
      await writeFile(dir+'/'+id+'-'+i+'.png',input)
    }
    all.push(...rows)
    if(process.env.GRIP)for(const row of rows)console.log('hand',id,row.productId,JSON.stringify(row.digits))
    console.log(id,rows[2].shoulder,rows[2].arm,rows[2].hip,rows[2].z,...rows.map(({elbow,bend,miss,slip,low,high,roll})=>[elbow,bend,miss,slip,low,high,roll].join('/')))
    assert.deepEqual(errors,[])
  }
  if(dir)await sharp({create:{width:4*size,height:guests.length*size,channels:3,background:'black'}})
     .composite(sheets).png().toFile(dir+'/all.png')
  for(const key of ['elbow','bend','miss','slip','roll']){
    const worst=all.sort((a,b)=>b[key]-a[key])[0]
    console.log(key,worst[key],worst.id,worst.productId,worst.name??'')
  }
  if(process.env.PICKUP)assert.ok(all.every(row=>row.miss<3&&row.slip<99&&row.elbow<167&&row.bend<73))
  else assert.ok(all.every(row=>row.miss<3&&row.slip<46&&row.elbow<148&&row.bend<65))
}finally{await browser?.close();await server.close()}
