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
