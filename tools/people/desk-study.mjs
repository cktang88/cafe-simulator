// Exercise desk tasks and interrupted calls without loading a shop.
// OUT=frames/desk FAST=1 node tools/people/desk-study.mjs 6:Owen:call:0 3:Rima:laptop:0:back
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
const dir=process.env.OUT||'frames/desk'
const ids=process.argv.slice(2)
if(!ids.length)for(const task of ['6:Owen:call','0:Ivy:phone','1:Alice:laptop']){
  for(const frame of [0,6,24])ids.push(task+':'+frame)
}
await mkdir(dir,{recursive:true})
const {FAST,SHADOWS,SUN='.18',SIZE='354',COLS='3'}=process.env
const size=+SIZE,cols=+COLS
const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-desks',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width:size,height:size}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,400))})
  await page.route('**/__desk',r=>r.fulfill({contentType:'text/html',body:'<title>Table visit</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(server.resolvedUrls.local[0]+'__desk')
  await page.evaluate(async({fast,shadows,sun,size})=>{
    const {Lens}=await import('/src/world/lens.ts')
    const {makePerson}=await import('/src/world/people.ts')
    const {speaker}=await import('/src/world/guestMotion.ts')
    const {box,mat}=await import('/src/world/build.ts')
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
    box(l.staticRoot,mat(0x59412c,.65),0,.733,.589,.86,.04,.718,.014)
    l.resize(size,size)
    camera.clearViewOffset()
    camera.fov=36
    camera.updateProjectionMatrix()
    window.render=async([id,name,task,arrival='0',view='front',offset='68',mode='visit'])=>{
      const a=await makePerson(+id,'guest'),{root}=a
      l.actors.add(root)
      root.position.y=root.userData.rig==='f'?.018:.007
      const data=root.userData
      dressGuest(root,+id,name,0)
      Object.assign(data,{customer:name,member:0,activity:'seated',task:'seat',seated:1,
        pastime:task,company:task==='chat',seatHeight:.48,furniture:'bistro',ready:true,main:false})
      camera.position.set(view==='ear'?-.99:.805,1.36,view==='side'?.59:1.21)
      camera.lookAt(0,1.044,.139)
      if(view==='back'||view==='rear'||view==='knee'){
        const knee=view==='knee',x=view==='rear'?.968:-.968
        camera.position.set(x,knee?.73:1.41,knee?.452:-.69)
        camera.lookAt(0,knee?.54:.862,knee?.272:.105)
        camera.fov=knee?31:52
        camera.updateProjectionMatrix()
        l.staticRoot.visible=false
      }else{
        camera.fov=36
        camera.updateProjectionMatrix()
      }
      l.config.focus.value=camera.position.distanceTo(root.position.clone().set(0,view==='knee'?.54:1.044,.139))
      data.ownerPoint=root.worldToLocal(root.position.clone().set(.61,1.55,1.15))
      for(let i=0;i<+offset;i++){
        data.tableTime=i/30
        data.turn=speaker(data.tableTime,2)
        a.update(1/30,false,false)
      }
      if(+arrival){
        if(mode==='pack'||mode==='go'){
          data.pastime='break'
          data.packing={prop:task,angle:1.13,immediate:mode==='go'}
        }else data.checking=true
        for(let j=0;j<+arrival;j++){
          const go=mode==='go'
          if(go){
            data.packing.collect=1-((t)=>t*t*(3-2*t))(Math.max(0,1-j/39))
            data.packing.leaving=j>=39
            data.seated=Math.max(0,Math.min(1,1-(j-39)/24))
            if(data.seated<1)l.staticRoot.visible=false
            camera.position.y=1.36+(1-data.seated)*.45
            camera.lookAt(0,1.044+(1-data.seated)*.41,.139)
          }
          a.update(1/30,!data.seated,data.checking&&j>5)
        }
        if(mode==='go')camera.lookAt(0,1.044+(1-data.seated)*.41,.139)
      }
      l.render(true,shadows)
      const image=l.renderer.domElement.toDataURL('image/png').split(',')[1]
      l.staticRoot.visible=true
      const props=root.getObjectByName('guest-phone')
      const metrics=[data.tableVoice,props?.position.y??0,root.getObjectByName('RHand').getWorldPosition(root.position.clone()).y]
      a.dispose()
      return {image,metrics:metrics.map(v=>v.toFixed(3))}
    }
    window.done=()=>{software?.dispose();l.dispose()}
  },{fast:!!FAST,shadows:!!SHADOWS,sun:+SUN,size})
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
