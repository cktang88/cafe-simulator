import * as T from 'three'
import {handAxes} from './guestHands'
import type {TableMoment} from './guestMotion'

const {smoothstep}=T.MathUtils

// A short look towards the interruption, then back to the cover. The
// right hand takes its weight while the left clears the closing edge.
export function packing(tall:boolean,id:number){
  const up=new T.Vector3(0,-1,0)
  const keypad=handAxes(new T.Vector3(.32,-.24,1),up.clone())
  const page=handAxes(new T.Vector3(.48,-.18,1),up.clone())
  const off=handAxes(new T.Vector3(-.36,-.18,1),up.clone())
  const at=new T.Vector3()
  let elapsed=0,glance=0,grasp=0,fold=0,settle=0,typing=false
  function step(dt:number,busy:boolean,event:TableMoment['packing']){
    if(!event){
      elapsed=glance=grasp=fold=settle=0
      return
    }
    typing=event.prop==='laptop'
    if(event.immediate)elapsed=3
    else if(!busy)elapsed=Math.min(3,elapsed+dt)
    glance=smoothstep(elapsed,.05,.54)*(1-smoothstep(elapsed,.92,1.34))
    grasp=smoothstep(elapsed,1.06,1.73)
    fold=smoothstep(elapsed,1.73,2.49)
    settle=smoothstep(elapsed,2.49,2.93)
  }
  function aim(target:T.Vector3,angle:number,height:number,reach:number){
    const x=typing?-.076:-.131*Math.cos(Math.PI*fold)
    const y=typing?.169*(1-fold):.134*Math.sin(Math.PI*fold)
    target.lerp(at.set(x,height+.032+y,reach+(typing?.089-.174*fold:0)),grasp)
    // Fade towards a head-height target at the distance of the work
    // surface to avoid a sudden swing during a large change of focus.
    target.lerp(at.set(.74*Math.sin(angle),1.35,.74*Math.cos(angle)),glance)
  }
  function hand(right:boolean,wrist:T.Vector3,angle:T.Quaternion,height:number,reach:number){
    if(!grasp)return
    const cuff=id===3?.016:id===9?.009:0
    if(!right){
      // Slide this hand back just beyond the trackpad or book binding.
      at.set(.227,height+(tall?.057:.053)+cuff-.003*settle,reach-.215)
      angle.slerp(off,grasp)
    }else if(typing){
      const theta=.214-(Math.PI/2+.214)*fold
      const y=.012+.009*fold+.181*Math.cos(theta)
      const z=.084+.181*Math.sin(theta)
      at.set(-.119,height+y+(tall?.061:.057)+.004*fold+cuff*settle,reach+z-.164+.099*settle)
      angle.slerp(keypad,grasp)
    }else{
      const theta=Math.PI*fold
      const x=-.134*Math.cos(theta)-.022*Math.sin(theta)
      const y=.023+.134*Math.sin(theta)-.022*Math.cos(theta)-.009*smoothstep(fold,.84,1)
      const edge=.005*(1-smoothstep(fold,.315,.475))
      const hook=.023*(1-smoothstep(fold,.071,.539))
      at.set(x-.071-.046*settle-hook,height+y+(tall?.054:.05)+edge,reach-.168+.041*fold)
      angle.slerp(page,grasp)
    }
    wrist.lerp(at,grasp)
    wrist.y+=(right?.058:.022)*Math.sin(Math.PI*grasp)
  }
  return {step,aim,hand,get fold(){return fold},get glance(){return glance},get grasp(){return grasp}}
}
