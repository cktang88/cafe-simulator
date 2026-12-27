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
  assert.deepEqual(display().trays.map(t=>t?.count??0),[0,0,0,4,4,0])
  cookie.special=true
  assert.equal(display().stands[0]?.product,cookie)
  for(const p of bakes){
    for(const q of bakes)q.enabled=p===q
    for(let stock=0;stock<25;stock++){
      p.stock=stock
      const plan=planDisplay(g,'none')
      const signature=visibleStock(plan)
      const {trays,stands,tickets}=counterPlan(plan)
      assert.equal(tickets.filter(Boolean).length,1)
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

test('repacking a full case preserves each portion and each design has its own ticket',()=>{
  const g=createGame()
  const list=g.products.filter(p=>p.category==='bakery')
  for(let n=2;n<=list.length;n++){
    for(let t=0;t<20;t++){
      list.forEach((p,i)=>{p.enabled=i<n;p.stock=(t+13*i)%23})
      const plan=planDisplay(g,'none')
      const {trays,stands,tickets}=counterPlan(plan)
      assert.equal(trays.length,6)
      assert.equal(tickets.length,6)
      const offer=(product:typeof list[number])=>plan.trays.find(line=>line?.product===product)
      for(const p of list){
        const count=(lines:typeof trays)=>lines.reduce((n,line)=>n+(line?.product===p?line.count:0),0)
        assert.equal(count(plan.trays),count(trays)+count(stands))
        assert.equal(tickets.filter(line=>line?.product===p).length,offer(p)?1:0)
      }
    }
  }
})
