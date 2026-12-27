import * as T from 'three'
import {fingers,sleeve} from './guestHands'
import {limb} from './limb'
import {frontAim} from './workPose'
import {StationMotion,type Palm} from './stationMotion'
import type {ToolTask} from './servicePoints'

const {smoothstep,clamp,degToRad}=T.MathUtils
function gesture(actor:T.Group,side:string,sign:number,hold=false){
  const joints:{bone:T.Object3D,q:T.Quaternion}[]=[]
  for(let i=0;i<5;i++)for(let j=0;j<3;j++){
    const bone=actor.getObjectByName(side+'Finger'+i+(j?j:''))!
    const x=!i&&!j?hold?105:86:0,y=j?0:i?2-i:hold?11:5
    const z=hold?(!i?[-21,36,23][j]:[43,73,48][j]-(i===4?10:0)):
      !i?[-22,21,15][j]:i===1?[1,3,1][j]:[25,36,17][j]+(i-2)*4.3
    const q=new T.Quaternion().setFromEuler(new T.Euler(degToRad(x*sign),degToRad(y*sign),degToRad(z)))
    joints.push({bone,q})
  }
  return (weight:number)=>{
    for(const {bone,q} of joints)bone.quaternion.slerp(q,weight)
  }
}

function armPose(actor:T.Group,hand:Palm,tall:boolean){
  const s=hand.sign,side=s>0?'L':'R'
  const solve=limb(actor,side+'UpperArm',side+'Forearm',side+'Hand')
  const collar=actor.getObjectByName(side+'Clavicle')!
  const flex=fingers(actor,side,s),ease=sleeve(actor,side,true)
  const point=gesture(actor,side,s),wrap=gesture(actor,side,s,true)
  const wrist=new T.Vector3(),rotation=new T.Quaternion()
  const prior=new T.Vector3(),angle=new T.Quaternion()
  const start=new T.Vector3(),turn=new T.Quaternion()
  const pole=new T.Vector3(.68*s,-1,-.31)
  const basis=new T.Matrix4(),across=new T.Vector3()
  return (weight:number,travel:number,time:number,changing:boolean)=>{
    if(!weight)return
    const {along,normal,target,grip}=hand
    // A short shoulder protraction adds reach without scaling either
    // arm segment. The third basis vector runs across the knuckles.
    collar.rotateZ(-.328*weight*smoothstep(target.z,.32,.671))
    along.normalize()
    across.crossVectors(along,normal).normalize()
    normal.crossVectors(across,along)
    rotation.setFromRotationMatrix(basis.makeBasis(along,normal,across))
    const width=tall?.003:0
    switch(grip){
      case 'point':wrist.set(tall?.17:.176,.004,-.018*s);break
      case 'clamp':wrist.set(.09,.032+width,.002*s);break
      case 'wood':wrist.set(tall?.081:.089,.035+.5*width,.004*s);break
      case 'cup':wrist.set(.106,.064+width,.009*s);break
      case 'shot':wrist.set(.102,.044+width,.009*s);break
      case 'handle':wrist.set(.081,.033+width,.006*s);break
      case 'carry':wrist.set(.087,.023+width,.002*s);break
      case 'support':wrist.set(.123,tall?.006:.003,.002*s);break
      default:wrist.set(.091,.019+width,0)
    }
    wrist.applyQuaternion(rotation).negate().add(target)
    // Interpolate from the last planted pose. Reusing the previous
    // frame as the origin makes the reach accelerate with frame rate.
    if(changing){
      start.copy(prior)
      turn.copy(angle)
    }
    if(travel<1){
      wrist.lerp(start,1-travel)
      rotation.slerp(turn,1-travel)
    }
    prior.copy(wrist)
    angle.copy(rotation)
    solve(weight,wrist,pole,rotation)
    ease(weight,false)
    if(grip==='point')point(weight)
    else if(grip==='wood')wrap(weight)
    else flex(weight,grip==='clamp'?'shot':grip==='carry'?'support':grip,time)
  }
}

// Blend a new tool over the previous wrist targets, including a change
// of tool on the same ticket. Once planted, track the moving controls
// directly on every sampled frame with no delay or skeleton traversal.
export function stationPose(root:T.Group,actor:T.Group){
  const data=root.userData
  const motion=new StationMotion()
  const tall=data.rig==='m'
  const arms=[armPose(actor,motion.left,tall),armPose(actor,motion.right,tall)]
  const back=actor.getObjectByName('Spine')!,chest=actor.getObjectByName('Spine1')!
  let weight=0,travel=1,lean=0,lateral=0
  let previous:ToolTask|undefined
  // The mixer can skip an unchanged track. Begin every solve from the
  // clean capture, including when the simulation is paused on a still.
  const captured:{bone:T.Object3D,q:T.Quaternion}[]=[]
  actor.traverse(bone=>{
    if(/^(Spine1?$|Neck$|Head$|[LR](Clavicle|UpperArm|Forearm|Hand|Finger|Eye))/.test(bone.name))
      captured.push({bone,q:bone.quaternion.clone()})
  })
  const restore=()=>{for(const {bone,q} of captured)bone.quaternion.copy(q)}
  const capture=()=>{for(const {bone,q} of captured)q.copy(bone.quaternion)}
  const pose=(dt:number,time:number,planted:number)=>{
    const task=data.handTask as ToolTask|undefined
    data.workAim=data.frontBowl&&data.work==='mix'?frontAim:undefined
    if(!task&&weight===0)return
    const progress=task?clamp((data.workTime-task.from)/Math.max(.001,task.to-task.from),0,1):0
    const active=task&&motion.at(root,task,progress,time)
    const snap=data.holdPose&&!dt
    const changing=!!(active&&previous&&(previous.tool!==task.tool||previous.lane!==task.lane||previous.from!==task.from))
    if(changing)travel=0
    else if(!active||!previous)travel=1
    previous=active?task:undefined
    const rate=snap?1:1-Math.exp(-14*dt)
    const reach=task?.pack?2.92:task?.cup||task?.tap?5.12:3.97
    weight=snap?Number(!!active):clamp(weight+(active?reach:-4.1)*dt,0,1)
    travel=snap?1:Math.min(1,travel+dt*(task?.cup||task?.tap?5.52:4.01))
    const force=smoothstep(weight*planted,0,.91)
    data.handBlend=force
    data.setup=active&&task.setup&&travel>.86?motion.setup:undefined
    data.pastry=active&&task.pack?motion.pastry:undefined
    data.measure=active&&task.cup&&travel>.86?motion.cold:undefined
    if(active)data.workAim=motion.gaze
    if(!force)return
    const t=travel===1?1:smoothstep(travel,0,1)
    lean+=(motion.lean-lean)*rate
    lateral+=(motion.lateral-lateral)*rate
    back.rotateZ(lean*.67*force)
    chest.rotateZ(lean*.33*force)
    back.rotateY(-lateral*force)
    for(const pose of arms)pose(force,t,time,changing)
  }
  return {capture,restore,pose}
}
