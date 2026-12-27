import {barWear} from './barWear'
import {waterStand} from './waterStand'
import {relight} from './daylight'
import {dressedShelves} from './larder'
import {stationLOD} from './stationLOD'
import * as T from 'three'
import type {Game} from '../sim'
import type {Plan} from '../sim/renovation'
import type {Detail,InteriorDesign} from '../sim/design'
import {light} from './light'
import {architecture,surfaces,street} from './interior'
import {storefront} from './storefront'
import {makeBar,makeTea} from './bar'
import {enamel} from './enamel'
import {polish} from './steel'
import {applyAOBytes,bounceData} from './backAO'
import {furnish} from './furnish'
import {hangLamps} from './pendantLight'
import {dispose,place,group} from './build'
import {ready} from './readiness'
import {fixtures,props,barX,barY,teaX,teaY,teaZ} from './shop'
import {retail} from './retail'
import type {Lens} from './lens'

// Cache the expensive station models, street and product displays separately.
// A chair edit should never reload the kitchen, change the menu, or start a
// fresh renderer. Static block order matches tools/bakeRoom.mts exactly.
const common:Detail[]=['wood','trim','timber','sheen','fittings','iron','metal','ceramic','panels','paper','accent']
const walls:Detail[]=[...common,'foliage','arrangement','ceiling','wall','walls','overhead','mullions','windowArc','aisle','aisleWidth','aisleTint','dressing','curtain','privacy','floor','tile','contrast',
  'grout','tileWidth','joint','tileAngle','art','sconce','wallLight','retail','bulb','brightness','shade','diameter','drop','motif','ink','lettering']
const cabinetry:Detail[]=[...common,'facing','worktop','backsplash','contrast','grout','tileWidth','joint',
  'counter','edge','rug','foliage','board','ink','lettering','motif','bulb','brightness','shade','diameter','drop']
const furnishings:Detail[]=[...common,'tabletop','topTint','edging','worktop','counter',
  'tileWidth','grout','joint','contrast','chair','base','bend','corner','thickness','table','textile','upholstery',
  'arrangement','quilting','bulb','brightness','shade','diameter','drop','ink','lettering','motif',
  'mullions','windowArc','dressing','privacy']
const printing:Detail[]=[...common,'retail','ink','lettering','motif']

function update(root:T.Group,child:T.Group){
  for(const prev of [...root.children])dispose(prev)
  root.add(child)
}
const lightingStudies={
  morning:[7,'Sunny'],midday:[12,'Sunny'],rain:[11,'Rain'],sunset:[18.42,'Sunny'],night:[20.5,'Sunny'],
} as const
export type LightingStudy=keyof typeof lightingStudies

export function fitOut(lens:Lens,g:Game){
  const root=lens.staticRoot
  const lighting=light(lens.scene,false,lens.software)
  const sun=lighting.then(l=>{
    relight(lens,l,7,'Sunny',false,g.day)
    return l
  })
  const baking=bounceData('mat/house.ao').catch(()=>null)
  const building=group(root)
  const shell=group(building),bar=group(building)
  const pantry=group(root),seats=group(root),plants=group(root),display=group(root),facade=group(root)
  const machine=place(root,stationLOD(lens,makeBar(g.equipment.espresso.level),'espresso'),barX,barY,0)
  const tea=place(root,stationLOD(lens,makeTea(g.equipment.prep.level),'tea'),teaX,teaY,teaZ,Math.PI)
  barWear(tea,g.equipment.prep.condition)
  let mirror:ReturnType<typeof polish>|undefined
  root.add(street(g.day))
  const fill=new T.PointLight(0xfff2e8,.86,3,1.65)
  fill.position.set(.68,1.87,.257)
  lens.scene.add(fill)
  let previous:Plan|undefined
  let previousDesign:InteriorDesign|undefined
  let closed=false
  let study:LightingStudy='morning'
  async function apply(plan:Plan,light:LightingStudy='morning'){
    if(closed)return false
    const newLight=light!==study
    if(newLight){
      const [hour,weather]=lightingStudies[light]
      const lamps=await sun
      if(closed)return false
      relight(lens,lamps,hour,weather,false,g.day)
      study=light
    }
    if(previous===plan)return newLight
    const d=plan.design
    const changed=(keys:Detail[])=>!previousDesign||keys.some(k=>d[k]!==previousDesign![k])
    const sameSeats=previous?.layout===plan.layout&&previous?.pieces===plan.pieces
    const m=surfaces(g.decor.theme,d)
    const jobs:Promise<unknown>[]=[]
    const replace=(target:T.Group,obj:T.Group)=>closed?dispose(obj):update(target,obj)
    if(changed(walls))replace(shell,architecture(m,undefined,g.brand))
    if(changed(cabinetry))replace(bar,fixtures(m,g).add(waterStand(m,g)))
    if(changed([...printing,'walls','foliage','board','bulb','brightness','wall','awning','windowArc']))replace(facade,storefront(m,g))
    if(changed(['enamel','sheen']))enamel(machine,d)
    mirror??=polish(machine,lens.config).then(steel=>{
      if(!closed)barWear(machine,g.equipment.espresso.condition)
      return steel
    })
    jobs.push(mirror)
    if(!sameSeats||changed(furnishings))
      jobs.push(furnish(plan.layout,m,plan.pieces,true,g.brand).then(f=>replace(seats,f.root)))
    if(changed(['foliage','ceramic','wood','trim','timber','metal','accent']))
      jobs.push(props(m).then(f=>replace(plants,f)))
    if(changed([...printing,'bulb','taskLight','shelving','wall','foliage']))replace(pantry,dressedShelves(m,g.brand))
    if(changed([...printing,'foliage','bulb','taskLight']))jobs.push(retail(m,g).then(d=>replace(display,d.root)))
    const [lights,bytes]=await Promise.all([sun,baking,...jobs])
    if(closed)return false
    if(bytes&&(changed(walls)||changed(cabinetry)))applyAOBytes(building,bytes)
    hangLamps(lens,lights.bounce,d)
    previous=plan
    previousDesign=d
    await ready()
    return true
  }
  function pick(x:number,y:number){
    const ray=new T.Raycaster()
    ray.setFromCamera(new T.Vector2(x,y),lens.camera)
    // Floor shadows extend under neighbouring tables. Pick the actual
    // furniture so either side of a banquette seam edits the intended bay.
    const hit=ray.intersectObject(seats,true).find(({object})=>
      object instanceof T.Mesh&&!object.material.transparent)
    for(let o:T.Object3D|null=hit?.object??null;o;o=o.parent){
      if(typeof o.userData.slot==='number')return o.userData.slot as number
    }
    return -1
  }
  return {apply,pick,close:()=>{closed=true}}
}
