import * as T from 'three'
import type {Brand} from '../sim'
import {batch,batchContacts,group,random,shade} from './build'
import type {Palette} from './interior'
import {foliage,frame} from './retailJoinery'
import {packaging} from './retailPackaging'
import type {Labels} from './retailCards'
import type {Goods} from './retailGoods'
import type {DisplayPlan} from './retailPlan'

// Local +Z faces the aisle. The upper cabinet sits entirely above the panel
// rail so none of its ledges protrude into player or customer routes.
const bays=[[-.753,1.126],[0,1.126],[.753,1.126],[.086,1.461],[.086,1.766]]
export function retailRack(parent:T.Group,m:Palette,brand:Brand,stock:Goods,cards:Labels){
  const fixture=group(parent)
  const wrap=packaging(m.design,brand)
  frame(fixture,m)
  foliage(fixture,m)
  for(let i=0;i<4;i++){
    const z=[.121,.142,.127,.114][i]
    wrap.counterRoast(fixture,-.168+i*.169,2.081,z,[.132,-.083,.059,-.175][i],.269+.008*Math.cos(i*3.81),i%2===0)
    shade(fixture,-.168+i*.169,2.0805,z,.209,.159,.73,.52)
  }
  bays.forEach(([x,y],i)=>cards.mount(fixture,6+i,x,i<3?1.112:y-.014,i===4?.262:.282,i<3?.699:.82,0,0))
  cards.mount(fixture,11,-.708,1.446,.282,.82,0,0)
  cards.mount(fixture,12,.796,1.446,.282,.82,0,0)
  batch(fixture,true)
  batchContacts(fixture)
  const sign=cards.feature(parent)
  batch(sign)

  const poster=group(parent)
  wrap.printStand(poster)
  batch(poster)
  const bag=group(parent)
  wrap.bag(bag,.796,1.695,.149,1.225)
  for(const sign of [-1,1])wrap.gift(bag,.796+sign*.126,1.461,.165,.984,sign>0)
  batch(bag)
  const supplies=bays.map(([x,y],i)=>{
    const p=group(parent)
    wrap.supply(p,i,x,y)
    return batch(p)
  })
  return (plan:DisplayPlan)=>{
    const pick=[...plan.shelves,plan.shirt,plan.tote].findIndex(o=>o?.product.spotlight)
    sign.visible=pick!==-1
    if(sign.visible){
      const x=pick===5?-.708:pick===6?.796:bays[pick][0]
      sign.position.set(x-.147,pick<3?1.112:1.447,.282)
    }
    poster.visible=!plan.shirt
    bag.visible=!plan.tote
    if(plan.shirt)stock.put(plan.shirt,{at:[-.708,1.571,.157],scale:1,yaw:.049,footprint:[.865,1.061],hanging:true})
    if(plan.tote)stock.put(plan.tote,{at:[.796,1.765,.157],scale:1,yaw:-.053,footprint:[.527,.863],hanging:true})
    plan.shelves.forEach((f,i)=>{
      supplies[i].visible=!f
      if(!f)return
      const [x,y]=bays[i]
      const cap=f.product.base==='hat'
      const mug=f.product.base==='mug'
      const step=cap?.228:mug?.166:.128
      const rand=random(i+137)
      for(let j=0;j<f.count;j++){
        const dx=(j-(f.count-1)*.5)*step+(rand()-.5)*(cap?.005:.012)
        stock.put(f,{
          at:[x+dx,y,cap?.153:.147+(rand()-.5)*.053],
          yaw:(rand()-.5)*(cap?.197:mug?.641:.38),
          scale:cap?.827:1,
          footprint:cap?[.224,.22]:[.153,.151],
        })
      }
    })
  }
}
