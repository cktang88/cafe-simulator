import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {createGame} from '../sim'
import {preparation} from '../sim/preparation'
import {coldLevels} from './coldPour'
import {prepStep} from './prepSteps'
import {clearShot,motion} from './prepStage'
import {drinkSurface} from './drink'
import {drinkBlend,hex} from './drinkLiquid'

const g=createGame()
const drinks=g.products.filter(p=>p.temp==='iced'&&!['smoothie','frappe'].includes(p.base))

test('floating ice displaces water, a light scoop leaves more headroom in either glass',()=>{
  for(const p of drinks)for(const takeaway of [true,false]){
    const full=coldLevels(p,{takeaway,modifier:''})
    const light=coldLevels(p,{takeaway,modifier:'Light ice'})
    assert.equal(full.ready,light.ready)
    assert.equal(full.ready,full.ice(0))
    assert.equal(full.pour(0),full.concentrate(1))
    assert.equal(full.pour(1),full.ready)
    assert(full.ready>0&&full.ready<light.ice(1)&&light.ice(1)<1)
    assert(Math.abs(full.ice(1)-1)<1e-10)
    for(let i=0;i<32;i++){
      assert(full.pour(i/32)<full.pour((i+1)/32))
      assert(full.ice(i/32)<full.ice((i+1)/32))
    }
  }
})

test('ice follows the poured drink without resetting the level or pre-applying garnish',async()=>{
  for(const p of drinks.filter(p=>p.base!=='filter')){
    const product={...p,topping:'chips'}
    const order={takeaway:false,modifier:''}
    const steps=preparation(product,order)
    let final=0
    for(const step of steps.slice(-2)){
      const s=await prepStep({product,brand:g.brand,order,detail:false},step)
      const cup=s.live.getObjectByName('drink-'+p.id) as T.Group
      assert(cup,p.id)
      const garnish=cup.getObjectByName('recipe-finish')!
      s.pose(motion(0,0,0))
      if(step.action==='finish'){
        assert(Math.abs(drinkSurface(cup)-final)<1e-8,p.id+' lost liquid before the ice arrived')
      }
      assert(!garnish.visible,p.id)
      s.pose(motion(1,.52,1))
      assert.equal(garnish.visible,step.action==='finish',p.id)
      final=drinkSurface(cup)
      clearShot(s)
    }
  }
})

test('chai concentrate, oat milk and matcha have distinct dosing and color',async()=>{
  const product=drinks.find(p=>p.base==='chai')!
  const order={takeaway:false,modifier:'Oat milk'}
  const steps=preparation(product,order)
  const colors:number[]=[]
  for(const step of steps.slice(0,2)){
    const s=await prepStep({product,brand:g.brand,order,detail:false},step)
    const m=s.live.getObjectByName('pour-stream') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    colors.push(m.material.color.getHex())
    clearShot(s)
  }
  assert.deepEqual(colors,[0x80431e,0xf4ddbc])
  assert.deepEqual(steps.map(s=>s.liquid),['concentrate','milk',undefined])
  assert.equal(steps[1].target,product.ingredients.milk)
  const tonic=drinks.find(p=>p.base==='matcha-tonic')!
  const layer=preparation(tonic,{takeaway:false,modifier:''}).at(-2)!
  assert.equal(layer.liquid,'matcha')
  assert(layer.hint.includes(tonic.ingredients.tonic+' ml'))
  assert.equal(layer.target,45)
})

test('a light scoop transfers three pieces and a full scoop transfers six to the same glass',async()=>{
  const product=drinks.find(p=>p.base==='matcha')!
  const m=new T.Matrix4(),pt=new T.Vector3()
  for(const modifier of ['','Light ice']){
    const order={takeaway:true,modifier}
    const shot=await prepStep({product,brand:g.brand,order,detail:false},preparation(product,order).at(-1)!)
    const cup=shot.live.getObjectByName('drink-'+product.id) as T.Group
    const ice=shot.live.getObjectByName('floating-ice')!
    assert(ice instanceof T.InstancedMesh)
    assert.equal(ice.count,modifier?3:6)
    assert.equal(shot.live.getObjectsByProperty('name','floating-ice').length,1)
    for(const duration of [.03,1.3]){
      let last=0
      for(let i=0;i<=72;i++){
        const time=duration*Math.min(1,i/50)
        const motionStep=motion(time,time/2.1,Math.max(0,(i-50)/22))
        shot.pose(motionStep)
        const level=drinkSurface(cup)
        assert(level>=last)
        last=level
        for(let j=0;j<ice.count;j++){
          ice.getMatrixAt(j,m)
          pt.setFromMatrixPosition(m).sub(cup.position)
          assert(Number.isFinite(pt.length()))
          if(!i)assert(pt.y>.22,'All cubes should start in the scoop')
          if(pt.y<=.155)assert(Math.hypot(pt.x,pt.z)<.022,'Cube clears the mouth')
          if(motionStep.finish>.65){
            assert(pt.y<level&&pt.y>level-.04)
            assert(Math.hypot(pt.x,pt.z)<.019)
          }
        }
      }
    }
    clearShot(shot)
  }
})

test('tonic stays pale before the whisked matcha lands and chai starts as dark concentrate',async()=>{
  const order={takeaway:false,modifier:''}
  for(const [id,first] of [['matcha-tonic',0xd5cea0],['chai',0x80431e]] as const){
    const product=drinks.find(p=>p.base===id)!
    const stage=preparation(product,order).at(-2)!
    const shot=await prepStep({product,order,brand:g.brand,detail:false},stage)
    const surface=shot.live.getObjectByName('liquid-surface') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    shot.pose(motion(0,0,0))
    assert.equal(surface.material.color.getHex(),first)
    shot.pose(motion(1.7,.5,1))
    assert.equal(surface.material.color.getHex(),hex(drinkBlend(product,true).top))
    clearShot(shot)
  }
})
