import * as T from 'three'
import {character} from '../sim/dialogue'
import {preferenceRoll} from '../sim/common'
import type { Role, Work } from './people'
import {bowl,tray} from './workPose'
import type {GuestLook} from './guestPose'
import {speechAt,turnToward,type TableMoment} from './guestMotion'

type Mood = TableMoment & {customer?:string, checking?:boolean,atTill?:boolean,ownerPoint?:T.Vector3, patience?:number, ready?:boolean, work?:Work, whiskOffset?:T.Vector3,workAim?:T.Vector3,
  cupConcern?:number,cupGlance?:number,holdPose?:boolean}

// Eyelashes are part of the hair cutout mesh. They have their own shape
// deltas for blink, squint and cheek rise, with a different target order.
export function lashMotion(actor:T.Group,face:T.SkinnedMesh){
  const cards=actor.getObjectByName('actor_opacity') as T.SkinnedMesh|undefined
  const weights=cards?.morphTargetInfluences,targets=cards?.morphTargetDictionary
  if(!weights||!targets)return
  const indices=Object.keys(targets).map(key=>[targets[key],face.morphTargetDictionary![key]])
  return ()=>{
    const source=face.morphTargetInfluences!
    for(let i=0;i<indices.length;i++)weights[indices[i][0]]=source[indices[i][1]]
  }
}

// Match the top of the iris to the resting eyelid of each model. The
// individual blink shapes move by 7–11 mm even in the same rig family.
const lidTrim:Record<string,number>={
  guest0:-.024,guest1:-.028,guest2:.087,guest3:.054,guest5:.016,guest7:.025,
  guest12:.026,guest14:-.008,guest15:.028,staff1:.028,staff2:.051,staff4:.029,
}

export function relaxedLids(rig:string,key:string,seed=.5){
  return (rig === 'f' ? .087 : .042) + .034 * seed + (lidTrim[key]??0)
}

// Each motion capture drives a shared body rig. The face can keep listening,
// blink and change focus independently of the capture's broad head turns.
export function expression(actor:T.Group,role:Role,rig:string,seed:number,key:string) {
  const face = actor.getObjectByName('actor_head') as T.SkinnedMesh
  const shape = face.morphTargetInfluences!
  const morph = face.morphTargetDictionary!
  const lashes=lashMotion(actor,face)
  const eyes = [actor.getObjectByName('LEye')!, actor.getObjectByName('REye')!]
  const eyeRest = eyes.map(o => o.quaternion.clone())
  const bridge=eyes[0].position.clone().lerp(eyes[1].position,.5)
  const friend=new T.Vector3(),fixation=new T.Vector3()
  const head = actor.getObjectByName('Head')!
  const neck = actor.getObjectByName('Neck')
  const chain: T.Object3D[] = []
  for (let b = head.parent; b && b !== actor; b = b.parent) chain.unshift(b)
  const restHead = head.getWorldQuaternion(new T.Quaternion())
  const look = new T.Quaternion(), neckInverse = new T.Quaternion()
  const headInverse = new T.Quaternion(), target = new T.Euler()
  const owner=new T.Vector3(),origin=new T.Vector3(),point=new T.Vector3(),aim=new T.Vector3(),axis=new T.Vector3()
  const joint=new T.Quaternion(),correction=new T.Quaternion()
  let station=0,task=0,partner=0
  let bearing=0,slope=0,fixationYaw=0,following=false
  let lidInterval = 3.15 + 1.66 * seed
  let lidPhase=0,gazePhase=0
  let side=1,expressive=.5,addressed=false,exchange=0
  const restingLids = relaxedLids(rig,key,seed)
  // A register guest's eyes are ~1.7 m from the barista. The two eyes
  // converge separately by about one degree at that distance.
  const pitch = rig === 'm' ? .078 : .047
  const smooth = T.MathUtils.smoothstep
  let welcome = 1, attention = role === 'guest' ? 1 : 0
  let visitor:string|undefined, tone:ReturnType<typeof character>|undefined
  let sociable=.19,gratitude=0,listening=0,concern=0
  let workPitch=0,workYaw=0,watching=false

  return (dt:number, time:number, step:number, speech:number, standing:number, mood:Mood, desk?:GuestLook) => {
    const seated = role === 'seated' ? 1 : 1 - standing
    const sip=desk?.sip??0,lift=desk?.lift??0
    // Look toward the owner only when addressed. Continue respecting a
    // lift to the lips or a call rather than pulling the head out of a grip.
    // A held reduced-motion frame still needs a single focused pose.
    const parting=mood.parting
    const collected=mood.carry?.userData.collect?.age
    const finishing=parting&&collected!==undefined?collected:0
    const hurry=parting?.impatient?smooth(finishing,.737,1.087):0
    const address=mood.checking||mood.atPass?1:mood.atTill?.87*(1-(desk?.down??0))*(1-hurry):mood.attentionToOwner??0
    listening=dt?T.MathUtils.damp(listening,address,10,dt):address
    const contact=listening*(1-sip)*(1-(desk?.call??0)*.84)
    const visiting=contact>.001?mood.ownerPoint:undefined
    // A short answer starts as the item clears the counter. The face
    // speaks independently so the captured talking arms can't break a grip.
    if(parting&&finishing){
      const reply=smooth(finishing,.527,.68)*(1-smooth(finishing,1.018,1.132))
      speech=Math.max(speech,parting.words*reply)
    }
    const bite=desk?.snack
    speech*=(1-sip)*(1-(bite?.chew??0))
    const company = mood.company ? smooth(seated,.55,1)*(1-sip)*(1-contact) : 0
    if(seated>.6){
      // The hand, mouth and local sound all follow the same speaking turn.
      const voice=mood.tableVoice??speechAt(mood,time-seed*9,seed)
      speech=Math.max(speech,voice*smooth(seated,.6,1)*(1-contact))
    }
    const replyNod=company&&mood.turn?.next===(mood.member??0)&&!mood.interrupted
      ?company*mood.turn.nod*(.68+.32*seed):0
    const talking=company&&mood.partnerEyes?company*(1-(desk?.down??0)):0
    const direction=company?mood.partner??0:0
    const lookStep=dt?mood.lookStep??dt:0
    if(role!=='staff')partner=turnToward(partner,direction,6,4.6,lookStep)
    if(!talking||mood.customer!==visitor)following=false
    if(mood.customer!==visitor){
      visitor=mood.customer
      tone=visitor&&role==='guest'?character({customer:visitor}):undefined
      // Companions can share a booking name and a body capture. Keep
      // their blinks and changes of fixation independent at the table.
      const group=(mood.member??0)*313
      lidPhase=visitor?4*preferenceRoll(visitor,712+group):0
      gazePhase=visitor?5*preferenceRoll(visitor,840+group):0
      side=(visitor?preferenceRoll(visitor,149+group):seed)<.5?-1:1
      expressive=visitor?preferenceRoll(visitor,234+group):seed
      addressed=false
      lidInterval=3.15+1.66*seed+(visitor ? .96*(preferenceRoll(visitor,608+group)-.5) : 0)
    }
    const phase = (time + lidPhase + .18 * Math.sin(time * .91) + .09 * Math.cos(time * 1.39)) % lidInterval - 1.5
    // A held pose retains squint, raised cheeks, task gaze and the
    // reaction to a cup. Only the fleeting reflex blink is suppressed.
    const blink = mood.holdPose?0:smooth(phase, -.093, -.012) * (1 - smooth(phase, .01, .136))
    shape[morph.blink] = restingLids + (1 - restingLids) * blink
    const response=mood.replyStrength??0
    const responseTime=mood.replyAge??0
    const reluctant=mood.reply==='chat'&&!mood.engaged?response:0
    const issue=parting?(finishing?parting.disappointed:0):Math.max(mood.cupConcern??0,desk?.distraction??0)
    concern=dt?T.MathUtils.damp(concern,issue,12,dt):issue
    // A confirmed order reassures a particular guest. A brisk exchange
    // lands especially well for people who prefer a quick interaction.
    const relief=mood.reply==='confirm'?(tone==='particular'?.84:.44):
      mood.reply==='quick'?(tone==='brisk'||tone==='reserved'?.76:.32):0
    const pleased=(mood.engaged?response:relief*response)*(1-concern)
    // People acknowledge a greeting with a short brow flash before
    // settling into listening. Timing belongs to the exchange, so an
    // arrival late in the idle capture still meets the barista's eyes.
    const greeting=!!mood.checking||!!mood.atTill
    if(greeting&&!addressed)exchange=0
    addressed=greeting
    exchange+=dt
    const interest=parting?0:contact*(1-(desk?.down??0))
    const notice=interest*smooth(exchange,0,.184)*(1-smooth(exchange,.258,.74+.18*expressive))
    const answer=smooth(responseTime,0,.163)*(1-smooth(responseTime,.26,.724))*response
    const engaging=interest*(1-concern)*(1-reluctant)
    shape[morph.blink]*=1-(1-blink)*(.47*notice+.23*answer)
    const ease = parting?1-.84*issue:mood.ready?1:smooth(mood.patience ?? 1, .07, .73)
    welcome = T.MathUtils.damp(welcome, ease, 5, dt)
    // A warm greeting can settle into a closed-mouth listening pose. Keep
    // a quieter expression while waiting in line or concentrating on work.
    const open=tone==='chatty'?.84:tone==='easygoing'?.64:
      tone==='reserved'?.14:tone==='brisk'?.24:tone==='particular'?.31:.48
    const counter=role==='staff'?(mood.work==='cash'?.81:mood.work==='idle'?.31:.039):
      mood.main===false?.046+.12*open:open
    const table=mood.company?.62: .12
    const engage=(1-step*.86)*T.MathUtils.lerp(counter,table,seated)
    sociable=T.MathUtils.damp(sociable,engage,5,dt)
    // A collected order brings a smile at pickup. At the table, settle
    // back into a resting expression until another person makes a point.
    const thanks=parting?(finishing?parting.smile:0):mood.ready?1:0
    gratitude=T.MathUtils.damp(gratitude,thanks*(1-concern)*(1-seated),6.8,dt)
    const smile=T.MathUtils.lerp((.27 + .17 * seed + .104 * Math.cos(time * .82))*sociable,
      .61+.15*sociable,gratitude)
    const warmth = welcome * Math.min(.91,smile+.52*pleased) * (1 - (.57-.18*pleased)*speech) * (1-.77*reluctant)
      * (1 - seated * (.57 + .18 * Math.cos(1.64 * time))) * (1-.91*concern)
    const corners=T.MathUtils.lerp(.14+.41*sociable,.46,gratitude)
    shape[morph.smile] = .035 + corners * welcome*(1-.66*reluctant)*(1-.88*concern) + .19*pleased + .19*replyNod + .031 * Math.sin(time * .76)
    // The large smile parts the lips by nearly 7 mm on these rigs. A
    // restrained smile lives in the corners and cheeks, leaving the jaw
    // closed until a syllable or a broad grin actually needs it open.
    const grin=warmth*smooth(warmth,.18,.52)
    shape[morph.bigSmile] = grin
    const attentive=welcome*engaging*(.081+.174*sociable+.11*notice)
    shape[morph.cheeks] = warmth * .63 + .126*replyNod+.38*attentive
    shape[morph.cheek] = .09 + .052 * Math.cos(time * .8)
    shape[morph.squint] = (.153 + warmth * .26 + .12 * (1 - welcome) + .18*concern
      + .074*pleased + .101*reluctant - .108*notice) * (1 - blink)
    shape[morph.brow] = .032 + .18*reluctant + .401*concern + (1 - welcome) * .18
      + speech * (.098 + .081 * Math.sin(time * 4)) + .073*contact*(1-concern) + .131*replyNod
      + notice*(.16+.115*expressive) + .22*answer
    if(morph.cornerLift!==undefined){
      // The corners lift before the jaw opens, with a smaller response
      // on one side. A disappointed guest knits the inner brows and
      // pulls the mouth down, without producing a reversed open smile.
      const lift=attentive+.43*warmth+.173*grin+.158*pleased+.134*replyNod
      const mouth=(1-sip)*(1-(bite?.chew??0))*(1-(bite?.reach??0))
      shape[morph.cornerLift]=mouth*(lift*(1-.33*speech)-.341*concern-.114*reluctant)
      shape[morph.cornerBias]=mouth*side*(.19*lift+.093*pleased-.123*reluctant
        +.064*interest*Math.sin(time*1.84+gazePhase))
      shape[morph.arch]=side*(.142*interest+.18*notice+.35*reluctant+.28*concern
        +.12*answer+.057*company+.083*speech*Math.sin(3.7*time+gazePhase))
    }

    // Vary syllable length and leave short gaps with closed lips between
    // phrases. These gestures accompany orders without a voice recording.
    const syllable = time * (14.6 + 1.92 * seed) + .88 * Math.sin(time * 4.2)
    const voice = speech * (.74 + .26 * Math.cos(6.9 * time)) * smooth(Math.sin(time * 5.07), -.98, -.56)
    shape[morph.aa] = voice * .345 * Math.max(0, Math.sin(syllable))
    shape[morph.ee] = voice * .286 * Math.max(0, -Math.sin(syllable)) + grin * .085
    shape[morph.oh] = voice * .195 * Math.max(0, Math.cos(time * 8))

    if(sip){
      shape[morph.smile]*=1-.82*sip
      shape[morph.bigSmile]*=1-.92*sip
      if(bite?.reach)shape[morph.aa]+=.458*bite.open
      else shape[morph.oh]+=.266*lift
      shape[morph.blink]+=.17*lift*(1-shape[morph.blink])
    }
    if(bite?.chew){
      const jaw=.5+.5*Math.cos(10.8*time+.49*Math.sin(time*3.6))
      shape[morph.aa]+=.069*jaw*bite.chew
      shape[morph.cheek]+=(.087+.154*(1-jaw))*bite.chew
      shape[morph.smile]*=1-.54*bite.chew
    }
    if (role === 'staff') {
      const greet = mood.work === 'cash' || mood.work === 'idle'
      attention = T.MathUtils.damp(attention, greet ? .83 : 0, 9, dt)
      const active=!!mood.workAim||mood.work==='brew'||mood.work==='mix'||mood.work==='tend'
      task=T.MathUtils.damp(task,active?1-step:0,9,dt)
      if(active)station=T.MathUtils.damp(station,mood.work==='mix'?1:mood.work==='tend'?.63:0,9,dt)
    }
    if(desk)task=desk.down*(1-contact)
    const call=desk?.call??0
    const focus = (role==='seated'?1:attention) * (1 - step) *
      Math.min(1,Math.max(contact,(role==='seated'?0:standing)+company+call+sip))
    const gazeTime=time+gazePhase
    const glance = Math.tanh(5 * Math.sin(gazeTime * 1.34))
    // A guest behind the person ordering may glance at the menu or
    // someone moving in the room. Keep the speaker's gaze on the till.
    const waiting=role==='guest'&&mood.main===false&&!mood.ready&&seated<.01
    const scan=waiting?smooth(Math.sin(time*.89),.08,.87):0
    let aside = (1 - welcome) * .26 * Math.cos(time * 1.65)
      + reluctant*(.084+.139*Math.sin(responseTime*6.86))+.43*hurry*(seed<.5?-1:1)
      + scan*(seed>.5?.24:-.31)+T.MathUtils.clamp(partner,-1.36,1.36)
    const nodAtTable=company*(.033+.014*Math.sin(time*1.43))+.156*replyNod
    let elevation=pitch*(1-company)+nodAtTable-.17*scan+.089*call+sip*(.524-.47*lift)
    if(bite?.reach)aside+=bite.side*.263*bite.reach*(1-bite.lift)
    if(talking)neck?.rotateX(.16*partner*talking)
    const called=mood.atPass?contact:0
    if(called)neck?.rotateX(.19*called)
    const tracking=task>.001||visiting||mood.company
    if(focus>.001||tracking){
      origin.set(0,0,0)
      joint.identity()
      for(const bone of chain){
        if(tracking)origin.add(point.copy(bone.position).applyQuaternion(joint))
        joint.multiply(bone.quaternion)
      }
      neckInverse.copy(joint).invert()
      if(tracking)origin.add(point.copy(head.position).applyQuaternion(joint))
      if(talking){
        friend.copy(mood.partnerEyes!).sub(origin)
        const radius=Math.hypot(friend.x,friend.z)
        const yaw=Math.atan2(friend.x,friend.z)
        const tilt=Math.atan2(.081-friend.y,radius)
        const shift=mood.interrupted||mood.checking?undefined:mood.turn
        const member=mood.member??0
        const recall=shift?.member===member?shift.recall??0:0
        const follow=shift?.next===member?shift.follow??0:0
        const side=Math.abs(yaw)>.61?-Math.sign(yaw):gazePhase<2.5?-1:1
        const away=side*(.274+.037*Math.cos(time*13))*recall
        const lower=.332*follow
        // Eyes lead a change of speaker. The head follows a gesture
        // more closely than it follows a passing thought.
        const limit=following?lookStep:0
        bearing=turnToward(bearing,T.MathUtils.clamp(yaw+.29*away,-1.93,1.93),15,3.92,limit)
        slope=turnToward(slope,tilt+.68*lower+.053*recall,14,2.4,limit)
        following=true
        aside=T.MathUtils.lerp(aside,bearing,talking)
        elevation=T.MathUtils.lerp(elevation,slope+nodAtTable,talking)
        const target=T.MathUtils.clamp(yaw+away,bearing-.326,bearing+.326)
        fixationYaw=turnToward(fixationYaw,target,68,7.6,limit)
        const pitch=T.MathUtils.clamp(tilt+lower+.142*recall,slope-.282,slope+.282)
        friend.set(radius*Math.sin(fixationYaw),.081-radius*Math.tan(pitch),radius*Math.cos(fixationYaw))
      }
      if(visiting){
        owner.copy(visiting).sub(origin)
        // The head follows part of the glance. Both eyes finish the turn
        // toward the same spot on the counter before eye contact resumes.
        owner.y-=.62*(mood.cupGlance??0)
        const yaw=Math.atan2(owner.x,owner.z)
        const tilt=Math.atan2(.081-owner.y,Math.hypot(owner.x,owner.z))
        aside=T.MathUtils.lerp(aside,T.MathUtils.clamp(yaw,-1.21,1.21),contact)
        elevation=T.MathUtils.lerp(elevation,T.MathUtils.clamp(tilt,-.47,.53),contact)
      }
    }
    if (focus > .001 || visiting) {
      // All rotations here are in the visitor's space, independent of the
      // camera. A player walking around the shop won't drag everyone's gaze.
      const assent=(mood.reply==='confirm'?.106:mood.reply==='quick'?.078:.04)
        *Math.max(0,Math.sin(responseTime*7.92))*response
      const goodbye=parting?parting.nod*(1-smooth(Math.abs(finishing-.922),0,.185)):0
      const acknowledge=notice*(.047+.038*expressive)*Math.sin(6.72*exchange-.63)
      const listen=interest*(1-speech)*(1-response)
      const nod = speech * .032 * Math.sin(time * 4.66)+assent+goodbye+acknowledge
        + .037*listen-.05*reluctant
      target.set(.8 * elevation + .014 * Math.sin(time * 1.6) + nod,
        .065 * Math.sin(.79 * time) + (.72+.22*talking+.15*called) * aside,
        side*(.081*pleased-.066*reluctant+.064*listen+.032*notice)
          + .025 * Math.cos(.86 * time) + speech * .016 * Math.sin(2.14 * time)
          + contact*(.032+.021*sociable+.057*concern)*Math.cos(.61*time+4.3*seed), 'YXZ')
      look.setFromEuler(target).multiply(restHead).premultiply(neckInverse)
      head.quaternion.slerp(look, (.793 + .067 * speech + .127*(company+call+sip)+.117*called) * focus)
      headInverse.copy(head.quaternion).invert().multiply(neckInverse)
    }
    if(task>.001){
      // Start the nod at the neck. The eyes complete the turn separately,
      // converging on the liquid even when the capture leans over the bowl.
      aim.copy(tray).lerp(bowl,station)
      aim.y+=.067+.011*station
      if(mood.work==='tend')aim.z+=.25
      aim.x+=.004*Math.tanh(5*Math.sin(time*1.73))
      aim.z+=.003*Math.sin(time*1.04)
      if(mood.whiskOffset)aim.addScaledVector(mood.whiskOffset,.4*station)
      if(mood.workAim)aim.copy(mood.workAim)
      if(desk)aim.copy(desk.target)
      const dx=aim.x-origin.x,dz=aim.z-origin.z
      const angle=Math.atan2(origin.y+.081-aim.y,Math.hypot(dx,dz-.092))
      const down=Math.min(1.09,.78*angle)+.013*Math.cos(time*2.04)
      const yaw=.7*Math.atan2(dx,Math.max(.188,dz))
      // Eyes dart to a nearby voice first. Keep the neck's turn slow
      // enough to follow a closing cover all the way across the lap.
      const lead=(mood.packing||mood.workAim)&&watching?dt:0
      workPitch=turnToward(workPitch,down,15,3.5,lead)
      workYaw=turnToward(workYaw,yaw,15,3.5,lead)
      target.set(workPitch,workYaw,.037*Math.cos(.72*time),'YXZ')
      look.setFromEuler(target).multiply(restHead).premultiply(neckInverse)
      head.quaternion.slerp(look,task)
      joint.multiply(head.quaternion)
      headInverse.copy(joint).invert()
      shape[morph.blink]+=.174*down*task*(1-shape[morph.blink])
    }
    watching=task>.001
    if(mood.company){
      // Store the physical bridge of the nose in actor coordinates. Only
      // the head rotation changes this point, never the pupil direction.
      const eyes=mood.eyeLine??=new T.Vector3()
      if(task<=.001)joint.multiply(head.quaternion)
      eyes.copy(bridge).applyQuaternion(joint).add(origin)
      if(talking&&focus>.001){
        friend.x+=.011*glance
        fixation.copy(friend).applyQuaternion(headInverse)
      }
    }else mood.eyeLine=undefined
    // Alternate fixation between the two eyes with brief, irregular
    // saccades. Move the target for both eyes together to preserve vergence.
    if(visiting){
      const sweep=Math.sin(2.34*gazeTime+seed*3.5)+.37*Math.sin(4.72*gazeTime)
      owner.x+=.014*Math.tanh(8*sweep)
      owner.y-=.009*smooth(Math.sin(1.52*gazeTime+.52*Math.sin(3.12*gazeTime)),.72,.95)
    }
    lashes?.()
    for (let i = 0; i < 2; i++) {
      const eye = eyes[i].quaternion.copy(eyeRest[i])
      if (focus > .001) {
        const convergence = i === 0 ? -.017 : .017
        target.set(elevation + .008 * Math.tanh(5 * Math.sin(time * 1.22)), aside + convergence + .018 * glance, 0, 'YXZ')
        look.setFromEuler(target).multiply(restHead).multiply(eyeRest[i]).premultiply(headInverse)
        eye.slerp(look, .91 * focus)
      } else {
        eyes[i].rotateY(.026 * glance)
      }
      if(talking&&focus>.001){
        point.copy(fixation).sub(eyes[i].position).normalize()
        axis.set(1,0,0).applyQuaternion(eyeRest[i])
        correction.setFromUnitVectors(axis,point).multiply(eyeRest[i])
        look.copy(eyeRest[i]).rotateTowards(correction,.55)
        eye.slerp(look,talking*.97)
      }
      if(visiting){
        // Each eye has its own displacement from the head. Converge on the
        // owner's eyes as we complete the turn, avoiding a fixed distant stare.
        point.copy(owner).applyQuaternion(headInverse).sub(eyes[i].position).normalize()
        axis.set(1,0,0).applyQuaternion(eyeRest[i])
        correction.setFromUnitVectors(axis,point).multiply(eyeRest[i])
        look.copy(eyeRest[i]).rotateTowards(correction,.51)
        eye.slerp(look,contact*(.93+.041*called))
      }
      if(task>.001){
        point.copy(aim).sub(origin).applyQuaternion(headInverse).sub(eyes[i].position).normalize()
        axis.set(1,0,0).applyQuaternion(eyeRest[i])
        correction.setFromUnitVectors(axis,point).multiply(eyeRest[i])
        look.copy(eyeRest[i]).rotateTowards(correction,.51)
        eye.slerp(look,task)
      }
    }
  }
}
