import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {expression} from './expression'

function sitter(customer:string,member=0,holdPose=false){
  const actor=new T.Group(),head=new T.Bone(),face=new T.SkinnedMesh()
  face.name='actor_head'
  head.name='Head'
  actor.add(face,head)
  const eyes=['LEye','REye'].map((name,i)=>{
    const eye=new T.Bone()
    eye.name=name
    eye.position.x=i?-.03:.03
    eye.rotation.y=-Math.PI/2
    head.add(eye)
    return eye
  })
  const keys=['blink','smile','bigSmile','squint','cheeks','brow','cheek','aa','ee','oh','arch','cornerBias','cornerLift']
  face.morphTargetDictionary=Object.fromEntries(keys.map((name,i)=>[name,i]))
  face.morphTargetInfluences=keys.map(()=>0)
  const run=expression(actor,'guest','f',.39,'guest0')
  const mood={customer,member,holdPose,main:true,checking:true,ownerPoint:new T.Vector3(.04,.03,1.7)}
  return (time:number,concern=0,reply?:boolean)=>{
    run(1/60,time,0,0,1,{...mood,ready:reply===undefined,cupConcern:concern,
      reply:reply===undefined?undefined:'chat',engaged:reply,replyStrength:reply===undefined?0:1,replyAge:time})
    const amount=(name:string)=>face.morphTargetInfluences![face.morphTargetDictionary![name]]
    return {blink:amount('blink'),squint:amount('squint'),brow:amount('brow'),grin:amount('bigSmile'),
      cheek:amount('cheeks'),eye:eyes[0].quaternion.y,arch:amount('arch'),
      tilt:amount('cornerBias'),lift:amount('cornerLift')}
  }
}

test('a greeting settles into a different expression for a warm reply, refusal or problem',()=>{
  const warm=sitter('Jane'),declined=sitter('Jane'),issue=sitter('Jane')
  const frames=Array.from({length:90},(_,i)=>[warm(i/60,0,true),declined(i/60,0,false),issue(i/60,1)])
  const [pleased,quiet,worried]=frames.at(-1)!
  assert(frames[15][0].brow>pleased.brow+.24)
  assert(pleased.lift>.5&&quiet.lift<0&&worried.lift<-.2)
  assert(pleased.tilt*quiet.tilt<0)
  assert(Math.abs(quiet.arch)>Math.abs(pleased.arch)+.27)
  for(const frame of frames)for(const weights of frame){
    assert(Object.values(weights).every(Number.isFinite))
    assert(Math.abs(weights.arch)<1&&Math.abs(weights.tilt)<.48)
  }
})

test('named visitors and companions on one rig blink and refocus independently across visits',()=>{
  const trace=(name:string,member:number)=>{
    const animate=sitter(name,member)
    const frames=Array.from({length:840},(_,i)=>animate(i/60))
    const peaks=frames.flatMap((frame,i)=>frame.blink>.84&&frames[i-1]?.blink<.84?[i]:[])
    assert(peaks.length>=2&&peaks.length<=6)
    return {peaks,aim:frames.slice(90,112).map(f=>f.eye)}
  }
  const first=trace('Ivy',0)
  assert.deepEqual(trace('Ivy',0),first)
  for(const other of [trace('Mei',0),trace('Ivy',1)]){
    assert.notDeepEqual(other.peaks,first.peaks)
    assert.notDeepEqual(other.aim,first.aim)
  }
})

test('held frames skip reflex blinks while preserving smiles, concern and eye contact',()=>{
  const live=sitter('Hana'),held=sitter('Hana',0,true)
  let seen=false
  for(let i=0;i<660;i++){
    const concern=i>359?1:0
    const a=live(i/60,concern),b=held(i/60,concern)
    assert(b.blink<.18)
    assert.equal(a.eye,b.eye)
    assert.equal(a.grin,b.grin)
    assert.equal(a.cheek,b.cheek)
    assert.equal(a.brow,b.brow)
    if(a.blink>.9){
      seen=true
      assert(b.squint>a.squint+.1)
    }
    if(i===340)assert(b.grin>.52&&b.cheek>.29)
    if(i===650)assert(b.grin<.02&&b.brow>.37)
  }
  assert(seen)
})
