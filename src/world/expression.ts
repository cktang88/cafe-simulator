import * as T from 'three'
import type { Role, Work } from './people'

type Mood = {patience?:number, ready?:boolean, work?:Work, company?:boolean, member?:number}

// Each motion capture drives a shared body rig. The face can keep listening,
// blink and change focus independently of the capture's broad head turns.
export function expression(actor:T.Group,role:Role,rig:string,seed:number) {
  const face = actor.getObjectByName('actor_head') as T.SkinnedMesh
  const shape = face.morphTargetInfluences!
  const morph = face.morphTargetDictionary!
  const eyes = [actor.getObjectByName('LEye')!, actor.getObjectByName('REye')!]
  const eyeRest = eyes.map(o => o.quaternion.clone())
  const head = actor.getObjectByName('Head')!
  const chain: T.Object3D[] = []
  for (let b = head.parent; b && b !== actor; b = b.parent) chain.unshift(b)
  const restHead = head.getWorldQuaternion(new T.Quaternion())
  const look = new T.Quaternion(), neckInverse = new T.Quaternion()
  const headInverse = new T.Quaternion(), target = new T.Euler()
  const lidInterval = 3.15 + 1.66 * seed
  const restingLids = (rig === 'f' ? .087 : .042) + .034 * seed
  // A register guest's eyes are ~1.7 m from the barista. The two eyes
  // converge separately by about one degree at that distance.
  const pitch = rig === 'm' ? .078 : .047
  const smooth = T.MathUtils.smoothstep
  let welcome = 1, attention = role === 'guest' ? 1 : 0

  return (dt:number, time:number, step:number, speech:number, standing:number, mood:Mood) => {
    const seated = role === 'seated' ? 1 : 1 - standing
    const company = mood.company ? smooth(seated, .55, 1) : 0
    if (company) {
      // Alternate short speaking turns within a pair. The age offset
      // cancels each person's individual blink and expression phase.
      const turn = Math.sin((time - seed * 9) * .946 + (mood.member ?? 0) * Math.PI)
      speech = Math.max(speech, .68 * company * smooth(turn, .16, .56))
    }
    const phase = (time + .18 * Math.sin(time * .91) + .09 * Math.cos(time * 1.39)) % lidInterval - 1.5
    const blink = smooth(phase, -.093, -.012) * (1 - smooth(phase, .01, .136))
    shape[morph.blink] = restingLids + (1 - restingLids) * blink
    const ease = mood.ready ? 1 : smooth(mood.patience ?? 1, .07, .73)
    welcome = T.MathUtils.damp(welcome, ease, 5, dt)
    const smile = mood.ready ? .77 : (.29 + .17 * seed + .105 * Math.cos(time * .82))
    const warmth = welcome * smile * (1 - .57 * speech)
      * (1 - seated * (.57 + .18 * Math.cos(1.64 * time)))
    shape[morph.smile] = .045 + .46 * welcome + .044 * Math.sin(time * .76)
    shape[morph.bigSmile] = warmth
    shape[morph.cheeks] = warmth * .59
    shape[morph.cheek] = .09 + .052 * Math.cos(time * .8)
    shape[morph.squint] = (.16 + warmth * .14 + .12 * (1 - welcome)) * (1 - blink)
    shape[morph.brow] = .032 + (1 - welcome) * .18 + speech * (.092 + .073 * Math.sin(time * 4))

    // Vary syllable length and leave short gaps with closed lips between
    // phrases. These gestures accompany orders without a voice recording.
    const syllable = time * (14.6 + 1.92 * seed) + .88 * Math.sin(time * 4.2)
    const voice = speech * (.74 + .26 * Math.cos(6.9 * time)) * smooth(Math.sin(time * 5.07), -.98, -.56)
    shape[morph.aa] = voice * .345 * Math.max(0, Math.sin(syllable))
    shape[morph.ee] = voice * .286 * Math.max(0, -Math.sin(syllable)) + warmth * .115
    shape[morph.oh] = voice * .195 * Math.max(0, Math.cos(time * 8))

    if (role === 'staff') {
      const greet = mood.work === 'cash' || mood.work === 'idle'
      attention = T.MathUtils.damp(attention, greet ? .83 : 0, 9, dt)
    }
    const focus = attention * (1 - step) * (standing + .36 * company)
    const glance = Math.tanh(5 * Math.sin(time * 1.34))
    const aside = (1 - welcome) * .26 * Math.cos(time * 1.65)
    if (focus > .001) {
      // All rotations here are in the visitor's space, independent of the
      // camera. A player walking around the shop won't drag everyone's gaze.
      neckInverse.identity()
      for (const bone of chain) neckInverse.multiply(bone.quaternion)
      neckInverse.invert()
      const nod = speech * .032 * Math.sin(time * 4.66)
      target.set(.8 * pitch + .014 * Math.sin(time * 1.6) + nod,
        .065 * Math.sin(.79 * time) + .72 * aside,
        .025 * Math.cos(.86 * time) + speech * .016 * Math.sin(2.14 * time), 'YXZ')
      look.setFromEuler(target).multiply(restHead).premultiply(neckInverse)
      head.quaternion.slerp(look, (.793 + .067 * speech) * focus)
      headInverse.copy(head.quaternion).invert().multiply(neckInverse)
    }
    for (let i = 0; i < 2; i++) {
      const eye = eyes[i].quaternion.copy(eyeRest[i])
      if (focus > .001) {
        const convergence = i === 0 ? -.017 : .017
        target.set(pitch + .008 * Math.tanh(5 * Math.sin(time * 1.22)), aside + convergence + .018 * glance, 0, 'YXZ')
        look.setFromEuler(target).multiply(restHead).multiply(eyeRest[i]).premultiply(headInverse)
        eye.slerp(look, .91 * focus)
      } else {
        eyes[i].rotateY(.026 * glance)
      }
    }
  }
}
