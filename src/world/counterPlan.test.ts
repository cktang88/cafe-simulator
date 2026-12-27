import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../sim'
import {counterPlan} from './counterPlan'
import {planDisplay,visibleStock} from './retailPlan'

test('stands pull real portions, favour specials and leave one piece in the main display',()=>{
  const g=createGame()
  const bakes=g.products.filter(p=>p.category==='bakery')
  const cookie=bakes.find(p=>p.base==='cookie')!
  const croissant=bakes.find(p=>p.base==='croissant')!
  const display=()=>counterPlan(planDisplay(g,'none'))
  assert.deepEqual(display().stands,[{product:croissant,count:2},{product:cookie,count:2}])
  cookie.special=true
  assert.equal(display().stands[0]?.product,cookie)
  for(const p of bakes){
    for(const q of bakes)q.enabled=p===q
    for(let stock=0;stock<25;stock++){
      p.stock=stock
      const plan=planDisplay(g,'none')
      const signature=visibleStock(plan)
      const {trays,stands}=counterPlan(plan)
      assert.equal(visibleStock(plan),signature,'no mutation of the stock plan')
      assert.equal(stands[1],null)
      const left=trays.reduce((n,t)=>n+(t?.count??0),0)
      assert.equal((stands[0]?.count??0)+left,stock)
      if(stock>0)assert.ok(left>=1)
      assert.equal(trays.some(t=>t?.count===0),!stock)
      assert.equal(!!stands[0],stock>1)
    }
  }
})
