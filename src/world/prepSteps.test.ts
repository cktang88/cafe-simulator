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

test('loose leaf infusions darken gradually and receive ice only after removing the basket',async()=>{
  const {products,brand}=createGame()
  const order={takeaway:false,modifier:''}
  for(const product of products.filter(p=>p.base.endsWith('-tea')&&p.temp==='iced')){
    const steps=preparation(product,order)
    let last=0
    for(const [i,step] of steps.entries()){
      const s=await prepStep({product,brand,order,detail:false},step)
      const body=s.live.getObjectByName('liquid-column') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
      const floating=s.live.getObjectByName('floating-ice')!
      for(const m of [motion(.1,.1,0),motion(1,.5,0),motion(2,1,1)]){
        s.pose(m)
        if(i<2){
          assert(!floating.visible)
          assert(body.material.opacity>=last)
          last=body.material.opacity
        }else if(m.finish)assert(floating.visible)
      }
      clearShot(s)
    }
    assert(Math.abs(last-.54)<.0001)
  }
})

test('house oat recipes and guest substitutions steam and pour the same without changing the menu',async()=>{
  const {products,brand}=createGame()
  const latte=products.find(p=>p.id==='latte-hot')!
  const sample=async(oat:boolean,modifier:string)=>{
    const order={takeaway:false,modifier}
    const product=oat?{...latte,milk:'oat' as const}:latte
    const steps=preparation(product,order)
    const steam=await prepStep({product,brand,order,detail:false},steps.at(-2)!)
    const finish=await prepStep({product,brand,order,detail:false},steps.at(-1)!)
    const foam=steam.live.getObjectByName('microfoam')!.children[0] as T.Mesh
    const flow=finish.live.getObjectByName('pour-stream') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    const result=[foam.geometry.attributes.color.getZ(0),flow.material.color.getHex()]
    clearShot(steam)
    clearShot(finish)
    return result
  }
  const house=await sample(true,'')
  assert.deepEqual(await sample(false,'Oat milk'),house)
  const regular=await sample(false,'')
  assert.notEqual(regular[0],house[0])
  assert.notEqual(regular[1],house[1])
  assert.equal(latte.milk,'whole')
})
