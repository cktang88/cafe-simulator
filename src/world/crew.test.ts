import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,openDay} from '../sim'
import {barPlan} from '../sim/barFlow'
import {crewJobs} from './crew'
import {activeCup,staffStep} from './activeCup'

test('a mixed ticket follows the cup in hand while the other draws down',()=>{
  const g=createGame(1)
  openDay(g)
  const o=g.orders[0]
  const employee=g.staff[0]
  o.status='making'
  o.assigned=employee.id
  o.modifier=''
  o.items=['green-tea-hot','smoothie-iced'].map(id=>({...o.items[0],productId:id,qty:1}))
  o.bar=barPlan(g,o,employee.id,6).bar
  const job=()=>crewJobs(g,[employee],new Map()).get(employee.id)!
  const active=(kind:string,cup:number)=>{
    const action=o.bar!.find(j=>j.tool===kind&&j.cup===cup)!
    g.time=action.from+.01
    return job()
  }
  assert.equal(active('assemble',0).product?.id,'green-tea-hot')
  const first=staffStep(o,g.time)
  assert.equal(active('assemble',1).product?.id,'smoothie-iced')
  assert.notEqual(first,staffStep(o,g.time))
  assert.equal(activeCup(o,g.time)?.cup,1)
  // The first automatic process keeps running in the background.
  assert.equal(active('finish',1).work,'brew')
  assert.equal(active('finish',0).product?.id,'green-tea-hot')
  o.status='ready'
  assert.equal(staffStep(o,g.time),'')
})

test('a fresh smoothie is blended at the rear and then carried, and a whisked bowl plants on its worktop',()=>{
  for(const id of ['smoothie-iced','matcha-hot','filter-hot']){
    const g=createGame(4)
    openDay(g)
    const o=g.orders[0]
    const employee=g.staff[0]
    o.status='making'
    o.assigned=employee.id
    o.items=[{...o.items[0],productId:id,qty:1}]
    o.bar=barPlan(g,o,employee.id,5).bar
    for(const j of o.bar){
      g.time=j.from+.01
      const job=crewJobs(g,[employee],new Map()).get(employee.id)!
      assert.equal(job.work,j.tool==='whisk'?'mix':j.tool==='finish'?'brew':'tend')
      if(j.tool==='blend')assert(job.at.x<-.7&&job.at.z>2.9)
      if(j.tool==='whisk')assert.equal(job.at.x,.165)
      if(j.tool==='filter')assert(job.at.z>2.9)
      if(j.tool==='grind'||j.tool==='steam')assert(job.at.z<1.2)
    }
  }
})
