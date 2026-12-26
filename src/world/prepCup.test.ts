import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {decodeGrips} from './prepGrip'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {preparation} from '../sim/preparation'
import {vessel} from './drinkware'
import {prepStep} from './prepSteps'
import {motion,clearShot,lightVessels} from './prepStage'
import {espressoSpout,espressoTrayY} from './barMachine'

test('every takeaway drink ends in a labeled cup with a level base and room for foam',async()=>{
  const {brand,products}=createGame()
  const order={takeaway:true,modifier:''}
  for(const p of products.filter(p=>p.temp)){
    const v=vessel(p,true)
    const step=preparation(p,order).at(-1)!
    const s=await prepStep({product:p,brand,order,detail:false},step)
    s.pose(motion(1,.675,0))
    const cup=s.live.getObjectByName(p.temp==='iced'?'cold-cup':'paper-cup')
    assert(cup,p.id)
    const seal=s.live.getObjectByName('cup-seal')
    assert(seal,p.id)
    assert(s.live.getObjectByName('lid'),p.id)
    assert.equal(v.handled,false)
    assert.equal(v.saucer,0)
    assert(v.floor>0&&v.level>v.floor&&v.level<v.rim)
    s.live.updateMatrixWorld(true)
    const wall=new T.Box3().setFromObject(cup,true)
    const logo=new T.Box3().setFromObject(seal,true)
    assert(logo.min.y>wall.min.y&&logo.max.y<wall.max.y)
    assert(Math.abs(wall.max.y-wall.min.y-v.rim*.001)<.002)
    if(p.temp==='hot'&&p.category==='coffee')assert(v.rim*.001+espressoTrayY<espressoSpout.y-.018)
    clearShot(s)
  }
})

test('intermediate transfer glasses and dine-in cups stay unbranded',async()=>{
  const {brand,products}=createGame()
  for(const [id,takeaway,n] of [['latte-hot',false,-1],['latte-iced',true,1],['americano-hot',true,1],['filter-iced',true,2]] as const){
    const product=products.find(p=>p.id===id)!
    const order={takeaway,modifier:''}
    const step=preparation(product,order).at(n)!
    const s=await prepStep({product,brand,order,detail:false},step)
    assert(!s.live.getObjectByName('cup-seal'),id)
    clearShot(s)
  }
})

test('the final gesture carries the lid to the rim after every cube has landed',async()=>{
  const asset=readFileSync('public/bar/grip.mesh')
  decodeGrips(asset.buffer.slice(asset.byteOffset,asset.byteOffset+asset.byteLength) as ArrayBuffer)
  const {products,brand}=createGame()
  for(const id of ['latte-hot','matcha-iced','frappe-iced','black-tea-hot']){
    const product=products.find(p=>p.id===id)!
    const order={takeaway:true,modifier:''}
    const s=await prepStep({product,order,brand,detail:false},preparation(product,order).at(-1)!)
    const lid=s.live.getObjectByName('lid')!
    const cup=s.live.getObjectByName('cup-seal')!.parent!
    const level=cup.position.y+vessel(product,true).rim*.001
    const held=lid.getObjectByName('barista-grip')!.parent!
    let leftCounter=false
    for(let i=0;i<=32;i++){
      const m=motion(i/49,.05,i/32)
      s.pose(m)
      if(lid.position.y>.004&&lid.position.x<cup.position.x-.015){
        assert(held.visible)
        leftCounter=true
      }
      if(m.finish>.66){
        const ice=s.live.getObjectByName('floating-ice')
        if(id==='matcha-iced'){
          assert(ice instanceof T.InstancedMesh)
          const matrix=new T.Matrix4()
          for(let i=0;i<ice.count;i++){
            ice.getMatrixAt(i,matrix)
            assert(matrix.elements[13]<level-.01,'ice should be clear of the lid')
          }
        }
      }
      if(Math.abs(lid.position.x-cup.position.x)<.026)assert(lid.position.y>=level-.0001)
    }
    assert(leftCounter)
    assert(!held.visible)
    assert(lid.position.distanceTo(new T.Vector3(cup.position.x,level,cup.position.z))<.0001)
    clearShot(s)
  }
})

test('fixed opaque vessels retain their pose in the lit counter pass while milk still rises',async()=>{
  const {brand,products}=createGame()
  for(const [id,takeaway,opaque] of [['latte-hot',false,true],['latte-hot',true,true],['latte-iced',false,false],['mocha-hot',false,false]] as const){
    const product=products.find(p=>p.id===id)!
    const order={takeaway,modifier:''}
    const step=preparation(product,order).at(product.temp==='iced'?-2:-1)!
    const s=await prepStep({product,brand,order,detail:false},step)
    s.pose(motion(.1,.03,0))
    const shell=s.live.getObjectByName('serving-vessel')!
    const pose=shell.getWorldPosition(new T.Vector3())
    const rotation=shell.getWorldQuaternion(new T.Quaternion())
    const size=shell.getWorldScale(new T.Vector3())
    const surface=s.live.getObjectByName('liquid-surface')!
    const initial=surface.getWorldPosition(new T.Vector3()).y
    lightVessels(s)
    assert.equal(!!s.still.getObjectByName('serving-vessel'),opaque,id)
    assert.equal(!!s.live.getObjectByName('serving-vessel'),!opaque,id)
    s.pose(motion(2,.48,1))
    assert(shell.getWorldPosition(new T.Vector3()).distanceTo(pose)<1e-8)
    assert(shell.getWorldQuaternion(new T.Quaternion()).angleTo(rotation)<1e-6)
    assert(shell.getWorldScale(new T.Vector3()).distanceTo(size)<1e-8)
    assert(surface.getWorldPosition(new T.Vector3()).y>initial)
    clearShot(s)
  }
})
