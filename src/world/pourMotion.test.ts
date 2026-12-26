import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createGame} from '../sim'
import {housePour,pours} from '../sim/pours'
import {preparation} from '../sim/preparation'
import {prepCommand} from '../prepActions'
import {pour} from './prepDrinks'
import {milkPath} from './pourMotion'
import {vessel} from './drinkware'
import {clearShot,motion} from './prepStage'

test('pour styles name the actual movement, stay inside the rim and finish with one upward draw',()=>{
  const {products}=createGame()
  for(const product of products.filter(p=>housePour(p))){
    for(const takeaway of [false,true])for(const pattern of pours){
      const p={...product,pour:pattern}
      const order={takeaway,modifier:''}
      const steps=preparation(p,order)
      const last=steps.at(-1)!
      assert.equal(last.action,'finish')
      assert(steps.length<=4)
      if(pattern==='plain'){
        assert.equal(prepCommand(p,order,last).action,'Stop pouring')
        continue
      }
      assert(last.label.includes(pattern))
      assert.equal(prepCommand(p,order,last).action,'Draw through')
      const profile=vessel(p,takeaway)
      for(const start of [.005,.5,1.57]){
        let spread=0,stem=0,depth=0
        for(let i=0;i<=100;i++){
          const sample=motion(i*.02,Math.min(1,i/60)*start,Math.max(0,(i-60)/40))
          const pos=milkPath(pattern,profile,sample.fill,sample.finish,sample.time)
          assert(pos.spread>=spread&&pos.stem>=stem&&pos.depth>=depth&&pos.depth<=1)
          spread=pos.spread;stem=pos.stem;depth=pos.depth
          assert(Math.hypot(pos.x,pos.z)<profile.radius(pos.depth)*.0009)
          assert(pos.height>profile.rim*.001+.004)
        }
        assert.deepEqual([depth,spread,stem],[1,1,1])
      }
    }
  }
})

test('every pitcher clears the rim and its free surface stays level and inside the steel',()=>{
  const {products,brand}=createGame()
  const pt=new T.Vector3(),n=new T.Vector3()
  for(const p of products.filter(p=>housePour(p))){
    for(const takeaway of [false,true]){
      const v=vessel(p,takeaway)
      const order={takeaway,modifier:''}
      const shot=pour({product:p,brand,order,detail:false},preparation(p,order).at(-1)!)
      const cup=shot.live.getObjectByName('drink-'+p.base+'-hot')!
      const jug=shot.live.getObjectByName('prep-pitcher / gloss') as T.Mesh
      const milk=shot.live.getObjectByName('pitcher-milk') as T.Mesh
      const {position,normal}=milk.geometry.attributes
      const metal=jug.geometry.attributes.position
      const check=(start:number)=>{
        for(let i=0;i<=50;i++){
          shot.pose(motion(i*.03,Math.min(i/30,1)*start,Math.max(0,(i-30)/20)))
          shot.live.updateMatrixWorld(true)
          const level=pt.fromBufferAttribute(position,0).applyMatrix4(milk.matrixWorld).y
          for(let j=0;j<position.count;j++){
            pt.fromBufferAttribute(position,j)
            assert(pt.y>=.00199&&pt.y<=.1117,'Milk through floor or lip')
            const y=pt.applyMatrix4(milk.matrixWorld).y
            assert(Math.abs(y-level)<1e-7)
            n.fromBufferAttribute(normal,j).transformDirection(milk.matrixWorld)
            assert(n.y>.99999)
          }
          for(let j=0;j<metal.count;j++){
            pt.fromBufferAttribute(metal,j).applyMatrix4(jug.matrixWorld).sub(cup.position)
            if(Math.hypot(pt.x,pt.z)>(v.radius(1)+5)*.001)continue
            assert(pt.y>v.rim*.001+.002,p.id+' rim, gap '+(1000*pt.y-v.rim)+' mm')
          }
        }
      }
      check(.06);check(.5);check(1.14)
      clearShot(shot)
    }
  }
})
