import type {Game,Order} from '../sim'
import type {CrewJob} from './crew'
import type {Lens} from './lens'
import {activeCup,cupRecipe} from './activeCup'
import {barX,teaX,teaZ,usesBlender} from './servicePoints'

type Point=[number,number,number]
type Angle={eye:Point;target:Point;fov:number}

// Keep the same lens for dose, extraction and milk. A fixed angle also
// lets the renderer reuse the depth of the stationary counter and glass.
const angles={
  espresso:{eye:[barX-1.263,1.76,1.445],target:[barX,1.296,.408],fov:48},
  groups:{eye:[barX-.208,1.608,1.313],target:[barX-.028,1.272,.177],fov:48},
  tea:{eye:[teaX-1.222,1.784,teaZ-1.18],target:[teaX+.036,1.203,teaZ-.273],fov:47},
  blender:{eye:[teaX+.33,1.84,teaZ-1.315],target:[teaX-.903,1.242,teaZ-.312],fov:47},
  till:{eye:[1.903,1.762,1.799],target:[.803,1.302,.332],fov:48},
  pastry:{eye:[2.868,1.735,1.565],target:[1.679,1.319,.54],fov:47},
} satisfies Record<string,Angle>
export type ServiceView=keyof typeof angles
type Duty=(o:Order)=>CrewJob|undefined

// The selected ticket takes priority. A customer who has not yet paid
// shouldn't pull the camera away from another cup already in production.
export function serviceView(g:Game,selected:Order|undefined,duty:Duty):ServiceView{
  const making=(o:Order)=>o.status==='making'
  const ringing=(o:Order)=>!!o.till&&o.checkoutAt!==undefined
  const order=selected&&(making(selected)||ringing(selected))?selected:
    g.orders.find(making)??g.orders.find(ringing)??selected
  const counter=order&&duty(order)
  if(counter){
    const {x,z}=counter.at
    if(z>2)return x<-.4?'blender':'tea'
    if(x>1.2)return 'pastry'
    if(x>0)return 'till'
    return 'espresso'
  }
  // During quick prep the owner runs the tools without an avatar.
  // Keep every group visible, including adjacent simultaneous shots.
  if(order){
    const step=activeCup(order,g.time)
    const cup=step?.cup??order.bar?.find(j=>j.from>g.time)?.cup??0
    const p=cupRecipe(g,order,cup)
    if(step?.tool==='pack'||p&&!p.temp)return 'pastry'
    if(step&&(step.tool==='grind'||step.tool==='group'||step.tool==='steam'))return 'groups'
    if(p&&usesBlender(p))return 'blender'
    if(step?.tool==='filter'||step?.tool==='tea'||step?.tool==='whisk'||step?.tool==='assemble')return 'tea'
    if(p?.temp&&!p.ingredients.beans&&!p.ingredients.decaf)return 'tea'
    if(order.assigned==='player')return 'groups'
  }
  return 'espresso'
}

type CameraRig=Pick<Lens,'camera'|'config'>
export function watchService(l:CameraRig,station:ServiceView,w:number,h:number){
  const c=l.camera,{eye,target,fov}=angles[station]
  const slipBelow=w<=760&&(h>560||w<h)
  // On phones both the caption and the ticket sit below the work.
  // Widen vertically to preserve both hands in the narrower crop.
  const x=slipBelow?-.024:w<=760?.188:w<=920?.126:.058
  const y=slipBelow?Math.min(.192,Math.max(.118,.386-154/h)):0
  c.position.set(...eye)
  c.lookAt(...target)
  const vertical=2*Math.atan(Math.tan(fov*Math.PI/360)*Math.max(1,1.22/c.aspect))*180/Math.PI
  c.fov=slipBelow?Math.min(90,Math.max(66,51/c.aspect)):vertical
  c.setViewOffset(w,h,w*x,h*y,w,h)
  c.updateProjectionMatrix()
  l.config.focus.value=Math.hypot(eye[0]-target[0],eye[1]-target[1],eye[2]-target[2])
  l.config.aperture.value=1.28
}
