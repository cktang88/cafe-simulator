import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {featureTargets,features} from './features'
import {dispose} from './build'

function face(){
  const root=new T.Group(),g=new T.BufferGeometry()
  const origin=new T.Vector3(0,1.61,.041)
  const p=[[-31,-1,11],[0,-6,22],[0,-34,40],[0,-60,27],[48,-38,0],[45,-74,-18],[0,-102,9],[0,-138,-6],[79,-25,-72]]
  g.setAttribute('position',new T.Float32BufferAttribute(p.flatMap(v=>v.map((x,i)=>x/1000+origin.getComponent(i))),3))
  g.morphTargetsRelative=true
  g.morphAttributes.position=['blink','smile'].map(name=>Object.assign(
    new T.Float32BufferAttribute(new Float32Array(p.length*3),3),{name}))
  const head=new T.SkinnedMesh(g,new T.MeshStandardMaterial())
  head.name='actor_head'
  head.material.onBeforeCompile=shader=>{shader.uniforms.hairTone={value:new T.Color()}}
  head.morphTargetInfluences![0]=.38
  featureTargets(head,origin,1)
  const hair=new T.SkinnedMesh(new T.BufferGeometry(),[new T.MeshStandardMaterial(),new T.MeshBasicMaterial()])
  hair.name='actor_opacity'
  root.add(head,hair)
  head.userData.shared=hair.userData.shared=true
  return {root,head,hair}
}

test('head shapes leave the socket, nose bridge, mouth seam, neck and ears stationary',()=>{
  const {head}=face()
  const targets=head.geometry.morphAttributes.position!
  assert.deepEqual(targets.map(attribute=>attribute.name),['blink','smile','breadth','chin','jaw','nose'])
  assert.deepEqual(head.morphTargetInfluences,[.38,0,0,0,0,0])
  const delta=(j:number,i:number)=>new T.Vector3().fromBufferAttribute(targets[j],i).length()
  for(const j of [2,3,4,5]){
    for(const i of [0,1,3,7,8])assert.equal(delta(j,i),0)
    for(let i=0;i<targets[j].count;i++)assert(delta(j,i)<.009)
  }
  assert(delta(2,4)>.004&&delta(3,6)>.005&&delta(4,5)>.005&&delta(5,2)>.003)
})

test('two people keep independent features and strand colors on shared rig geometry',()=>{
  const {root,head,hair}=face()
  const fit=(name:string,member=0)=>{
    const visitor=root.clone()
    features(visitor,1,name,member)
    const mesh=visitor.getObjectByName('actor_head') as typeof head
    const strands=visitor.getObjectByName('actor_opacity') as typeof hair
    const shader={uniforms:{} as Record<string,{value:T.Color}>}
    Reflect.apply(mesh.material.onBeforeCompile,mesh.material,[shader,{}])
    assert(mesh.geometry===head.geometry&&mesh.material!==head.material)
    assert.equal(mesh.morphTargetInfluences![0],.38)
    assert.deepEqual(strands.material[0].color,shader.uniforms.hairTone.value)
    assert.deepEqual(strands.material[1].color,hair.material[1].color)
    assert.notEqual(strands.material[1],hair.material[1])
    dispose(visitor)
    return mesh.morphTargetInfluences
  }
  const ruby=fit('Ruby')
  assert.notDeepEqual(ruby,fit('Isla'))
  assert.deepEqual(ruby,fit('Ruby'))
  assert.deepEqual(head.morphTargetInfluences,[.38,0,0,0,0,0])
  assert.deepEqual(hair.material[0].color,new T.Color())
})
