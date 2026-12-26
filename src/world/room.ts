import * as T from 'three'
import {light} from './light'
import {architecture,surfaces,street} from './interior'
import {makeBar,makeTea} from './bar'
import {applyAO} from './backAO'
import {furnish,type Seat} from './furnish'
import {place,shade,vec,group} from './build'
import {fixtures,props,barX,barY,teaX,teaY,teaZ} from './shop'
import {makePerson,type Person,type Role} from './people'
import {onDuty,type Game,type Order} from '../sim'
import type {Lens} from './lens'

export type View='floor'|'bar'|'tea'|'stock'|'kitchen'
export const backroom=(s:string)=>s==='kitchen'||s==='stock'
export function aim(l:Lens,mode:View,guest=false){
 const c=l.camera
 c.rotation.order='YXZ'
 const narrow=c.aspect<1,off=narrow&&guest&&mode==='floor'
 c.clearViewOffset()
 c.near=.014
 l.config.clip.value.set(.014,70)
 l.config.focus.value=mode==='floor'?1.85:1
 l.config.aperture.value=guest?3.5:1.1
 if(mode==='floor'){
  c.position.set(.004,guest?1.545:1.514,guest?.887:1.386)
  c.lookAt(.005,guest?1.39:1.34,-5)
  c.fov=off?57:narrow?74:guest?52:58
  if(off)c.setViewOffset(1000*c.aspect,1000,0,177,1000*c.aspect,1000)
  else if(guest)c.setViewOffset(1000*c.aspect,1000,74*c.aspect,0,1000*c.aspect,1000)
 }else if(mode==='bar'){
   c.position.set(barX,1.471,narrow?1.37:1.03)
   c.lookAt(barX,1.28,0);c.fov=narrow?71:51
 }else if(mode==='tea'){
   c.position.set(teaX,1.453,teaZ-(narrow?1.32:.986))
   c.lookAt(teaX,1.084,teaZ);c.fov=narrow?75:50
 }else{
   c.position.set(0,1.58,1.85);c.lookAt(0,1.25,-1.25);c.fov=narrow?81:62
 }
 c.updateProjectionMatrix()
}
type Actor={character?:Person,id:number,role:Role,x:number,z:number,yaw:number,y:number,age:number,ready?:boolean,patience?:number,primary?:boolean}
export async function room(l:Lens,g:Game,mode:View){
 const root=l.staticRoot,back=backroom(mode)
 const lighting=await light(l.scene,back)
 let seats:Seat[]=[],colliders:T.Box3[]=[]
 if(back){
   const {makeStock,makeKitchen}=await import('./back')
   const r=mode==='kitchen'?makeKitchen(g):makeStock(g)
   colliders=r.userData.colliders
   root.add(r)
 }else{
   const m=surfaces(g.decor.theme)
   const building=group(root)
   building.add(architecture(m,l.actors),fixtures(m,g))
   const baking=applyAO(building,'mat/house.ao').catch(()=>false)
   root.add(street())
   place(root,makeBar(),barX,barY,0)
   place(root,makeTea(),teaX,teaY,teaZ,Math.PI)
   const [decor,small]=await Promise.all([furnish(g.decor.layout,m),props(m),baking])
   root.add(decor.root,small)
   seats=decor.seats
   colliders=[...decor.boxes,
     new T.Box3(vec(-5,0,-.53),vec(2.46,1.47,.54)),
     new T.Box3(vec(-5,0,3.426),vec(5,1.4,4.35)),
     new T.Box3(vec(-5,0,-1.83),vec(-4.46,3,1.9))]
 }
 if(!back){
   // Light reflected from the pastry case onto visitors at the register.
   const fill=new T.PointLight(0xfff2e8,1.13,3,1.65)
   fill.position.set(.68,1.87,.257)
   l.scene.add(fill)
 }
 const crowd=new Map<string,Actor>()
 let dirty=true,alive=true
 function sync(o?:Order){
   const keep=new Set<string>()
   const want=(key:string,data:Omit<Actor,'character'|'age'>)=>{
     keep.add(key)
     const h=crowd.get(key)
     if(h){Object.assign(h,data);return}
     const a:Actor={...data,age:0}
     crowd.set(key,a)
     void makePerson(a.id,a.role).then(p=>{
       if(!alive||crowd.get(key)!==a){p.dispose();return}
       a.character=p
       shade(p.root,0,.002,0,.95,.66,.47)
       l.actors.add(p.root);dirty=true
     }).catch(err=>console.warn('Guest model unavailable',err))
   }
   if(!back){
    if(o){
     const line=[o,...g.orders.filter(q=>q.id!==o.id)].slice(0,l.quality?4:2)
     line.forEach((q,i)=>want(q.id,{id:q.portrait,role:'guest',x:i%2?.552:i?-.52:0,y:0,z:-.829-i*.877,yaw:i?-.17:0,ready:q.status==='ready',patience:1-(g.time-q.arrivedAt)/q.patience,primary:!i}))
    }
    let slot=0
    for(const person of g.guests){
     if(!seats[slot]||slot>=(l.quality?5:2))break
     const s=seats[slot++]
     want('seat'+person.customer,{id:person.portrait,role:'seated',x:s.x,z:s.z,y:0,yaw:s.yaw})
    }
    let i=0
    g.staff.forEach((person,id)=>{
     if(!person.hired||g.phase!=='planning'&&!onDuty(g,person))return
     const x=[-2.28,1.7,-.98][i++]
     want('staff'+id,{id,role:'staff',x,y:0,z:1.033,yaw:Math.PI})
    })
   }
   for(const [key,o] of crowd)if(!keep.has(key)){
    o.character?.dispose();crowd.delete(key);dirty=true
   }
 }
 function animate(dt:number,animate=true){
   let changed=dirty
   for(const a of crowd.values()){
    const p=a.character
    if(!p||!dirty&&!animate)continue
    const v=p.root
    if(a.age===0){
      v.position.set(a.x,a.y,a.z-(a.role==='guest'&&animate?1.29:0))
      v.rotation.y=a.yaw
    }
    a.age+=dt
    const dx=a.x-v.position.x,dz=a.z-v.position.z
    const distance=Math.sqrt(dx**2+dz**2)
    const walking=distance>.05
    const step=Math.min(1,dt*1.36/Math.max(.001,distance))
    v.position.x+=step*dx;v.position.z+=step*dz
    v.rotation.y=T.MathUtils.damp(v.rotation.y,walking?Math.atan2(dx,dz):a.yaw,10,dt)
    v.userData.patience=a.patience??1
    v.userData.ready=a.ready??false
    p.update(dt,walking,!!a.primary&&a.age>1&&a.age<3.8&&!a.ready)
    changed=true
   }
   dirty=false
   return changed
 }
 function setSun(){
   const hour=g.time/60
   const late=1-T.MathUtils.smoothstep(Math.min(hour-4.4,20.5-hour),0,2.9)
   const factor=g.weather==='Rain'?.1:g.weather==='Overcast'?.38:1
   lighting.sun.intensity=(back?9.21:6.9)*(1-late)*factor
   lighting.sun.color.set(g.weather==='Rain'?0xbbd3ff:hour>16?0xffb275:0xffdfb1)
   if(!back){
    lighting.sun.position.set(5,1.64+.57*Math.max(0,Math.sin((hour-6)*Math.PI/12)),-2.24+(hour-7)*.345).multiplyScalar(3.8)
   }
   lighting.sky.color.set(g.weather==='Rain'||g.weather==='Overcast'?0xb5d0ff:0xffefde)
   l.config.night.value=late
   l.config.rain.value=g.weather==='Rain'?1:0
   l.scene.environmentIntensity=(back?.48:.535)*(1-.46*late)
   l.scene.fog=new T.FogExp2(late>.5?0x2d3647:g.weather==='Rain'?0xb3c1cb:0xffdfb5,g.weather==='Rain'?.056:.024)
 }
 setSun()
 return {sync,animate,colliders,setSun,dispose:()=>{
   alive=false
   for(const a of crowd.values())a.character?.dispose()
   crowd.clear()
 }}
}
