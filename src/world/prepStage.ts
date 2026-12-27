import * as T from 'three'
import type {Brand,Game,Order,Product} from '../sim'
import type {Step} from '../sim/preparation'
import {dispose,shade,type Point} from './build'
import type {CarriedTool} from './barGeometry'
import type {dial} from './prepDial'
import {vessel} from './drinkware'
import {labelCup} from './prepCup'
import {makeDrink} from './drink'

export const prepSunDirection=new T.Vector3(-1.14,1.84,.55)

export interface PrepRecipe {
  product:Product
  brand:Brand
  order:Pick<Order,'takeaway'|'modifier'>
  equipment?:Game['equipment']
  detail:boolean
}
export interface Motion {
  time:number
  fill:number
  flow:number
  finish:number
  measure?:number
}
export interface PrepShot {
  station:'bar'|'tea'|'wrap'
  center:Point
  eye:Point // offset from center
  span:[number,number] // width and height of the important action, in meters
  carried?:CarriedTool
  dial?:ReturnType<typeof dial>
  still:T.Group
  live:T.Group
  pose:(motion:Motion)=>void
}
export type PrepStep=(r:PrepRecipe,step:Step)=>PrepShot

export function shot(station:PrepShot['station'],center:Point,eye:Point,span:[number,number]):PrepShot {
  return {station,center,eye,span,still:new T.Group(),live:new T.Group(),pose:()=>{}}
}

// The meter can sweep both ways, but the cup only fills in one direction.
// Slow to a trickle for a late input, then settle when the player commits.
export function motion(time:number,progress:number,finish:number):Motion {
  const settle=T.MathUtils.smoothstep(finish,0,1)
  const charge=1-Math.exp(-2.04*progress)
  const fill=.125+.763*charge
  return {
    time,fill:fill+(1-fill)*settle,finish:settle,
    flow:(1-.69*charge)*(1-T.MathUtils.smoothstep(finish,.04,.75)),
  }
}

export function serving(r:PrepRecipe,base?:string,separateIce=false) {
  const p=r.product
  const product=base?{...p,temp:'hot' as const,base,flavor:'',topping:''}:p
  // A demitasse or carafe used to transfer espresso or filter coffee
  // stays on the bar. Print only the vessel that leaves with the guest.
  const takeaway=r.order.takeaway&&(!base||base===p.base&&p.temp==='hot')
  const profile=vessel(product,takeaway)
  const cup=makeDrink(product,r.detail,{counter:true,takeaway,separateIce})
  cup.userData.rim=profile.rim*.001
  const foot=profile.radius(0),rim=profile.radius(1)
  const curve=4*((profile.radius(.5)-foot)/(rim-foot)-.5)
  cup.userData.brew={base:.001*(foot+3),rim:.001*(rim+3),curve,clear:profile.clear,glaze:profile.glaze,
    saucer:profile.saucer*.001,handle:profile.handled?(rim<30?.023:.029):0}
  if(takeaway)labelCup(cup,profile,r.brand)
  if(typeof document!=='undefined'){
    const size=takeaway||p.temp==='iced'&&!base?.12:product.base==='espresso'?.145:.215
    shade(cup,.034,.00006,-.014,size*1.43,size*1.16,.38,.38)
    shade(cup,0,.00014,0,size,size,.76,.61)
  }
  return cup
}

// Opaque tableware sits still while coffee and milk rise. Moving only
// the shell to the counter pass keeps an accurate sun shadow, contact
// and reflections on the porcelain at no per-frame draw cost. Glass
// stays with the liquid so transparent layers still sort correctly.
export function lightVessels(s:PrepShot){
  for(const cup of s.live.children){
    if(!cup.name.startsWith('drink-'))continue
    const shell=cup.getObjectByName('serving-vessel')
    if(!shell||shell.children.some(o=>o instanceof T.Mesh&&o.material.transparent))continue
    s.still.attach(shell)
    for(const decal of cup.children.slice()){
      if(decal instanceof T.Mesh&&decal.material.transparent&&decal.material.isMeshBasicMaterial){
        s.still.attach(decal)
      }
    }
  }
}

export function clearShot(s:PrepShot) {
  for(const root of [s.still,s.live]){
    root.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose()})
    dispose(root)
  }
}
