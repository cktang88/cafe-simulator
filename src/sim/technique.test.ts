import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {createGame,finishOrder,openDay,serveOrder,startOrder,tick} from './index'

test('rushing every step cannot earn a flawless review or a better tip than quick prep',()=>{
  function samples(precision:number|null){
    let sum=0,tips=0
    for(let i=0;i<140;i++){
      const g=createGame(Math.imul(i,2654435761)>>>0)
      assert.equal(openDay(g),null)
      const id=g.orders[0].id
      assert.equal(startOrder(g,id),null)
      if(precision===null)tick(g,3)
      else assert.equal(finishOrder(g,id,precision),null)
      assert.equal(serveOrder(g,id),null)
      if(precision===0)assert(g.today.ratings[0]<5)
      sum+=g.today.ratings[0]
      tips+=g.today.tips
    }
    return {rating:sum/140,tips:tips/140}
  }
  const rushed=samples(0),quick=samples(null),near=samples(.8),perfect=samples(1)
  assert.equal(rushed.tips,0)
  assert(rushed.rating>2.5&&rushed.rating<quick.rating-.8)
  assert(near.rating>=quick.rating-.12)
  assert(near.tips>quick.tips)
  assert(perfect.tips>near.tips)
})
