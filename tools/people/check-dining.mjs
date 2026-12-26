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
  if(process.env.DEBUG)page.on('console',m=>console.log(m.text()))
  const options={id:process.env.ID,extra:!!process.env.DESKS}
  const rows=await page.evaluate(async options=>{
    const {makePerson}=await import('/src/world/people.ts')
    const {createGame}=await import('/src/sim/index.ts')
    const {tableDrink,tablePlace}=await import('/src/world/tableware.ts')
    const {dispose}=await import('/src/world/build.ts')
    const {deskHeight}=await import('/src/world/guestMotion.ts')
    const {platePlace}=await import('/src/world/placeSetting.ts')
    const game=createGame(),rows=[]
    const seat={id:'0-0',x:0,z:0,slot:0,yaw:0,height:.48}
    game.decor.layout[0]='bistro'
    for(let id=0;id<16;id++){
      if(options.id&&!options.id.split(',').includes(String(id)))continue
      const p=await makePerson(id,'guest'),{root}=p
      const body=root.getObjectByName('actor_body'),face=root.getObjectByName('actor_head')
      const {skinIndex,skinWeight}=body.geometry.attributes
      const hands=[],sleeves=[]
      for(let i=0;i<skinIndex.count;i++)for(let j=0;j<4;j++){
        if(skinWeight.getComponent(i,j)<.4)continue
        const bone=body.skeleton.bones[skinIndex.getComponent(i,j)].name
        if(options.extra&&bone.endsWith('Forearm'))sleeves.push({index:i})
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
          if(roll>=130&&roll>row.roll)console.log('roll',id,root.userData.pastime,root.userData.drinking,roll)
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
      // During a check-in the handset travels with the right hand.
      // It stays dark on the call and lights up only after switching to text.
      root.userData.pastime='call'
      root.userData.ownerPoint=root.position.clone().set(.42,1.49,1.16)
      const right=root.getObjectByName('RHand')
      const prop=root.getObjectByName('guest-phone')
      const display=prop.getObjectByName('messages')
      const grip=at.clone()
      let high=0,low=Infinity,drift=0,jump=0
      for(let frame=0;frame<120;frame++){
        root.userData.checking=frame>=32&&frame<67
        if(frame===96)root.userData.pastime='phone'
        p.update(1/30,false,false)
        if(frame<30)continue
        root.updateMatrixWorld(true)
        prop.worldToLocal(right.getWorldPosition(v))
        if(frame===30)grip.copy(v)
        drift=Math.max(drift,grip.distanceTo(v))
        if(frame>30)jump=Math.max(jump,prev.distanceTo(prop.position))
        prev.copy(prop.position)
        if(frame<96&&display.visible)throw Error('Lit display during call')
        if(frame===31)high=prop.position.y
        if(frame===62)low=prop.position.y
        if(root.userData.checking&&root.userData.tableVoice!==0)throw Error('Call continuing during check-in')
        if(frame===95&&Math.abs(prop.position.y-high)>.035)throw Error('Call did not resume')
      }
      if(!display.visible||root.getObjectByName('guest-phone')!==prop)throw Error('Handset changed')
      Object.assign(row,{drift,jump,lowered:high-low})
      const tasks=options.extra?['break','laptop','read','phone']:['break']
      for(const action of tasks)for(const product of ['latte-hot','matcha-iced','espresso-hot']){
        const dish=tableDrink(game.decor,seat,game.products.find(p=>p.id===product),action)
        const iced=product==='matcha-iced',s=dish.scale.x
        const cup=dish.getObjectByName('vessel')
        Object.assign(root.userData,{pastime:action,drink:dish})
        const seed=(Math.sin(1.73+id*5.187)+1)/2
        const desk=action==='laptop'||action==='read'
        const delay=desk?6.3+4.2*seed:1.22+2.63*seed
        p.update(delay,false,false)
        let faceGap=1,handGap=1,slip=0,clearance=1,flex=0,near=0
        const prop=root.getObjectByName('guest-'+action)
        for(let t=0;t<90;t++){
          p.update(.05,false,false)
          trackRoll()
          root.updateMatrixWorld(true)
          dish.updateMatrixWorld(true)
          elbow.getWorldPosition(v)
          wrist.getWorldPosition(u)
          knuckle.getWorldPosition(dir)
          const bend=dir.sub(u).angleTo(u.clone().sub(v))*180/Math.PI
          flex=Math.max(flex,bend)
          row.bend=Math.max(bend,row.bend)
          if(t<13||t>71)continue
          cup.getWorldQuaternion(q).invert()
          cup.getWorldPosition(at)
          u.sub(at).applyQuaternion(q)
          if(t===13)prev.copy(u)
          slip=Math.max(slip,prev.distanceTo(u))
          row.slip=Math.max(row.slip,slip)
          if(prop){
            const w=root.position.clone(),recip=prop.quaternion.clone().invert()
            const radius=(iced?.042:.047)*s
            for(const h of [radius,(iced?.149:.075)*s*.88]){
              w.set(0,h,0).applyQuaternion(cup.getWorldQuaternion(angle)).add(at)
              w.y-=rise
              w.sub(prop.position).applyQuaternion(recip)
              const {x,y,z}=w
              if(desk){
                const gap=Math.max(Math.abs(x)-.143,y-.021,Math.abs(z)-.093)-radius
                clearance=Math.min(clearance,gap)
                if(action==='laptop'){
                  const lid=Math.max(Math.abs(x)-.144,Math.abs(y-.099)-.093,Math.abs(z-.084-(y-.012)*.217)-.005)-radius
                  if(lid<clearance){clearance=lid;near=t}
                }
              }else{
                const phone=Math.max(Math.abs(x)-.037,Math.abs(y)-.077,Math.abs(z)-.006)-radius
                if(phone<clearance){clearance=phone;near=t}
              }
            }
          }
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
        if(options.extra)console.log('sip',id,action,product,'slip, gap, face, flex, clearance, time',...[slip,handGap,faceGap,flex,clearance,near].map((x,i)=>Math.round(x*(i===3||i===5?1:1000))))
        if(prop)row.clearance=Math.min(row.clearance??1,clearance)
        row.wall=Math.min(row.wall,handGap)
        row.face=Math.min(row.face,faceGap)
        row.lipGap=Math.max(row.lipGap,faceGap)
        if(handGap<.004)row.contacts++
        dispose(dish)
      }
      // The two seats in this fixture exercise opposite preferred hands.
      // Sample the skin over the rim and a full-sized saucer at rest,
      // through a gesture, then again after both hands settle.
      if(options.extra){
        Object.assign(root.userData,{customer:'Eli',pastime:'chat',company:true,drink:undefined})
        const skin=hands.concat(sleeves)
        let rest=0,rim=1,plate=1
        for(const shape of ['round','oval','square','stool']){
          const stool=shape==='stool',oval=shape==='oval'
          const furniture=stool?'stool':'bistro',seatHeight=stool?.74:.48
          Object.assign(root.userData,{oval,furniture,seatHeight})
          const top=deskHeight(furniture,root.userData.rig,seatHeight)
          const place=tablePlace(furniture,seat,'chat')
          const pastry=platePlace(furniture,seat,'chat')
          // In local coordinates the stool is 397 mm from the center of
          // a 440 mm deep bar. Square also covers the long shared table.
          const inside=(x,z)=>shape==='square'?z>.234:stool?z>.177:Math.hypot(x,(z-.603)/(oval?.8:1))<.369
          for(const member of [0,1]){
            root.userData.member=member
            const active=member?wrist:right,waiting=member?right:wrist
            let moving=0,idle=0,start=0,still=0
            for(let t=0;t<24;t++){
              const effort=t>=8&&t<14?1:0
              root.userData.turn={member,voice:effort,gesture:effort,nod:0}
              p.update(.085,false,false)
              if(t<5)continue
              trackRoll()
              root.updateMatrixWorld(true)
              const floor=[1,1]
              for(const {index,left} of skin){
                body.getVertexPosition(index,v)
                if(inside(v.x,v.z)){
                  rim=Math.min(rim,v.y-top)
                  if(left!==undefined)floor[+left]=Math.min(floor[+left],v.y-top)
                }
                const edge=Math.min(Math.hypot(v.x-place.x,v.z-place.z),Math.hypot(v.x-pastry.x,v.z-pastry.z))-.077
                plate=Math.min(plate,Math.max(edge,v.y-top-.016))
              }
              if(t===7||t===23)rest=Math.max(rest,...floor)
              const lift=active.getWorldPosition(u).y,other=waiting.getWorldPosition(v).y
              if(t===5){start=lift;still=other}
              moving=Math.max(moving,lift-start)
              idle=Math.max(idle,Math.abs(other-still))
            }
            if(moving<.068||idle>.006)throw Error('Unexpected wrist movement '+JSON.stringify({id,member,shape,moving,idle}))
          }
        }
        Object.assign(row,{rest,rim,plate})
      }
      rows.push(row)
      p.dispose()
    }
    return rows
  },options)
  if(process.env.DEBUG)console.table(rows)
  for(const r of rows){
    const reason=JSON.stringify(r)
    assert(r.slip<.001&&r.wall>-.001&&r.bend<73,reason)
    assert(r.roll<130,reason)
    assert(r.drift<.001&&r.jump<.053&&r.lowered>.24&&r.lowered<.34,reason)
    assert(r.lipGap<.006&&r.face>-.002,reason)
    assert(r.hand>-.004&&r.drink>.006&&r.low>-.003,reason)
    if(options.extra){
      assert(r.clearance>=.002,reason)
      assert(r.rest<.004&&r.rim>-.002&&r.plate>.006,reason)
    }
    assert(r.eyes<15&&r.contacts===(options.extra?16:7),reason)
  }
  console.log('Checked',rows.length,'guest rigs at laptops, reading, taking calls and texting, with',rows.length*(options.extra?12:3),'full sip cycles.')
}finally{await browser?.close();await server.close()}
