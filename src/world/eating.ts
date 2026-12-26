import * as T from 'three'
import {atTable,speechAt,type TableMoment} from './guestMotion'
import {handAxes} from './guestHands'
import {mealStage,type Snack} from './snack'
import {lipPoint} from './sip'
import {portions} from './tornPastry'

const {smoothstep}=T.MathUtils

// The plate lives under the room's moving-object layer. The hand pose,
// animated lips and shoulder constraints are relative to the seated actor.
export function eating(root:T.Group,id:number,seed:number,rig:string){
  const start=new T.Vector3(),end=new T.Vector3(),plate=new T.Vector3()
  const local=new T.Quaternion(),toPlate=new T.Quaternion()
  const lip=lipPoint(id)
  const tall=rig==='m'
  const gripDepth=tall?.113:.119
  const hands=[1,-1].map(side=>({
    pinch:new T.Vector3(gripDepth,tall?.046:.049,side*(tall?-.022:-.019)),
    table:handAxes(new T.Vector3(-side*.16,-.421,1),new T.Vector3(-side*.356,-1,-.32)),
    lips:handAxes(new T.Vector3(-side*.544,.88,-.16),new T.Vector3(-side*.88,-.47,-.245))
  }))
  const state={side:0,reach:0,lift:0,open:0,chew:0,at:new T.Vector3(),hand:new T.Quaternion()}
  let snack:Snack|undefined
  let t=0,rest=0,taken=false,target=0,cancelled=false
  function prepare(dt:number,m:TableMoment,sipping:boolean){
    state.reach=state.lift=state.open=state.chew=0
    const progress=m.visitProgress??0
    if(m.snack!==snack){
      if(snack)snack.piece.visible=false
      snack=m.snack
      // An existing place setting, e.g. when restoring a game in progress.
      snack?.advance(mealStage(progress))
      rest=1.4+1.9*seed+(m.member??0)*.83
      t=0
    }
    if(!snack)return
    const checking=m.checking||m.interrupted||!!m.packing
    const {piece}=snack
    if(!atTable(m.furniture)||!m.pastime||m.pastime==='call'||m.pastime==='phone'&&snack.side<0){
      piece.visible=false
      t=0
      return
    }
    if(!t){
      rest=Math.max(0,rest-dt)
      if(rest>0||checking||sipping||!dt||snack.level>=portions)return
      if(speechAt(m,0,seed)>.26&&progress<.84)return
      // At higher playback speeds the clock can advance by several
      // game minutes while an arm is busy. Catch up on the next lift.
      const due=mealStage(progress+.066)
      if(due<=snack.level&&(progress>0||snack.level>0))return
      target=Math.max(snack.level+1,due)
      taken=cancelled=false
      state.side=snack.side
      local.copy(root.quaternion).invert()
      plate.subVectors(snack.plate.position,root.position).applyQuaternion(local)
      toPlate.multiplyQuaternions(local,snack.plate.quaternion)
      start.copy(snack.pickup).applyQuaternion(toPlate).add(plate)
      toPlate.invert()
    }
    // A guest already holding a piece finishes it before responding.
    // If the hand is still empty, withdraw it when the owner checks in.
    if(checking&&!taken&&t<.68){
      cancelled=true
      t=3.08-1.5*t
    }
    t+=dt*(checking?1.44:1)
    if(t>=3.75){
      t=0
      piece.visible=false
      rest=1.17+2.1*seed
      return
    }
    state.reach=smoothstep(t,0,.64)*(1-smoothstep(t,2.12,3.08))
    state.lift=smoothstep(t,.68,1.55)*(1-smoothstep(t,1.83,2.85))
    state.open=smoothstep(t,1.24,1.56)*(1-smoothstep(t,1.66,1.92))
    state.chew=smoothstep(t,1.73,2.02)*(1-smoothstep(t,3.11,3.75))
    if(t>=.68&&!taken&&!cancelled){
      snack.advance(target)
      taken=true
    }
    piece.visible=taken&&t<1.78
    if(piece.visible)piece.scale.setScalar(1-smoothstep(t,1.55,1.78))
    if(!taken)state.lift=state.open=state.chew=0
  }
  function move(head:T.Vector3,q:T.Quaternion){
    if(!state.reach||!snack)return
    const hand=hands[state.side===1?0:1]
    const {piece}=snack,{side,lift}=state
    end.copy(lip).applyQuaternion(q).add(head)
    end.x+=side*.007
    end.y-=.002
    end.z+=.0175
    const arc=Math.sin(Math.PI*lift)
    state.at.lerpVectors(start,end,lift)
    state.at.x+=side*.062*arc
    state.at.y+=.048*arc
    state.at.z+=.038*arc
    state.hand.slerpQuaternions(hand.table,hand.lips,lift)
    if(piece.visible){
      piece.position.subVectors(state.at,plate).applyQuaternion(toPlate)
      piece.quaternion.multiplyQuaternions(toPlate,state.hand)
    }
    state.at.sub(end.copy(hand.pinch).applyQuaternion(state.hand))
  }
  return {prepare,move,state,get busy(){return t>0}}
}
