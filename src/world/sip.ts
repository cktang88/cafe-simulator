import * as T from 'three'
import {atTable,type TableMoment} from './guestMotion'

const {smoothstep}=T.MathUtils

// Offsets to the seam of the lips in the animated head frame, measured
// on the game meshes. Eyeline alone is a poor predictor of chin length.
const lips=[
  [45,109],[44,115],[44,113],[45,112],
  [36,114],[37,116],[44,122],[47,129],
  [41,115],[38,116],[41,118],[38,116],
  [44,119],[43,121],[42,108],[36,115],
]

export function drinking(root:T.Group,index:number,seed:number){
  const lip=new T.Vector3(lips[index][0],lips[index][1],0).multiplyScalar(.001)
  const start=new T.Vector3(),end=new T.Vector3(),rim=new T.Vector3()
  const horizontal=new T.Vector3(1,0,0)
  const table=new T.Quaternion(),local=new T.Quaternion()
  const euler=new T.Euler()
  const state={
    grip:0,lift:0,drink:0,iced:false,size:1,
    at:new T.Vector3(),angle:new T.Quaternion(),mouth:new T.Vector3(),
  }
  let dish:T.Group|undefined,cup:T.Group|undefined
  let shadow:T.Object3D|undefined
  let clock=0

  function prepare(dt:number,moment:TableMoment){
    const current=moment.drink
    if(dish!==current){
      dish=current
      cup=dish?.getObjectByName('vessel') as T.Group|undefined
      state.iced=cup?.userData.iced??false
      state.size=dish?.scale.x??1
      shadow=state.iced?dish?.getObjectByName('glass-shadow'):undefined
      clock=0
    }
    if(shadow)shadow.visible=true
    state.grip=state.lift=state.drink=0
    if(!cup||!dish||!atTable(moment.furniture)||
      (moment.pastime!=='break'&&moment.pastime!=='chat'))return
    clock+=dt
    const n=moment.member??0
    // Alternate sips at a table, and take a longer break between sips
    // when drinking alone. Loading a saved visit starts with the cup down.
    const delay=1.22+(moment.company?.94:2.63)*seed+4.71*n
    const interval=moment.company?Math.max(14,4.71*(moment.partySize??2)):12.2+5.3*seed
    if(clock<delay)return
    const t=(clock-delay)%interval
    state.grip=smoothstep(t,0,.68)*(1-smoothstep(t,3.69,4.36))
    state.lift=smoothstep(t,.73,1.69)*(1-smoothstep(t,2.61,3.64))
    state.drink=smoothstep(t,1.59,2.14)*(1-smoothstep(t,2.31,2.72))
    if(shadow)shadow.visible=state.lift<.032
    if(!state.grip){
      cup.position.set(0,0,0)
      cup.quaternion.identity()
      return
    }
    // The saucer is anchored in the room. Express its position in the
    // moving actor's local frame so either side of a rotated table works.
    local.copy(root.quaternion).invert()
    table.multiplyQuaternions(local,dish.quaternion)
    start.subVectors(dish.position,root.position).applyQuaternion(local)
  }

  function move(head:T.Vector3,headRotation:T.Quaternion){
    if(!state.grip||!cup)return
    const {iced,lift,drink,size}=state
    state.mouth.copy(lip).applyQuaternion(headRotation).add(head)
    const tilt=-((iced?.185:.092)*lift+(iced?.24:.184)*drink)
    state.angle.setFromEuler(euler.set(tilt,.26-(iced?.862:.802)*lift,0,'XYZ'))
    rim.set(0,iced?.149:.075,iced?-.042:-.047).multiplyScalar(size)
      .applyAxisAngle(horizontal,tilt)
    end.subVectors(state.mouth,rim)
    state.at.lerpVectors(start,end,lift)
    // Lift vertically clear of the lip of the saucer before drawing the
    // cup in toward the drinker. Return it by the same shallow arc.
    const arc=Math.sin(Math.PI*lift)
    state.at.z+=.067*arc
    state.at.y+=.068*arc
    local.copy(table).invert()
    cup.position.subVectors(state.at,start).applyQuaternion(local).divideScalar(size)
    cup.quaternion.multiplyQuaternions(local,state.angle)
  }
  return {state,prepare,move}
}
