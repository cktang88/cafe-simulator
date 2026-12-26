import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import * as T from 'three'
import {decodeGrips,hold} from './prepGrip'
import {clearShot,motion} from './prepStage'
import {prepStep} from './prepSteps'
import {preparation} from '../sim/preparation'
import {createGame} from '../sim'

const asset=readFileSync('public/bar/grip.mesh')
const bytes=asset.buffer.slice(asset.byteOffset,asset.byteOffset+asset.byteLength) as ArrayBuffer

test('packed grip meshes retain smooth normals, ambient shading and shared buffers',()=>{
  assert(bytes.byteLength<260000)
  assert.throws(()=>decodeGrips(bytes.slice(0,114)))
  decodeGrips(bytes)
  for(const name of ['handle','whisk','press'] as const){
    const one=hold(new T.Group(),name,0,0,0,0)!
    const two=hold(new T.Group(),name,0,0,0,0)!
    const mesh=one.children[0] as T.Mesh
    assert.equal(mesh.geometry,(two.children[0] as T.Mesh).geometry)
    assert(mesh.userData.shared)
    const {position,normal,color}=mesh.geometry.attributes
    const n=new T.Vector3()
    for(let i=0;i<position.count;i++){
      assert(Math.abs(n.fromBufferAttribute(normal,i).length()-1)<.015)
      assert(color.getX(i)>0&&color.getX(i)<=1)
    }
    assert(mesh.geometry.index!.array.every(i=>i<position.count))
    assert(mesh.geometry.index!.count/3<8000)
  }
})

test('gloves follow the moving tool throughout brewing, frothing, sifting, pouring and whisking',async()=>{
  decodeGrips(bytes)
  const {products,brand}=createGame()
  const order={modifier:'',takeaway:false}
  const attachments=new Set<string>()
  for(const product of products.filter(p=>['latte','matcha','filter','black-tea','lemonade','smoothie'].includes(p.base))){
    for(const step of preparation(product,order)){
      const s=await prepStep({product,order,brand,detail:false},step)
      for(const root of [s.live,s.still]){
        const hand=root.getObjectByName('barista-grip')
        if(!hand)continue
        const tool=hand.parent!
        attachments.add(tool.name)
        const local=hand.position.clone()
        for(const u of [0,.26,.75,1]){
          s.pose(motion(.45+u,1+u,u));root.updateMatrixWorld()
          const center=hand.getWorldPosition(new T.Vector3())
          assert(tool.worldToLocal(center).distanceTo(local)<.000001)
        }
      }
      clearShot(s)
    }
  }
  for(const tool of ['pitcher','kettle','sieve','whisk','scoop','blender','pressed-lemon'])assert(attachments.has('prep-'+tool),tool)
})
