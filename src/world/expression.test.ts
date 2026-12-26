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
  const keys=['blink','smile','bigSmile','squint','cheeks','brow','cheek','aa','ee','oh']
  face.morphTargetDictionary=Object.fromEntries(keys.map((name,i)=>[name,i]))
  face.morphTargetInfluences=keys.map(()=>0)
  const run=expression(actor,'guest','f',.39,'guest0')
  const mood={customer,member,holdPose,main:true,checking:true,ownerPoint:new T.Vector3(.04,.03,1.7)}
  return (time:number,concern=0)=>{
    run(1/60,time,0,0,1,{...mood,ready:true,cupConcern:concern})
    const amount=(name:string)=>face.morphTargetInfluences![face.morphTargetDictionary![name]]
    return {blink:amount('blink'),squint:amount('squint'),brow:amount('brow'),grin:amount('bigSmile'),
      cheek:amount('cheeks'),eye:eyes[0].quaternion.y}
  }
}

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
