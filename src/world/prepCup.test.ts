import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {preparation} from '../sim/preparation'
import {vessel} from './drinkware'
import {prepStep} from './prepSteps'
import {motion,clearShot} from './prepStage'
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
