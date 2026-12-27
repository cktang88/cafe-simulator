import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {conversationView} from './conversationView'
import type {Lens} from './lens'

test('the speaker fits beside a receipt and leaving the conversation restores the exact walk position',()=>{
 const camera=new T.PerspectiveCamera(65,1.5,.014,70)
 camera.rotation.order='YXZ'
 camera.position.set(.073,1.623,1.38)
 camera.lookAt(.16,1.326,-5)
 const actors=new T.Group(),speaker=new T.Group()
 speaker.userData={customer:'Ethan',member:0,activity:'waiting',rig:'m'}
 speaker.position.set(0,0,-.88)
 actors.add(speaker)
 const config={focus:{value:2.45},aperture:{value:.54}} as Lens['config']
 const view=conversationView({camera,actors,config})
 const before=camera.clone()
 for(const [w,h] of [[952,610],[320,640],[1920,1080],[790,891],[1450,900],[895,588]]){
   camera.aspect=w/h
   assert(view.frame('Ethan',w,h,true))
   assert(!view.frame('Ethan',w,h,true))
   camera.updateMatrixWorld()
   const face=new T.Vector3(0,1.635,-.88).project(camera)
   const x=w*(1+face.x)/2,y=h*(1-face.y)/2
   assert(x>=w*.22&&x<=w*.51)
   if(w>740)assert(x<w-Math.min(434,w*.44)-.075*w)
   else assert(y<h*.28)
   assert(y>48)
 }
 assert(view.restore())
 assert.equal(config.aperture.value,.54)
 assert.equal(config.focus.value,2.45)
 assert.deepEqual(camera.position,before.position)
 assert.deepEqual(camera.quaternion.toArray(),before.quaternion.toArray())
 assert.equal(camera.fov,before.fov)
 assert.equal(camera.view,null)
 assert.equal(camera.rotation.order,'YXZ')
})

test('a turn toward the owner animates only the addressed customer on a held clock',async()=>{
 const {createGame,openDay}=await import('../sim')
 const {createCast}=await import('./cast')
 const {arrive}=await import('../sim/customers')
 const g=createGame(65)
 openDay(g)
 for(let i=0;i<9&&g.orders.length<2;i++)arrive(g)
 assert(g.orders.length>1)
 const camera=new T.PerspectiveCamera()
 camera.position.set(0,1.6,1)
 camera.lookAt(0,1.6,-1)
 const actors=new T.Group()
 const cast=createCast({actors,camera,software:false,quality:true},g,[],async()=>{
   const root=new T.Group()
   return {root,dispose:()=>{},update(dt,_walking,talking){
     root.userData.age=(root.userData.age||0)+dt
     root.userData.answered||=talking&&dt>0
   }}
 })
 const [first,other]=g.orders
 const before=structuredClone(g)
 cast.sync(first)
 await Promise.resolve()
 for(let i=0;i<44;i++)cast.animate(.05,false,1,first.customer)
 const guest=actors.children.find(a=>a.userData.customer===first.customer)!
 const idle=actors.children.find(a=>a.userData.customer===other.customer)!
 assert(guest.userData.answered)
 assert(guest.userData.age>1)
 assert.equal(idle.userData.age,0)
 assert.deepEqual(g,before)
 const age=guest.userData.age
 cast.animate(.05,false,1)
 assert.equal(guest.userData.age,age)
 assert(!guest.userData.checking)
 cast.dispose()
})

test('a seated guest, laptop and fresh water fit beside the slip from either approach',async()=>{
 const {seating,local}=await import('./seating')
 const {waterPlace}=await import('./placeSetting')
 const {tablePlace}=await import('./tableware')
 const camera=new T.PerspectiveCamera(65,1.5,.014,70)
 const actors=new T.Group(),customer=new T.Group()
 actors.add(customer)
 const config={focus:{value:2.45},aperture:{value:.54}} as Lens['config']
 const view=conversationView({camera,actors,config})
 for(const furniture of ['bistro','communal','stool','bench','sofa']){
  for(const chair of seating([furniture])[0].seats){
   for(const side of [-1,1]){
    const player=local(chair,1.15*side,-.24)
    customer.position.set(chair.x,chair.height-.48+.018,chair.z)
    customer.rotation.y=chair.yaw
    customer.userData={customer:'Carmen',rig:'f',seat:chair.id,member:0,activity:'seated',furniture}
    camera.position.set(player.x,1.615,player.z)
    camera.lookAt(chair.x,1.26,chair.z)
    const original=camera.clone()
    for(const [w,h] of [[900,600],[393,852],[1280,720],[768,1024],[741,561],[568,320],[667,375],[460,390]]){
     camera.aspect=w/h
     assert(view.frame('Carmen',w,h,true))
     assert.equal(view.speaker,'Carmen')
     camera.updateMatrixWorld()
     const localEye=local(chair,.048*side,.15)
     const face={...localEye,y:customer.position.y+1.269}
     const water=waterPlace(furniture,chair)
     const glass={...water,y:water.y+.066}
     const coffee=tablePlace(furniture,chair,'laptop')
     const drink={...coffee,y:coffee.y+.056}
     for(const [key,point] of Object.entries({face,glass,drink})){
      const p=new T.Vector3().copy(point).project(camera)
      const x=(1+p.x)/2,y=(1-p.y)/2
      const note=JSON.stringify({furniture,key,seat:chair.id,w,h,side,x,y})
      const short=h<=560
      const right=short?1-(Math.max(270,.57*w)+8)/w:w<741?.965:.522
      assert(x>.035&&x<right,note)
      assert(y>.072&&y<(w<741&&!short?.52:.958),note)
     }
    }
    customer.userData.activity='rising'
    assert(view.frame('Carmen',741,561,true))
    assert.equal(view.speaker,'')
    assert.deepEqual(camera.position,original.position)
    assert.deepEqual(camera.quaternion.toArray(),original.quaternion.toArray())
   }
  }
 }
})

test('wall seats and busy corner tables keep a clear view inside the building',async()=>{
 const {seating,local}=await import('./seating')
 const camera=new T.PerspectiveCamera(65,1.5,.014,70)
 const actors=new T.Group(),customer=new T.Group()
 const config={focus:{value:2.45},aperture:{value:.54}} as Lens['config']
 const view=conversationView({camera,actors,config})
 for(const item of ['bistro','communal','stool','bench','sofa'])for(let turns=0;turns<4;turns++){
   for(const table of seating(Array(12).fill(item),Array(12).fill({turns})))for(const seat of table.seats){
     actors.clear()
     actors.add(customer)
     customer.position.set(seat.x,seat.height-.48+.018,seat.z)
     customer.rotation.y=seat.yaw
     customer.userData={customer:'Vera',rig:'f',seat:seat.id,member:0,activity:'seated',furniture:item}
     for(const other of table.seats){
       if(other===seat)continue
       const friend=new T.Group()
       friend.userData={customer:'Vera',member:1,activity:'seated'}
       friend.position.set(other.x,customer.position.y,other.z)
       actors.add(friend)
     }
     for(const side of [-1,1]){
       const approach=local(seat,side*1.1,.25)
       camera.position.set(approach.x,1.61,approach.z)
       assert(view.frame('Vera',900,600,true))
       const {x,z}=camera.position
       const note=JSON.stringify({item,seat:seat.id,turns,side,x,z})
       assert(x>=-4.361&&x<=4.751&&z>=-7.741&&z<=-.629,note)
       assert(Math.hypot(x-seat.x,z-seat.z)>1.32,note)
       for(const friend of actors.children.slice(1)){
         const {x:fx,z:fz}=friend.position
         assert(Math.hypot(x-fx,z-fz)>.32,note)
       }
       view.restore()
     }
   }
 }
})

test('the barista can address a guest at any place in a busy queue or at pickup',async()=>{
 const {lane}=await import('./castPath')
 const camera=new T.PerspectiveCamera(65,1.55,.014,70)
 camera.position.set(-.329,1.566,.893)
 const config={focus:{value:1.85},aperture:{value:1.8}} as Lens['config']
 const actors=new T.Group(),view=conversationView({camera,actors,config})
 for(let i=0;i<8;i++){
   const a=new T.Group()
   const {x,z,yaw}=lane(i)
   a.position.set(x,0,z)
   a.rotation.y=yaw
   a.userData={customer:'Guest '+i,member:0,activity:'waiting',rig:i%2?'m':'f'}
   actors.add(a)
 }
 const line=[...actors.children]
 function extra(customer:string,x:number,z:number,rig:string){
   const a=new T.Group()
   a.userData={customer,member:0,activity:'waiting',rig}
   a.position.set(x,0,z)
   actors.add(a)
   return a
 }
 for(const pickup of [false,true]){
   if(pickup){
     line.push(extra('Picking up',.624,-.91,'f'))
     extra('Cashier',.805,.994,'m')
     extra('Milk',-.819,.994,'f')
   }
   for(const guest of line)for(const [w,h] of [[900,600],[393,852],[1280,720],[741,561],[667,375],[568,320],[460,390]]){
     camera.aspect=w/h
     const who=guest.userData.customer
     assert.ok(view.frame(who,w,h,false))
     camera.updateMatrixWorld()
     const start=guest.position.clone()
     const ray=camera.position.clone().sub(start)
     ray.y=0
     const distance=ray.length()
     ray.normalize()
     const at=camera.position
     const reason=JSON.stringify({who,pickup,w,h,eye:at.toArray()})
     assert.ok(at.z> -7.61&&Math.abs(at.x)<4.61&&Math.abs(at.z)>.62,reason)
     assert.ok(distance>=1.16&&distance<2.1,reason)
     for(const other of actors.children){
       if(other===guest)continue
       const delta=other.position.clone().sub(start)
       const range=delta.dot(ray)
       if(range>.19&&range<distance+.28){
         assert.ok(Math.abs(delta.x*ray.z-delta.z*ray.x)>.371,reason)
       }
     }
     const eye=guest.userData.rig==='m'?1.638:1.573
     for(const side of [-.104,.104]){
       const p=new T.Vector3(start.x+side,eye,start.z+.099).project(camera)
       const x=(p.x+1)*.5,y=(1-p.y)*.5
       if(h<=560){
         assert.ok(x>.04&&w*x<w-Math.max(270,.57*w)-8,reason)
         assert.ok(y>.18&&y<.55,reason)
         // A bare sliver above the card could pass a collision test.
         // Require enough detail for the speaking expression to read.
         const brow=new T.Vector3(start.x+side,eye+.073,start.z+.099).project(camera)
         assert.ok((brow.y-p.y)*h/2>20,reason)
       }else{
         assert.ok(x>.055&&x<(w<741?.945:.514),reason)
         assert.ok(y>.095&&y<(w<741?.39:.55),reason)
       }
     }
     if(guest===line[0])assert.ok(Math.abs(at.x)>.289,reason)
     view.restore()
   }
 }
})
