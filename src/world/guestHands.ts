import * as T from 'three'

const {smoothstep,degToRad}=T.MathUtils

// Rocketbox hand axes point toward the fingertips (+X) and out of the
// palm (+Y). Both hands use the same axes but the thumb joints mirror.
export function handAxes(x:T.Vector3,y:T.Vector3){
  x.normalize()
  const z=new T.Vector3().crossVectors(x,y).normalize()
  y.crossVectors(z,x)
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))
}

// The two bind poses have different thumb lengths. Fit the same 74 mm
// handset against the pads of the index and middle fingers on each rig.
// Seated and standing readers share the grip when they take a call.
const narrow={
  grip:handAxes(new T.Vector3(.2133,.9625,-.1677),new T.Vector3(.1628,-.2043,-.9653)),
  offset:new T.Vector3(-.04,-.10,.0459),
  thumb:[97.2,43.9,-24.4,49.7,44.2],
  flex:1.73
}
const broad={
  grip:handAxes(new T.Vector3(.3151,.9346,-.1648),new T.Vector3(.1663,-.2253,-.96)),
  offset:new T.Vector3(-.0415,-.092,.0492),
  thumb:[87.6,44.9,-33,54.1,42],
  flex:.7
}
export const phoneGrip=(tall:boolean)=>tall?broad:narrow

export function fingers(actor:T.Group,side:string,sign:number){
  const phone=phoneGrip(actor.parent?.userData.rig==='m')
  const bones:T.Object3D[]=[]
  for(let f=0;f<5;f++)for(let j=0;j<3;j++){
    bones.push(actor.getObjectByName(side+'Finger'+f+(j?j:''))!)
  }
  const rotation=new T.Quaternion(),angle=new T.Euler()
  return (weight:number,grip:'phone'|'type'|'rest'|'chat'|'page'|'handle'|'shot'|'cup'|'support'|'drape'|'clasp',time:number,hold=0,pinch=0,pocket=0,hook=0)=>{
    const touch=grip==='phone'?smoothstep(Math.sin(time*6.71+.43*Math.sin(time*3.1)),.17,.93):0
    for(let f=0;f<5;f++){
      const beat=time*(15.7+f*.728)+f*2.143+sign
      const tap=grip==='type'?smoothstep(Math.sin(beat),-.53,.81)*smoothstep(Math.sin(time*1.7),-.9,.32):0
      for(let j=0;j<3;j++){
        let x=0,y=0,z=0
        if(f===0){
          x=j?0:81
          y=j?0:-4
          z=j===0?-29:j===1?16:11
          if(grip==='phone'){
            // A small intermittent thumb tap on the message display.
            // Keep the heel of the palm and all four fingers planted.
            x=j?0:phone.thumb[0]
            y=j?0:phone.thumb[1]
            z=phone.thumb[2+j]-(j?0:5.2*(1-touch))
          }
        }else{
          y=j?0:2-f
          if(grip==='phone')z=(j===0?1:j===1?9:13)+(f-2)*1.23+phone.flex*(j?1:.19)*(f-1)
          if(grip==='type')z=(j===0?4+tap*4:j===1?22+tap*5:9+tap*9)-(f-2)*.4
          if(grip==='page'||grip==='rest')z=j===0?7:j===1?10:9
          if(grip==='chat')z=(j===0?9:j===1?16:6)+(f-1)*2.6
        }
        if(grip==='drape'||grip==='clasp'){
          // With the wrist supported, the little finger folds farther
          // than the index. Keep the thumb out of the curled fingers.
          const closed=grip==='clasp'
          x=f||j?0:closed?89:97
          y=f?j?0:4-f*1.47:j?0:11
          z=!f?j===0?-29:j===1?28:14:
            (j===0?8:j===1?17:8)+(f-1)*(j===1?4.1:1.57)+(closed?(j===1?21:6):0)
        }
        if(grip==='support'){
          x=f===0&&!j?114:0
          y=f===0&&!j?12:0
          z=f===0?[-48,21,16][j]:[1,3,4][j]
        }
        if(grip==='cup'||grip==='shot'){
          x=f===0&&!j?103:0
          y=f===0&&!j?4:0
          const extra=grip==='shot'?7:0
          z=f===0?[-12,31,22][j]:[7,39,25][j]+(f===2?6:f===3?4:0)+extra
        }
        if(grip==='handle'){
          // The narrow twisted paper handles sit in a closed fist. Keep
          // the thumb outside the curled index and middle fingers.
          x=f===0&&!j?105:0
          y=f===0&&!j?14:0
          z=f===0?[-16,36,28][j]:[62,78,52][j]
        }
        if(hold){
          x+=(f===0?(j?0:99)-x:-x)*hold
          y+=(f===0?(j?0:2)-y:-y)*hold
          const curl=f===0?(j===0?-8:j===1?36:25):(j===0?5:j===1?33:20)
          z+=(curl-z)*hold
        }
        if(!f&&pocket){
          // Oppose the thumb toward the cloth with the other fingers
          // outside the pocket. The angle follows the garment thickness.
          x+=((j?0:94+.48*hook)-x)*pocket
          y+=((j?0:hook)-y)*pocket
          z+=((j===0?-14-.42*hook:j===1?18:10)-z)*pocket
        }
        if(pinch){
          // Bring thumb and index pad together for a small piece of pastry.
          // Fold the other three fingers toward the palm for clearance.
          x+=((f||j?0:110)-x)*pinch
          y+=((f?0:j?0:31)-y)*pinch
          const close=f===0?[-26,27,19][j]:f===1?[17,53,22][j]:[38+6*f,62,31][j]
          z+=(close-z)*pinch
        }
        angle.set(degToRad(sign*x),degToRad(sign*y),degToRad(z))
        bones[f*3+j].quaternion.slerp(rotation.setFromEuler(angle),weight)
      }
    }
  }
}

export function sleeve(actor:T.Group,side:string,fromBind=false){
  const fore=actor.getObjectByName(side+'Forearm')!.quaternion
  const end=actor.getObjectByName(side+'Hand')!.quaternion
  const turn=new T.Quaternion()
  const axis=new T.Vector3(1,0,0)
  // The baristas turn both palms up to carry a tray. Split that motion
  // relative to the bind pose so passing 180° cannot flip the sleeve.
  const neutral=fromBind?2*Math.atan(end.x/end.w):0
  return (weight:number,phone:boolean)=>{
    // A captured roll near ±π can wind a sleeve around the elbow
    // when the IK wrist points back at the table. Share the shortest
    // axial rotation across forearm and wrist, preserving both the
    // reach and the absolute orientation of the hand.
    const a=2*Math.atan2(fore.x,fore.w),b=2*Math.atan2(end.x,end.w)
    let twist=Math.atan2(Math.sin(a+b-neutral),Math.cos(a+b-neutral))
    // Reaching toward the ear rolls the right palm inward. Stay on
    // that branch when the screen tilt crosses 180 degrees.
    if(phone&&twist<-.5)twist+=Math.PI*2
    const delta=.56*twist-a
    turn.setFromAxisAngle(axis,weight*Math.atan2(Math.sin(delta),Math.cos(delta)))
    fore.multiply(turn)
    end.premultiply(turn.invert())
  }
}
