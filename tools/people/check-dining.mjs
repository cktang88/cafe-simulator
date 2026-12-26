// Run with node tools/people/check-dining.mjs. Uses actual GLB joint curves
// and deformed skin triangles. No WebGL renderer or room assembly needed.
import {strict as assert} from 'node:assert'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const server=await createServer({logLevel:'error',cacheDir:'node_modules/.vite-dining',
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-webgl']})
  const page=await browser.newPage()
  await page.route('**/__dining',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Visit</title>'}))
  await page.goto(new URL('/__dining',server.resolvedUrls.local[0]).href)
  const rows=await page.evaluate(async()=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {tableDrink,tablePlace}=await import('/src/world/tableware.ts')
    const {dispose}=await import('/src/world/build.ts')
    const {deskHeight}=await import('/src/world/guestMotion.ts')
    const game=createGame(),rows=[]
    const seat={id:'0-0',x:0,z:0,slot:0,yaw:0,height:.48}
    game.decor.layout[0]='bistro'
    for(let id=0;id<16;id++){
      const p=await makePerson(id,'guest'),{root}=p
      const body=root.getObjectByName('actor_body'),face=root.getObjectByName('actor_head')
      const {skinIndex,skinWeight}=body.geometry.attributes
      const hands=[]
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        if(skinWeight.getComponent(i,j)<.4)continue
        const bone=body.skeleton.bones[skinIndex.getComponent(i,j)].name
        if(!/Hand|Finger/.test(bone))continue
        hands.push({index:i,left:bone[0]==='L'})
        break
      }
      const v=root.position.clone(),u=v.clone(),target=v.clone(),dir=v.clone(),at=v.clone(),prev=v.clone()
      const q=root.quaternion.clone(),angle=q.clone()
      const eyes=['LEye','REye'].map(k=>root.getObjectByName(k))
      const elbow=root.getObjectByName('LForearm'),wrist=root.getObjectByName('LHand')
      const forearms=[elbow,root.getObjectByName('RForearm')]
      const trackRoll=()=>{
        for(const {quaternion:{x,w}} of forearms){
          const roll=Math.abs(Math.atan(x/w))*360/Math.PI
          row.roll=Math.max(row.roll,roll)
        }
      }
      const knuckle=root.getObjectByName('LFinger2')
      const rise=root.userData.rig==='f'?.018:.007
      root.position.y=rise
      Object.assign(root.userData,{seatHeight:.48,seated:1,furniture:'bistro',ready:true})
      const top=deskHeight('bistro',root.userData.rig,.48)
      const row={id,slip:0,wall:1,lipGap:0,face:1,bend:0,low:1,drink:1,eyes:0,hand:1,contacts:0,roll:0}
      for(const kind of ['laptop','read','call','phone']){
        root.userData.pastime=kind
        const place=tablePlace('bistro',seat,kind)
        const mobile=kind==='call'||kind==='phone'
        let gap=1
        for(let step=0;step<42;step++){
          p.update(.12,false,false)
          if(step<10)continue
          trackRoll()
          root.updateMatrixWorld(true)
          const prop=root.getObjectByName('guest-'+(mobile?'phone':kind))
          q.copy(prop.quaternion).invert()
          target.copy(prop.position)
          target.y+=rise
          if(kind==='laptop'){target.y+=.111;target.z+=.11}
          if(kind==='read')target.y+=.019
          if(kind!=='call')for(const eye of eyes){
            v.copy(target).sub(eye.getWorldPosition(u))
            dir.set(1,0,0).applyQuaternion(eye.getWorldQuaternion(angle))
            row.eyes=Math.max(row.eyes,dir.angleTo(v)*180/Math.PI)
          }
          for(const {index,left} of hands){
            body.getVertexPosition(index,v)
            const dist=Math.hypot(v.x-place.x,v.z-place.z)
            if(v.y<top+.146&&v.y>top)row.drink=Math.min(row.drink,dist-.05)
            if(Math.hypot(v.x,v.z-.603)<.369)row.low=Math.min(row.low,v.y-top)
            u.copy(v).sub(prop.position).applyQuaternion(q)
            const {x,y,z}=u
            if(mobile){
              if(!left)gap=Math.min(gap,Math.max(Math.abs(x)-.037,Math.abs(y)-.077,Math.abs(z)-.005))
            }else if(Math.abs(x)<.14&&Math.abs(z)<.09){
              gap=Math.min(gap,y-(kind==='laptop'?.015:.022))
            }
          }
        }
        row.hand=Math.min(row.hand,gap)
        if(gap<.009)row.contacts++
      }
      for(const product of ['latte-hot','matcha-iced','espresso-hot']){
        const dish=tableDrink(game.decor,seat,game.products.find(p=>p.id===product),'break')
        const iced=product==='matcha-iced',s=dish.scale.x
        const cup=dish.getObjectByName('vessel')
        Object.assign(root.userData,{pastime:'break',drink:dish})
        const delay=1.22+2.63*(Math.sin(1.73+id*5.187)+1)/2
        p.update(delay,false,false)
        let faceGap=1,handGap=1
        for(let t=0;t<90;t++){
          p.update(.05,false,false)
          trackRoll()
          root.updateMatrixWorld(true)
          dish.updateMatrixWorld(true)
          elbow.getWorldPosition(v)
          wrist.getWorldPosition(u)
          knuckle.getWorldPosition(dir)
          const bend=dir.sub(u).angleTo(u.clone().sub(v))*180/Math.PI
          row.bend=Math.max(bend,row.bend)
          if(t<13||t>71)continue
          cup.getWorldQuaternion(q).invert()
          cup.getWorldPosition(at)
          u.sub(at).applyQuaternion(q)
          if(t===13)prev.copy(u)
          row.slip=Math.max(row.slip,prev.distanceTo(u))
          for(const {index,left} of hands){
            if(!left)continue
            body.getVertexPosition(index,v)
            v.y+=rise
            u.copy(v).sub(at).applyQuaternion(q)
            const {x,y,z}=u
            const radius=iced?.031+.011*y/.149:.03+.017*Math.min(1,Math.max(0,(y-.005)/.045))
            const d=Math.max(.005-y,y-(iced?.149:.075)*s,Math.hypot(x,z)-radius*s)
            handGap=Math.min(handGap,d)
          }
          if(t<30||t>56||t%2)continue
          for(let i=0;i<face.geometry.attributes.position.count;i++){
            face.getVertexPosition(i,v)
            v.y+=rise
            u.copy(v).sub(at).applyQuaternion(q)
            const {x,y,z}=u
            const d=Math.max(.005-y,y-(iced?.149:.075)*s,Math.hypot(x,z)-(iced?.042:.047)*s)
            faceGap=Math.min(faceGap,d)
          }
        }
        if(cup.position.length()>.0001)throw new Error('Failed to return '+product)
        row.wall=Math.min(row.wall,handGap)
        row.face=Math.min(row.face,faceGap)
        row.lipGap=Math.max(row.lipGap,faceGap)
        if(handGap<.004)row.contacts++
        dispose(dish)
      }
      rows.push(row)
      p.dispose()
    }
    return rows
  })
  if(process.env.DEBUG)console.table(rows)
  for(const r of rows){
    const reason=JSON.stringify(r)
    assert(r.slip<.001&&r.wall>-.001&&r.bend<73,reason)
    assert(r.roll<130,reason)
    assert(r.lipGap<.006&&r.face>-.002,reason)
    assert(r.hand>-.004&&r.drink>.006&&r.low>-.003,reason)
    assert(r.eyes<15&&r.contacts===7,reason)
  }
  console.log('Checked all 16 guest rigs at laptops, reading, taking calls and texting, with 48 full sip cycles.')
}finally{await browser?.close();await server.close()}
