import * as T from 'three'
import type {Game,Order,Product} from '../sim'
import type {BarJob} from '../sim/barFlow'
import {housePour} from '../sim/pours'
import {cupRequest} from './activeCup'
import {coffeeAnchors} from './barLayout'
import {group,place,shape,mat} from './build'
import {drinkBlend,hex} from './drinkLiquid'
import {surfaceMap} from './drinkFoam'
import {vessel} from './drinkware'
import {receivingCup} from './liveBar'
import {jugSize,pitcherBase,steamDose,steamLevel} from './milkLevel'
import {OwnerHand} from './ownerHand'
import {pitcherMilk} from './pitcherMilk'
import {milkPath} from './pourMotion'
import {instrument} from './prepTools'
import {stream} from './prepFlow'
import {barX,barY} from './servicePoints'
import {pitcherX,pitcherZ,pitcherYaw} from './stationMotion'

const {smoothstep:s,lerp}=T.MathUtils
const {PI,sin,cos}=Math
const up=new T.Vector3(0,1,0)

// The drink left on the ledge during steaming may be mixed from a
// whisked tea or chocolate base instead of an extracted shot.
export function ownerBase(bench:T.Group,g:Game,o:Order,p:Product,modifier:string){
  const {root:cup,fill}=receivingCup(bench,g,p,o.takeaway,false)
  const profile=vessel(p,o.takeaway)
  const surface=cup.getObjectByName('Crema') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const depth=fill(modifier==='Extra shot'?1.5:1)
  const lower=surface.material.color.clone()
  if(!p.ingredients.beans&&!p.ingredients.decaf)lower.setHex(p.base==='matcha'?0x4c7024:p.base==='cocoa'?0x613517:0x98491e)
  surface.material.color.copy(lower)
  return {cup,surface,depth,lower,profile}
}

// The same mark holds the extracted coffee through steaming and the
// pour. Rebuild from the booking on a replay, including the jug size,
// steam side and recipe. Nothing in the simulation is charged again.
export function ownerMilk(root:T.Group,g:Game,o:Order,p:Product,steam:BarJob,mark:T.Vector3){
  const modifier=cupRequest(o,steam.cup)
  const dose=steamDose(p,modifier)
  const size=jugSize(dose.ml)
  const side=steam.lane?1:-1
  const wand=-side*coffeeAnchors(g.equipment.espresso.level).jug
  const base=pitcherBase(dose,1)
  const level=steamLevel(dose,1)/size
  const startYaw=pitcherYaw(wand)-PI
  const crowded=o.bar?.some(j=>j.tool==='finish'&&j.cup!==steam.cup)
  const center=root.worldToLocal(mark.clone())
  // The steam arm is part of the fixed espresso machine. Cut after
  // pulling the jug off the nozzle, with its rim just in front of
  // the wand, then lift and swing across above the other cups.
  const start=root.worldToLocal(new T.Vector3(barX+pitcherX(wand,1),barY+base,pitcherZ+.084))
  const localTip=new T.Vector3(-.052,.1117,0).multiplyScalar(size)
  start.add(localTip.applyAxisAngle(up,startYaw))
  const endYaw=side===1?.29:-PI-.29

  const bench=group(root)
  bench.name='brew-'+p.id
  bench.position.copy(center)
  bench.rotation.y=PI
  const {cup,surface,depth,lower,profile}=ownerBase(bench,g,o,p,modifier)
  const blend=drinkBlend(p,true,modifier)
  const upper=new T.Color(hex(blend.top))
  const top=mat(0xffffff,.32)
  top.map=surfaceMap(p,blend,false,true)
  if(!top.map)top.color.copy(upper)
  top.transparent=true
  top.depthWrite=false
  const art=shape(cup,new T.CircleGeometry(1,32),top)
  art.rotation.x=-PI/2
  art.name='Milk finish'
  art.renderOrder=5
  const pattern=housePour(p)

  const pivot=group(root)
  pivot.name='Pouring pitcher'
  pivot.scale.setScalar(size)
  const jug=place(pivot,instrument('pitcher'),.052,-.1117,0)
  const milk=dose.oat?0xedd4b1:0xfff8e9
  const pool=pitcherMilk(jug,milk)
  const pour=stream(root,milk,.0046)
  const hand=new OwnerHand(root,'handle',side)
  const tip=pivot.position,impact=new T.Vector3(),grip=new T.Vector3(),axis=new T.Vector3()

  return (t:number)=>{
    const across=s(t,.042,.348),raise=s(t,.002,.163)
    const progress=s(t,.296,.883),tail=s(t,.737,.931)
    const away=s(t,.861,1)
    const stroke=pattern&&pattern!=='plain'?milkPath(pattern,profile,progress,tail,2*t):null
    // Match the straight inner taper of the live receiving cup. Keep
    // the milk just below the lip while the foam is drawn through.
    const y=lerp(depth,profile.level*.001,progress)
    const r=lerp(profile.radius(0),profile.radius(1),(y*1000-profile.floor)/(profile.rim-profile.floor))*.001
    surface.position.y=y-.001
    surface.scale.x=surface.scale.z=r
    surface.material.color.copy(lower).lerp(upper,progress)
    art.position.y=y+.00018
    art.scale.setScalar(r)
    top.opacity=s(progress,.44,1)
    art.visible=top.opacity>.002
    const x=stroke?.x??.007*sin(19*t),z=stroke?.z??.008*cos(19*t)
    impact.set(center.x-x,y+center.y,center.z-z)
    const h=stroke?.height??profile.rim*.001+.068-.05*progress
    // Keep the body of the jug above the 109 mm lip of the neighboring
    // cup. On a single order the spout can be brought right to the foam.
    const tipY=center.y+(crowded?Math.max(h,.181):h)+(crowded?.102:.074)*away
    tip.set(lerp(start.x,impact.x+side*(.003+.12*away),across),
      lerp(start.y+.059*raise,tipY,s(t,.17,.442)),
      lerp(start.z,impact.z-.056*away,s(t,.012,.27)))
    // A smaller serving needs a steeper angle before the stream
    // starts. Keep the surface just inside the lip throughout the pour.
    const remaining=lerp(level,.006,progress)
    const tilt=Math.atan((.1117-.0014-remaining)/.052)*s(t,.115,.304)*(1-.83*away)
    pivot.rotation.set(0,lerp(startYaw,endYaw,across),tilt,'YXZ')
    const pressure=s(t,.307,.369)*(1-s(t,.828,.879))
    pool(tilt,1,remaining)
    pour(tip,impact,t*1.28,pressure*(stroke?.pressure??1),progress)
    grip.set(.113,-.0477,0).multiplyScalar(size).applyQuaternion(pivot.quaternion).add(tip)
    axis.copy(up).applyQuaternion(pivot.quaternion)
    hand.grasp(grip,axis,.012)
  }
}
