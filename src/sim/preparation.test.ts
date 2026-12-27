import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeProducts} from './products'
import {preparation,techniqueScore} from './preparation'
const items=makeProducts()
const steps=(id:string,modifier='')=>preparation(items.find(p=>p.id===id)!,{takeaway:true,modifier})
test('Every menu variant has a short, achievable preparation with a useful near miss',()=>{
  for(const p of items){
    const seq=steps(p.id)
    assert.ok(seq.length>=1&&seq.length<=4,p.id)
    for(const s of seq){
      assert.ok(s.target-s.tolerance>s.min&&s.target<=s.max,p.id)
      assert.equal(techniqueScore(s,s.target),1)
      assert.equal(techniqueScore(s,s.target-s.tolerance),1)
      assert.ok(techniqueScore(s,s.min)<1)
      assert.ok(techniqueScore(s,s.target-s.tolerance-1)>0)
    }
  }
})
test('Counter requests affect the actual barista controls',()=>{
  assert.equal(steps('latte-hot','Extra shot')[0].target,27)
  assert.equal(steps('filter-hot','Extra shot')[0].target,16)
  assert.match(steps('filter-hot','Extra shot')[0].hint,/separate 9 g/)
  assert.match(steps('latte-hot','Decaf')[0].label,/decaf/i)
  assert.equal(steps('latte-hot','Extra hot')[2].target,70)
  assert.match(steps('latte-hot','Oat milk')[2].label,/oat/)
  assert.equal(steps('matcha-iced','Light ice').at(-1)?.target,45)
  assert.ok(steps('matcha-hot').some(x=>x.action==='whisk'))
  assert.ok(steps('americano-iced').every(x=>x.action!=='steam'))
})

test('cold drinks receive ice once and blended drinks pour from the blender',()=>{
  for(const item of items.filter(p=>p.temp==='iced')){
    const actions=steps(item.id)
    if(['smoothie','frappe'].includes(item.base)){
      assert.equal(actions.at(-2)?.action,'blend')
      assert.equal(actions.at(-1)?.label,'Pour the blend')
      assert.match(steps(item.id,'Light ice').at(-2)!.hint,/less ice/)
    }else{
      assert.equal(actions.at(-1)?.label,'Finish with ice')
      assert(!actions.some(s=>/over (the )?ice/i.test(s.hint)))
    }
  }
})
