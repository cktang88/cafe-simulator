// Contact tests run on the deformed GLBs without WebGL. To review a
// particular grab in motion, use STILLS=1 ID=2,5 node tools/people/check-bites.mjs.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdir,writeFile} from 'node:fs/promises'
import sharp from 'sharp'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-bite-contact',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
const dir=process.env.OUT||'frames/bite-contact'
const options={ids:process.env.ID,stills:!!process.env.STILLS,detail:!!process.env.DEBUG,
  angle:+(process.env.ANGLE||.821),size:+(process.env.SIZE||280),width:+(process.env.WIDTH||.84),
  base:process.env.BASE||'cookie',stage:+(process.env.STAGE||0),set:process.env.SET||'solo,mixed,laptop,read,phone'}
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
    args:options.stills?['--enable-unsafe-swiftshader','--disable-dev-shm-usage']:['--disable-webgl']})
  const page=await browser.newPage({viewport:{width:options.size,height:options.size}})
  await page.route('**/__bites',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Bites</title><link rel="icon" href="data:,"><canvas></canvas>'}))
  await page.goto(new URL('/__bites',server.resolvedUrls.local[0]).href)
  page.on('console',m=>{if(m.type()==='log'||m.type()==='error')console.log(m.text())})
  const rows=await page.evaluate(async options=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {placeSetting}=await import('/src/world/placeSetting.ts')
    const {dispose,box,mat}=await import('/src/world/build.ts')
    const {lipPoint}=await import('/src/world/sip.ts')
    const {Vector3,Quaternion,Group}=await import('/node_modules/three/build/three.module.js')
    const game=createGame(),results=[]
    console.log('id case bend roll grip thumb index lips low cup lid contact')
    const size=options.size
    let capture,view
    if(options.stills){
      const {Lens}=await import('/src/world/lens.ts')
      const {light}=await import('/src/world/light.ts')
      const {relight}=await import('/src/world/daylight.ts')
      const l=view=new Lens(document.querySelector('canvas'))
      const lamps=await light(l.scene,false,true)
      relight(l,lamps,10,'Sunny')
      lamps.sun.castShadow=false
      lamps.sun.intensity*=.34
      l.scene.background.set(0x7b5846)
      box(l.scene,mat(0xbc955b),0,.737,.607,1,.032,.74)
      const {camera}=l
      l.resize(size,size)
      capture=(side,point)=>{
        const d=.98
        camera.position.set(side*d*Math.sin(options.angle),.17,d*Math.cos(options.angle)).add(point)
        camera.lookAt(point)
        camera.fov=360*Math.atan(options.width*.5/d)/Math.PI
        camera.updateProjectionMatrix()
        l.config.focus.value=d
        l.render(true,true)
        return l.renderer.domElement.toDataURL('image/jpeg',.945).split(',')[1]
      }
    }
    const room=view?.actors??new Group()
    const place={id:'0-0',x:0,z:0,slot:0,yaw:0,height:.48}
    game.decor.layout[0]='bistro'
    for(let id=0;id<16;id++){
      if(options.ids&&!options.ids.split(',').includes(String(id)))continue
      const person=await makePerson(id,'guest'),{root}=person
      room.add(root)
      Object.assign(root.userData,{seatHeight:.48,seated:1,furniture:'bistro',ready:true,customer:'Alice'})
      const tall=root.userData.rig==='m',rise=tall?.007:.018
      root.position.y=rise
      const body=root.getObjectByName('actor_body'),face=root.getObjectByName('actor_head'),head=root.getObjectByName('Head')
      const {skinIndex,skinWeight}=body.geometry.attributes
      const hands={L:[],R:[]}
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        if(skinWeight.getComponent(i,j)<.4)continue
        const bone=body.skeleton.bones[skinIndex.getComponent(i,j)].name
        if(!/Hand|Finger/.test(bone))continue
        hands[bone[0]].push({index:i,bone})
        break
      }
      const v=new Vector3(),u=v.clone(),at=v.clone(),w=v.clone(),a=v.clone(),center=v.clone()
      const mouth=v.clone(),lip=lipPoint(id)
      const q=new Quaternion(),rot=new Quaternion()
      for(const test of options.set.split(',')){
        const mixed=['mixed','laptop','read'].includes(test)
        const action=['solo','mixed'].includes(test)?'break':test
        const guest={customer:'Alice',party:1,portrait:id,pastry:options.base,portions:1}
        game.visits.Alice={day:1,favorite:mixed?'matcha-iced':options.base}
        let done
        const ready=new Promise(ok=>{done=ok})
        const setting=placeSetting(game,place,guest,0,action,done)
        room.add(setting.root)
        await ready
        const {snack,drink}=setting,{piece,side}=snack
        const key=side===1?'L':'R'
        const [elbow,wrist,finger]=['Forearm','Hand','Finger2'].map(s=>root.getObjectByName(key+s))
        const seed=(Math.sin(1.73+id*5.187)+1)/2
        Object.assign(root.userData,{pastime:action,snack,drink,visitProgress:options.stage/5.54})
        person.update(0,false,false)
        // Begin the next course. Track the whole reach after the initial
        // pause, and let any first sip finish before waiting for the bite.
        root.userData.visitProgress=(options.stage+.65)/5.54
        let age=0
        const frames=[],row={id,test,bend:0,roll:0,grip:0,thumb:-1,index:-1,lip:1,low:1,cup:1,lid:1,contact:0,frames}
        const local=new Vector3(tall?.113:.119,tall?.046:.049,side*(tall?-.022:-.019))
        const desktop=action==='laptop'||action==='read'
        while(age<20){
          person.update(.05,false,false)
          age+=.05
          root.updateMatrixWorld(true)
          setting.root.updateMatrixWorld(true)
          const frame=Math.round((age-1.4-1.9*seed)/.05)
          if((!mixed||desktop)&&frame<-1)continue
          if(snack.level>options.stage&&!row.contact)row.contact=Math.round(age*20)
          const n=row.contact?Math.round(age*20)-row.contact:frame-14
          if(row.contact&&n>60)break
          if(n<-14&&!mixed)continue
          if(options.stills&&row.contact&&[0,6,13,17,22,32].includes(n)){
            head.getWorldPosition(center)
            center.z+=.164
            center.y-=.154
            if(options.width<.42&&piece.visible)piece.getWorldPosition(center)
            frames.push(capture(side,center))
          }
          wrist.getWorldPosition(w)
          elbow.getWorldPosition(a)
          const angle=finger.getWorldPosition(v).sub(w).angleTo(u.subVectors(w,a))*180/Math.PI
          row.bend=Math.max(angle,row.bend)
          const roll=Math.abs(Math.atan(elbow.quaternion.x/elbow.quaternion.w))*360/Math.PI
          row.roll=Math.max(row.roll,roll)
          if(piece.visible){
            piece.getWorldPosition(at)
            piece.getWorldQuaternion(q).invert()
            const gap=v.copy(local).applyQuaternion(wrist.getWorldQuaternion(rot)).add(w).distanceTo(at)
            row.grip=Math.max(gap,row.grip)
            if(n>=13&&n<22){
              head.localToWorld(mouth.copy(lip))
              row.lip=Math.min(row.lip,mouth.distanceTo(at))
            }
          }
          let thumb=1,index=1,low=1,lid=1,cup=1
          for(const part of hands[key]){
            body.getVertexPosition(part.index,v)
            v.y+=rise
            if(Math.hypot(v.x,v.z-.603)<.366)low=Math.min(low,v.y-.753)
            if(desktop&&piece.visible){
              const y=v.y-.753,z=v.z-.369,x=v.x
              lid=Math.min(lid,Math.max(Math.abs(x)-.144,Math.abs(z)-.093,y-.019))
              if(action==='laptop')lid=Math.min(lid,Math.max(Math.abs(x)-.144,Math.abs(y-.099)-.093,Math.abs(z-.084-(y-.012)*.217)-.005))
            }
            if(drink){
              const {x,y,z}=drink.position
              cup=Math.min(cup,Math.max(v.y-y-.149,Math.hypot(v.x-x,v.z-z)-.043))
            }
            if(piece.visible&&n>=1&&n<17){
              u.copy(v).sub(at).applyQuaternion(q)
              const d=Math.max(Math.abs(u.x)-.013,Math.abs(u.y)-.01,Math.abs(u.z)-.015)
              if(part.bone.includes('Finger0'))thumb=Math.min(thumb,d)
              if(part.bone.includes('Finger1'))index=Math.min(index,d)
            }
          }
          if(thumb<1)row.thumb=Math.max(thumb,row.thumb)
          if(index<1)row.index=Math.max(index,row.index)
          row.low=Math.min(low,row.low)
          row.lid=Math.min(lid,row.lid)
          row.cup=Math.min(cup,row.cup)
          if(options.detail&&(n%3===0||angle>74||roll>132||low<-.002))console.log('frame',id,test,n,piece.visible,...[angle,roll,low*1000,cup*1000,lid*1000,thumb*1000,index*1000].map(Math.round))
        }
        for(const k of ['bend','roll','grip','thumb','index','lip','low','cup','lid']){
          row[k]=Math.round(row[k]*(k==='bend'||k==='roll'?1:1000))
        }
        console.log(id,test,...Object.values(row).slice(2,12))
        results.push(row)
        dispose(setting.root)
      }
      person.dispose()
    }
    view?.dispose()
    return results
  },options)
  if(options.stills){
    await mkdir(dir,{recursive:true})
    const layers=[]
    for(const [i,{frames,id,test}] of rows.entries())for(const [j,data] of frames.slice(-6).entries()){
      const input=Buffer.from(data,'base64')
      layers.push({input,left:j*options.size,top:i*options.size})
      await writeFile(dir+'/'+id+'-'+test+'-'+j+'.jpg',input)
    }
    await sharp({create:{width:options.size*6,height:options.size*rows.length,channels:3,background:'#111'}})
      .composite(layers).jpeg({quality:95}).toFile(dir+'/all.jpg')
  }
  for(const row of rows){
    const {frames,...m}=row
    const reason=JSON.stringify(m)
    assert.ok(m.contact>0&&m.grip<=1&&m.thumb<5&&m.index<5,reason)
    assert.ok(m.bend<73&&m.roll<130,reason)
    assert.ok(m.lip<21&&m.low>=-2&&m.cup>=2&&m.lid>=1,reason)
  }
  console.log('Checked',rows.length,'plate-to-mouth cycles.')
}finally{await browser?.close();await server.close()}
