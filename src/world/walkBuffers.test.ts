import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {building,movement,transfers} from './walkRender/data'
import type {Lens} from './lens'

const bank={encode:()=>1}
function rig(){
  const geometry=new T.BufferGeometry()
  const source=Array.from({length:15},(_,i)=>[i/15,1-i/15,i%2?.5:0])
  geometry.setAttribute('position',new T.Float32BufferAttribute(source.flat(),3))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(source.flatMap(([a,b])=>[a,b,0,0]),4))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(source.flatMap(()=>[0,1,0,0]),4))
  geometry.setIndex([7,9,11,12,14,5])
  const mesh=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial())
  const root=new T.Bone(),hand=new T.Bone()
  root.add(hand)
  hand.position.set(.11,.14,.08)
  mesh.add(root)
  mesh.position.set(.15,.86,-1.2)
  mesh.bind(new T.Skeleton([root,hand]))
  hand.rotation.set(.45,.15,-.55)
  const actors=new T.Group(),camera=new T.PerspectiveCamera()
  actors.add(mesh)
  actors.rotation.y=.51
  actors.position.set(-1,.3,.4)
  const sample=movement({actors,camera} as Lens,bank)
  return {mesh,actors,sample}
}

test('compact actor vertex weights and moving bind transforms agree with Three in world coordinates',()=>{
  const {mesh,actors,sample}=rig()
  const frame=sample(355,243)
  const {vertex,skin,index}=frame.data.meshes[0]
  assert.equal(vertex.length,6*11)
  const joints=new Uint32Array(skin!.buffer)
  for(let tick=0;tick<3;tick++){
    const {pose,data}=tick?sample(355,243):frame
    if(tick)assert.equal(data.meshes.length,0)
    for(let i=0;i<6;i++){
      const from=mesh.geometry.index!.getX(i),v=index[i]
      const expected=mesh.getVertexPosition(from,new T.Vector3()).applyMatrix4(mesh.matrixWorld)
      const actual=new T.Vector3()
      for(let j=0;j<4;j++){
        const k=v*8+j
        const at=new T.Matrix4().fromArray(pose.palettes[0],joints[k]*16)
        const point=new T.Vector3().fromArray(vertex,11*v).applyMatrix4(at)
        actual.addScaledVector(point,skin![k+4])
      }
      assert.ok(expected.distanceTo(actual)<1e-6)
    }
    actors.rotation.y+=.24
    mesh.skeleton.bones[1].rotation.z+=.1
  }
  structuredClone(frame.data,{transfer:transfers(frame.data)})
  assert.equal(vertex.byteLength,0)
  assert.equal(mesh.geometry.attributes.position.array.length,45)
  assert.equal(mesh.geometry.index!.array.length,6)
  actors.visible=false
  assert.deepEqual(sample(244,335).pose.moving,[])
})

test('per-instance tint, winding and ranges survive a static worker upload',()=>{
  const root=new T.Group()
  const g=new T.PlaneGeometry()
  g.setDrawRange(3,3)
  const o=new T.InstancedMesh(g,new T.MeshStandardMaterial(),2)
  o.setColorAt(0,new T.Color(.7,.2,.35))
  o.setColorAt(1,new T.Color(.4,.3,.2))
  o.setMatrixAt(0,new T.Matrix4().makeScale(-1,1,1))
  o.setMatrixAt(1,new T.Matrix4().makeTranslation(2,0,0))
  root.add(o)
  const [a,b]=Array.from(building(root,bank)).flatMap(p=>p.meshes)
  assert.deepEqual(Array.from(a.index),[1,0,2])
  assert.deepEqual(Array.from(b.index),[0,1,2])
  assert.ok(Math.abs(a.vertex[6]-.7)<1e-5&&Math.abs(b.vertex[6]-.4)<1e-5)
  assert.equal(g.index!.count,6)
})

test('eating reveals the correct crumbs without reloading unchanged geometry during a walk',()=>{
  const actors=new T.Group(),camera=new T.PerspectiveCamera()
  const g=new T.BoxGeometry(),flakes=new T.Mesh(g,new T.MeshStandardMaterial())
  actors.add(flakes)
  const sample=movement({actors,camera} as Lens,bank)
  const advance=(first:number,count:number)=>{
    g.setDrawRange(first,count)
    return sample(350,250)
  }
  const initial=advance(0,6)
  assert.equal(initial.data.meshes[0].index.length,6)
  const same=advance(0,6)
  assert.equal(same.data.meshes.length,0)
  assert.deepEqual(same.pose.moving,initial.pose.moving)
  const next=advance(0,18)
  assert.equal(next.data.meshes[0].index.length,18)
  assert.notEqual(next.pose.moving[0],initial.pose.moving[0])
  const changed=advance(3,18)
  assert.notEqual(changed.pose.moving[0],next.pose.moving[0])
  assert.deepEqual(advance(0,0).pose.moving,[])
  assert.equal(advance(0,0).data.meshes.length,0)
  assert.equal(advance(0,24).data.meshes[0].index.length,24)
})
