import {barWear} from './barWear'
import {waterStand} from './waterStand'
import {planters} from './planting'
import {relight} from './daylight'
import {readSunlight} from './sunBounce'
import {streetSeason} from './streetSeason'
import {liveSigns} from './liveSigns'
import {dressedShelves} from './larder'
import {stationLOD} from './stationLOD'
import {storefront} from './storefront'
import {enamel} from './enamel'
import {polish,type Steel} from './steel'
import {retail} from './retail'
import {hangLamps} from './pendantLight'
import * as T from 'three'
import {light} from './light'
import {readWindows,roomDaylight,type RoomDaylight} from './windowLight'
import {architecture,surfaces,street} from './interior'
import {makeBar,makeTea} from './bar'
import {liveBar} from './liveBar'
import {liveTea} from './liveTea'
import {ownerTools} from './ownerTools'
import {ownerCheckout,type ServiceView} from './serviceView'
import {applyAO} from './backAO'
import {furnish,type Seat} from './furnish'
import {place,vec,group,warmModel} from './build'
import {chairBank} from './seatShade'
import {stocked} from '../sim/merchandising'
import {fixtures,props,barX,barY,teaX,teaY,teaZ} from './shop'
import {passers} from './passers'
import {createCast} from './cast'
import {minutesPerSecond} from '../sim/hourClock'
import {toolClock} from './toolClock'
import type {Game,Order} from '../sim'
import type {Lens,Stage} from './lens'

export type View='floor'|'bar'|'tea'|'stock'|'kitchen'
export const backroom=(s:string)=>s==='kitchen'||s==='stock'
export function aim(l:Lens,mode:View,guest=false,width=0,height=0){
 const c=l.camera
 c.rotation.order='YXZ'
 const narrow=c.aspect<1
 // The ticket moves below the customer on phones, including nearly
 // square screens. These are CSS viewport units, independent of DPR.
 const bottomSlip=width?width<=760&&(height>560||narrow):narrow
 const off=bottomSlip&&guest&&mode==='floor'
 c.clearViewOffset()
 c.near=.014
 l.config.clip.value.set(.014,70)
 l.config.focus.value=mode==='floor'?1.85:1
 l.config.aperture.value=guest?1.8:1.1
 if(mode==='floor'){
  // Aim past the guest's right shoulder. The door stile passes beside
  // their face and the next customer remains visible to the left.
  c.position.set(guest?-.329:-.103,guest?1.566:1.624,guest?.893:1.38)
  if(guest)c.lookAt(off?.008:.043,1.477,-.884)
  else c.lookAt(.238,1.35,-4.25)
  c.fov=off?57:narrow?74:guest?52:54
  if(off){
    // Keep the eyes below the two rows of controls, with room for
    // dialogue under the chin before the slip starts.
    const offset=height?Math.min(.169,Math.max(.106,.385-157/height)):.169
    c.setViewOffset(1000*c.aspect,1000,0,1000*offset,1000*c.aspect,1000)
  }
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
type RoomView=Stage & Pick<Lens,'camera'|'quality'|'software'>
export async function room(l:RoomView,g:Game,mode:View,softwareShaders=false){
 const root=l.staticRoot,back=backroom(mode)
 l.config.exterior.value=back?2:1
 // Start scan requests while the environment loads, before the
 // synchronous fixture build occupies the rendering thread.
 const lightReady=light(l.scene,back,softwareShaders)
 const windowData=back?null:readWindows()
 const bounced=back?undefined:readSunlight()
 const palette=back?null:surfaces(g.decor.theme,g.decor.design)
 if(palette){
   void chairBank()
   const {foliage}=palette.design
   if(foliage!=='none')warmModel('potted_plant_04')
   if(foliage==='garden')warmModel('fern_02')
   if(stocked(g,'bakery').slice(0,6).some(item=>item.product.base==='croissant'))
     warmModel('croissant')
 }
 const lighting=await lightReady
 let sunlight:Awaited<ReturnType<typeof readSunlight>>
 let field:RoomDaylight|undefined,steel:Steel|undefined
 let block:T.Group|undefined
 let selected:string|undefined,terminal:string|undefined
 let syncDisplays:()=>boolean=()=>false
 let seats:Seat[]=[],colliders:T.Box3[]=[]
 if(!palette){
   const {makeStock,makeKitchen}=await import('./back')
   const r=mode==='kitchen'?makeKitchen(g):makeStock(g)
   colliders=r.userData.colliders
   syncDisplays=r.userData.syncBack??syncDisplays
   root.add(r)
 }else{
   const m=palette
   hangLamps(l,lighting.bounce,m.design)
   const building=group(root),signs=liveSigns(g)
   building.add(architecture(m,l.actors,g.brand),fixtures(m,g,signs.watch,l.actors,()=>terminal??selected))
   const baking=applyAO(building,'mat/house.ao').catch(()=>false)
   block=street(g.day)
   root.add(waterStand(m,g,signs.watch),block,storefront(m,g,signs.watch),dressedShelves(m,g.brand))
   const machine=place(root,enamel(stationLOD(l,makeBar(g.equipment.espresso.level),'espresso'),m.design),barX,barY,0)
   const tea=place(root,stationLOD(l,makeTea(g.equipment.prep.level),'tea'),teaX,teaY,teaZ,Math.PI)
   const [decor,small,display,windows,finish,sun]=await Promise.all([furnish(g.decor.layout,m,g.decor.pieces,false,g.brand),props(m),retail(m,g),windowData,polish(machine,l.config),bounced,baking])
   sunlight=sun
   l.config.solarMap.value=sun?.map??null
   steel=finish
   const coffeeWear=barWear(machine,g.equipment.espresso.condition)
   const teaWear=barWear(tea,g.equipment.prep.condition)
   if(windows)field=roomDaylight(windows,l.config)
   root.add(decor.root,small,display.root)
   syncDisplays=()=>{
     const reprinted=signs.sync()
     const coffee=coffeeWear(g.equipment.espresso.condition)
     const cold=teaWear(g.equipment.prep.condition)
     return display.sync()||reprinted||coffee||cold
   }
   seats=decor.seats
   colliders=[...decor.boxes,
     ...planters(m.design.foliage).map(({x,z,radius:r})=>new T.Box3(vec(x-r,0,z-r),vec(x+r,1.56,z+r))),
     new T.Box3(vec(2.46,0,-.33),vec(3.426,1.39,.34)),
     new T.Box3(vec(-5,0,-.53),vec(2.46,1.47,.54)),
     new T.Box3(vec(-5,0,3.426),vec(5,1.4,4.35)),
     ...(m.design.retail==='none'?[]:[new T.Box3(vec(-5,0,-4.53),vec(-4.49,2.41,-1.9))]),
     new T.Box3(vec(-5,0,-1.83),vec(-4.46,3,1.9))]
 }
 if(!back){
   // Light reflected from the pastry case onto visitors at the register.
   const fill=new T.PointLight(0xfff2e8,.86,3,1.65)
   fill.position.set(.68,1.87,.257)
   l.scene.add(fill)
 }
 const service=back?undefined:liveBar(l.actors,g,barX,barY)
 const cast=back
   ?{sync:(_o?:Order)=>{}, animate:(_dt:number,_playing=true)=>false, dispose:()=>{},stirring:(_id:string)=>false,duty:(_o:Order)=>undefined}
   :createCast(l,g,seats,undefined,field)
 // Start the restored line before the room waits for its last assets.
 // Planning and future phone pickups have nobody to put at the till.
 if(!back&&g.orders.length)cast.sync()
 const infusions=back?undefined:liveTea(l.actors,g,teaX,teaY,teaZ,cast.stirring)
 function setSun(hour=g.time/60){
   if(block)streetSeason(block,g.day)
   relight(l,lighting,hour,g.weather,back,g.day)
   if(sunlight){
     const key=lighting.sun
     sunlight.set(hour)
     l.config.solarTint.value.copy(key.color).multiplyScalar(key.intensity/12.7)
   }
 }
 setSun()
 const outside=back?null:passers(l,g)
 const sample=toolClock()
 const owner=back?undefined:ownerTools(l.actors,g)
 function animate(dt:number,playing=true,speed?:number,visitor?:string,refresh=false,station:ServiceView|''=''){
   const time=sample(g.time,dt,playing,l.quality?speed:undefined,minutesPerSecond(g))
   const active=service?.sync(time)
   const changed=cast.animate(dt,playing,speed,visitor,time)||!!active
   const cold=infusions?.sync(time)
   terminal=station==='payment'?ownerCheckout(g)?.id:undefined
   const hands=owner?.sync(time,station,station?g.orders.find(o=>o.id===selected):undefined)
   return outside?.animate(dt,playing,speed,refresh)||changed||!!cold||!!hands
 }
 function dispose(){
   owner?.dispose()
   service?.dispose()
   infusions?.dispose()
   outside?.dispose()
   cast.dispose()
   field?.dispose()
   sunlight?.dispose()
 }
 function sync(order?:Order){
   selected=order?.id
   cast.sync(order)
 }
 return {sync,animate,dispose,colliders,setSun,syncDisplays,field,steel,duty:cast.duty}
}
