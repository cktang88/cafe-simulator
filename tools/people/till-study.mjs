// Exercise the real counter poses, lighting and cameras without loading a shop.
// OUT=frames/poses FAST=1 node tools/people/till-study.mjs 5:Ethan 2:Nia 4:Eli
// FAST=1 MODE=pickup node tools/people/till-study.mjs 5:Ethan:18:5:remake 5:Ethan:18:2
// MODE=exchange FIELD=1 node tools/people/till-study.mjs 1:Jane:10:1 1:Jane:10:1:held 1:Jane:26:1:chat 4:Ian:28:0:phone
// MODE=exchange CROP=.34 node tools/people/till-study.mjs 1:Jane:22:1:declined 1:Jane:23:0:ready 1:Jane:26:0:issue
// MODE=tap node tools/people/till-study.mjs 1:Jane:12 4:Marco:15:0:glass 5:Ethan:17:0:edge
// MODE=pass ROW=2 node tools/people/till-study.mjs 4:Marco:0:0 4:Marco:0:0:called 4:Marco:20:0:called
// MODE=queue node tools/people/till-study.mjs 0:Vera:35:0:right 11:Jane:23:0:back 9:Nia:42:0:left
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
const dir=process.env.OUT||'frames/poses'
const ids=process.argv.slice(2)
if(!ids.length)ids.push('5:Ethan','2:Nia','4:Eli','14:Priya','3:Vera','11:Ian')
await mkdir(dir,{recursive:true})
const {FAST,STANDING,SHADOWS,FIELD,SUN='.18',SIZE='354',COLS='3',ROW,MODE='till'}=process.env
const size=+SIZE,cols=+COLS
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-till',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width:size,height:size}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  await page.route('**/__till',r=>r.fulfill({contentType:'text/html',body:'<title>Counter</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'__till')
  await page.evaluate(async({fast,shadows,sun,standing,size,row,mode,field,crop})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {aim}=await import('/src/world/room.ts')
    const {conversationView}=await import('/src/world/conversationView.ts')
    const {makePerson}=await import('/src/world/people.ts')
    const {lane,FloorRoutes}=await import('/src/world/castPath.ts')
    const {passLens,passEyeX}=await import('/src/world/orderView.ts')
    const {collectAt,stepToPickup}=await import('/src/world/collection.ts')
    const {parting}=await import('/src/world/goodbye.ts')
    const {pickupStand}=await import('/src/world/pickup.ts')
    const {createGame,openDay}=await import('/src/sim/index.ts')
    const {dressGuest}=await import('/src/world/wardrobe.ts')
    const {light}=await import('/src/world/light.ts')
    const {relight}=await import('/src/world/daylight.ts')
    const {lampColor}=await import('/src/world/finishes.ts')
    const {PointLight}=await import('/node_modules/three/build/three.module.js')
    const l=new Lens(document.querySelector('canvas'))
    const {scene,camera}=l
    const lamps=await light(scene,false,fast)
    lamps.bounce.color.copy(lampColor(2800))
    lamps.bounce.intensity=.69
    relight(l,lamps,7,'Sunny')
    lamps.sun.castShadow=shadows
    lamps.sun.shadow.mapSize.set(512,512)
    lamps.sun.intensity*=sun
    const fill=new PointLight(0xfff2e8,.86,3,1.65)
    fill.position.set(.68,1.87,.257)
    scene.add(fill)
    scene.background.set(0x776658)
    const software=fast?(await import('/src/world/fast.ts')).fast(scene):null
    let grid
    if(field){
      const {readWindows,roomDaylight}=await import('/src/world/windowLight.ts')
      const map=await readWindows()
      if(!map)throw Error('Missing daylight field')
      grid=roomDaylight(map,l.config)
    }
    const {paymentReader,reader}=await import('/src/world/contactless.ts')
    const terminal=mode==='tap'?paymentReader(l.actors):undefined
    if(terminal){
      const {box,mat}=await import('/src/world/build.ts')
      box(l.actors,mat(0xb5a997),0,1.012,0,3.22,.048,.96,.008)
    }
    const position=mode==='pass'?new FloorRoutes(createGame().decor.layout).atPass(row||1):lane(row)
    const talk=conversationView(l)
    window.render=async([id,name,ticks='24',voice='1',remedy])=>{
      const a=await makePerson(+id,'guest'),{root}=a
      l.actors.add(root)
      root.position.set(position.x,0,position.z)
      root.rotation.y=position.yaw
      const data=root.userData
      dressGuest(root,+id,name,0)
      grid?.apply(root)
      Object.assign(data,{customer:name,member:0,main:!row,activity:'waiting',task:'line',checking:!standing,ready:false})
      l.resize(size,size)
      aim(l,'floor',true)
      if(mode==='pass'){
        camera.position.set(passEyeX(position),passLens.y,passLens.z)
        camera.lookAt(position.x,1.46,position.z)
        const focus=l.config.focus.value=Math.hypot(camera.position.x-position.x,camera.position.z-position.z)
        camera.fov=360*Math.atan(.523/focus)/Math.PI
        camera.clearViewOffset()
        camera.updateProjectionMatrix()
        const called=remedy==='called'
        Object.assign(data,{main:true,ready:true,checking:false,atTill:called,atPass:called,holdPose:!+ticks})
      }else if(mode==='queue'){
        // Open angles on the clasp and phone grip which are normally
        // hidden by the counter. Follow the same named queue habits.
        Object.assign(data,{main:false,checking:false})
        const angle=remedy==='right'?-1.23:remedy==='left'?1.23:remedy==='back'?-2.31:0
        camera.position.set(1.16*Math.sin(angle),1.333,1.16*Math.cos(angle))
        camera.lookAt(0,1.151,.075)
        camera.fov=44;camera.clearViewOffset();camera.updateProjectionMatrix()
        l.config.focus.value=1.14
        camera.position.applyQuaternion(root.quaternion).add(root.position)
        camera.quaternion.premultiply(root.quaternion)
      }else if(mode==='till'||mode==='pickup'||mode==='tap'){
        camera.position.set(-.326,1.60,.822)
        camera.lookAt(position.x,1.298,position.z)
        camera.fov=38;camera.clearViewOffset();camera.updateProjectionMatrix()
        l.config.focus.value=1.72
      }else if(mode==='talk')talk.frame(name,size,size,false)
      else if(mode==='exchange'){
        // Keep the desktop lens and distance when generating a small
        // crop. Framing a phone-sized square uses the compact layout.
        talk.frame(name,1120,666,false)
        camera.setViewOffset(size,size,0,size*.118,size,size)
        data.atTill=true
        if(remedy==='phone')Object.assign(data,{checking:false,waitingPhone:true})
        if(remedy==='ready'||remedy==='issue')Object.assign(data,{ready:true,cupConcern:+(remedy==='issue')})
        if(['chat','declined','quick','confirm'].includes(remedy)){
          data.reply=remedy==='declined'?'chat':remedy
          data.engaged=remedy==='chat'
          data.replyStrength=1
        }
      }
      data.ownerPoint=root.worldToLocal(camera.position.clone())
      let stand
      const head=root.getObjectByName('actor_head'),blink=head.morphTargetDictionary.blink
      if(mode==='tap'){
        Object.assign(data,{checking:false,atTill:true,main:true})
        for(let i=0;i<28;i++)a.update(.05,false,i<19)
        for(let i=0;i<=+ticks;i++){
          data.paymentTime=i/30
          a.update(1/30,false,false)
        }
        terminal.sync({paid:5.75},data.paymentTime)
        if(remedy==='glass'||remedy==='edge'){
          if(remedy==='glass')camera.position.set(-.38,1.46,-.78)
          else camera.position.set(-.785,1.23,-.235)
          camera.lookAt(reader.x,reader.y+.042,reader.z-.078)
          camera.fov=34
          camera.updateProjectionMatrix()
          l.config.focus.value=.52
        }
      }else if(mode==='pickup'){
        const g=createGame()
        openDay(g)
        const order={...g.orders[0],customer:name,portrait:+id,party:1,takeaway:true,status:'ready',regular:false,
          persona:'Commuter',activity:'break',items:[{productId:'latte-hot',qty:1,name:'Latte',price:4.5}],
          concern:remedy?'cool':undefined,remedy}
        g.orders=[order]
        stand=pickupStand(l.actors,g)
        stand.sync(order)
        const carry=stand.take(order)
        const stance={...position}
        collectAt(stance,carry)
        if(!carry.userData.collect)throw Error('No collection')
        Object.assign(data,{checking:false,atTill:true,ready:true,holdPose:true})
        for(let i=0;i<24;i++)a.update(.05,false,false)
        Object.assign(data,{activity:'moving',main:false,parting:parting(order,+voice),carry})
        root.add(carry)
        for(let i=0;i<+ticks;i++){
          stepToPickup(stance,carry,.05)
          root.position.set(stance.x,0,stance.z)
          root.rotation.y=stance.yaw
          data.ownerPoint=root.worldToLocal(camera.position.clone())
          a.update(.05,false,false)
        }
      }else{
        const step=()=>{
          if(data.reply)data.replyAge=(data.replyAge??0)+.05
          a.update(.05,false,!!+voice)
        }
        if(mode==='pass'&&!+ticks)a.update(0,false,false)
        for(let i=0;i<+ticks;i++)step()
        if(remedy==='held'){
          data.holdPose=true
          a.update(0,false,false)
        }else for(let j=0;j<7&&head.morphTargetInfluences[blink]>.35;j++)step()
      }
      root.updateMatrixWorld(true)
      const joints=['LUpperArm','LForearm','LHand','RUpperArm','RForearm','RHand','LEye','REye']
      const bones=joints.map(j=>root.getObjectByName(j))
      const points=bones.map(b=>b.getWorldPosition(root.position.clone()))
      if(crop){
        // Magnify the face in place after solving the gaze, preserving
        // the oblique angle of the customer's conversation with the till.
        const center=points[6].clone().lerp(points[7],.5)
        center.y-=.017
        const depth=camera.position.distanceTo(center)
        camera.clearViewOffset()
        camera.lookAt(center)
        camera.fov=360*Math.atan(.5*crop/depth)/Math.PI
        camera.updateProjectionMatrix()
        l.config.focus.value=depth
      }
      const degrees=180/Math.PI
      const yaw=Math.atan2(points[3].z-points[0].z,points[0].x-points[3].x)*degrees
      const errors=bones.slice(-2).map((eye,i)=>root.position.clone().set(1,0,0)
         .applyQuaternion(eye.getWorldQuaternion(root.quaternion.clone())).angleTo(camera.position.clone().sub(points[6+i]))*degrees)
      l.render(true,shadows)
      const image=l.renderer.domElement.toDataURL('image/png').split(',')[1]
      talk.restore()
      stand?.dispose()
      a.dispose()
      return {image,metrics:[yaw,...errors,...points.slice(0,6).flatMap(p=>p.toArray())].map(x=>Number(x.toFixed(3)))}
    }
    window.done=()=>{terminal?.dispose();grid?.dispose();software?.dispose();l.dispose()}
  },{fast:!!FAST,shadows:!!SHADOWS,sun:+SUN,standing:!!STANDING,row:+ROW||0,size,mode:MODE,field:!!FIELD,crop:+process.env.CROP||0})
  const layers=[]
  for(const [i,id] of ids.entries()){
    const {image,metrics}=await page.evaluate(args=>window.render(args),id.split(':'))
    assert.deepEqual(errors,[])
    const bytes=Buffer.from(image,'base64')
    await writeFile(dir+'/'+id.replaceAll(':','-')+'.png',bytes)
    console.log(id,metrics.join(' '))
    layers.push({input:bytes,left:(i%cols)*size,top:Math.floor(i/cols)*size})
  }
  await sharp({create:{width:size*cols,height:Math.ceil(ids.length/cols)*size,channels:3,background:'#111'}})
    .composite(layers).png().toFile(dir+'/all.png')
  await page.evaluate(()=>window.done())
}finally{await browser?.close();await server.close()}
