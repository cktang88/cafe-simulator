import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {preparation} from '../sim/preparation'
import {prepStep} from './prepSteps'
import {clearShot,motion} from './prepStage'

test('every menu recipe has a finite 3D stage throughout each preparation action',async()=>{
  const {products,brand}=createGame()
  const kinds=new Set<string>()
  for(const product of products){
    for(const takeaway of product.category==='bakery'?[true,false]:[false]){
      const order={takeaway,modifier:''}
      for(const step of preparation(product,order)){
        kinds.add(step.action)
        const s=await prepStep({product,brand,order,detail:false},step)
        assert(s.eye.every(Number.isFinite)&&s.center.every(Number.isFinite))
        assert(s.span.every(axis=>axis>.1&&axis<2),product.id)
        const baseCount=s.live.children.length
        assert(baseCount>0)
        for(const m of [motion(0,0,0),motion(1.26,.61,0),motion(3.5,1.3,1)]){
          s.pose({...m,measure:step.target})
          assert.equal(s.live.children.length,baseCount)
          s.live.updateMatrixWorld()
          s.live.traverse(o=>{
            assert(o.matrixWorld.elements.every(Number.isFinite))
            if(o instanceof T.InstancedMesh)assert(o.instanceMatrix.array.every(Number.isFinite))
            if(o instanceof T.Mesh&&!o.userData.shared)assert(o.geometry.attributes.position.array.every(Number.isFinite))
          })
        }
        clearShot(s)
      }
    }
  }
  assert.deepEqual([...kinds].sort(),['blend','brew','dose','finish','pack','pour','steam','whisk'])
})

test('cups continue to fill as the timing indicator returns and all streams settle',()=>{
  let last=0
  for(let j=0;j<100;j++){
    const m=motion(.12*j,.061*j,0)
    assert(m.fill>=last&&m.fill<1)
    last=m.fill
  }
  const done=motion(2,.65,1)
  assert.equal(done.flow,0)
  assert.equal(done.fill,1)
})
