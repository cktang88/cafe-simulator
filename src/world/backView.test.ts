import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { ingredients } from '../sim'
import { Shop } from './backKit'
import { focusBack, stockBays, stockFocus, type BackBay } from './backView'

test('the physical stock bays cover every supply exactly once',()=>{
  const catalog=ingredients.map(i=>i.id).sort()
  assert.deepEqual(Object.values(stockBays).flat().sort(),catalog)
  for(const [bay,items] of Object.entries(stockBays))for(const item of items)
    assert.deepEqual(stockFocus(item),{bay,item})
  assert.equal(stockFocus('unknown'),undefined)
})

test('opening one hinged range preserves the rest of a merged and lit material',()=>{
  const b=new Shop('stock')
  const amount=b.transition(()=>b.focus?.bay==='dairy')
  b.hinge(.5,0,Math.PI/2,amount,()=>b.box([0,0,0],[.8,1,.05],'steel'))
  let stocked=true
  b.reveal(()=>stocked,()=>b.box([1,0,0],[.2,.4,.2],'steel'))
  const root=b.finish()
  const mesh=root.getObjectByName('stock · steel') as T.Mesh
  const {position}=mesh.geometry.attributes
  const ix=mesh.geometry.index!
  const topology=ix.array.slice()
  const initial=position.array.slice()
  root.userData.backFocus={bay:'dairy'}
  assert.equal(root.userData.syncBack(),true)
  assert.ok(position.getZ(0)>.09)
  assert.deepEqual(position.array.slice(72),initial.slice(72))
  stocked=false
  assert.equal(root.userData.syncBack(),true)
  assert.deepEqual(ix.array.slice(0,36),topology.slice(0,36))
  assert.ok(ix.array.slice(36).every(i=>i===24))
  stocked=true
  root.userData.backFocus=null
  assert.equal(root.userData.syncBack(),true)
  assert.deepEqual(ix.array,topology)
  assert.deepEqual(position.array,initial)
  assert.equal(root.userData.syncBack(),false)
})

test('bay cameras preserve a clear working space next to the order pad',()=>{
  for(const aspect of [390/844,1366/768,844/390]){
    const camera=new T.PerspectiveCamera(62,aspect,.014,70)
    const stock=new T.Group()
    stock.name='stock'
    const lens={camera,staticRoot:stock,software:true,config:{focus:{value:0},aperture:{value:0}}} as Parameters<typeof focusBack>[0]
    for(const bay of Object.keys(stockBays) as BackBay[]){
      focusBack(lens,'stock',{bay})
      camera.updateMatrixWorld()
      const point=new T.Vector3(0,0,-lens.config.focus.value).applyMatrix4(camera.matrixWorld).project(camera)
      if(aspect<1)assert.ok(point.y>.35 && Math.abs(point.x)<.01)
      else assert.ok(point.x<-.24 && Math.abs(point.y)<.1)
    }
    focusBack(lens,'stock',{bay:'oven'})
    assert.equal(stock.userData.backFocus,null)
  }
})

test('the handle projects onto the visible tray lip on every rail and device',()=>{
  for(const aspect of [390/844,1366/768,844/390]){
    const camera=new T.PerspectiveCamera(62,aspect,.014,70)
    const kitchen=new T.Group()
    kitchen.name='kitchen'
    const lens={camera,staticRoot:kitchen,software:true,config:{focus:{value:0},aperture:{value:0}}} as Parameters<typeof focusBack>[0]
    for (let i=0;i<8;i++) {
      kitchen.userData.trayRail=()=>i
      const ys:number[]=[]
      for(const drag of [0,.5,1]){
        focusBack(lens,'kitchen',{bay:'oven',item:'cookie',load:1,drag,grip(x,y){
          assert.ok(x>.085 && x<(aspect<1?.9:.54),[i,x,y].join())
          assert.ok(y>.17 && y<(aspect<1?.42:.88),[i,x,y].join())
          ys.push(y)
        }})
      }
      assert.equal(ys.length,3)
      assert.ok(ys[0]>ys[1] && ys[1]>ys[2])
    }
  }
})

test('the prep surface fits beside and above the pad and the gesture stays on the sheet',()=>{
  for(const [w,h] of [[320,568],[390,844],[844,390],[1366,768],[812,780],[768,1024],[2560,1080]]){
    const camera=new T.PerspectiveCamera(62,w/h,.014,70)
    const kitchen=new T.Group()
    kitchen.name='kitchen'
    const lens={camera,staticRoot:kitchen,software:true,config:{focus:{value:0},aperture:{value:0}}} as Parameters<typeof focusBack>[0]
    let center=[0,0]
    focusBack(lens,'kitchen',{bay:'bench',grip:(x,y)=>{center=[x,y]}},w)
    const narrow=w/h<=10/11
    const paper=Math.min(.48,Math.min(444,Math.max(324,w*.35))/w)
    const right=narrow?1:1-paper-.03
    assert.ok(center[0]>.1&&center[0]<right&&center[1]>.15&&center[1]<(narrow?.42:.8))
    for(const x of [-.317,.237])for(const z of [.488,.852]){
      const point=new T.Vector3(x,1.021,z).project(camera)
      const u=(1+point.x)/2,v=(1-point.y)/2
      const info=[w,h,u,v].join()
      assert.ok(u>.002 && u<right,info)
      assert.ok(v>.113 && v<(narrow?.445:.9),info)
    }
  }
})
