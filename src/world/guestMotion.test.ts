import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {partnerAngle,speaker,speechAt} from './guestMotion'
import {seating} from './seating'

test('each member of a party gets a turn, even with staggered arrival and private blink clocks',()=>{
  for(const count of [2,3,4]){
    const frames=Array(count).fill(0)
    let pauses=0
    for(let i=0;i<900;i++){
      let talking=0
      for(let member=0;member<count;member++){
        const tableTime=i/30
        const day={pastime:'chat',tableTime,partySize:count,company:true,member} as const
        const value=speechAt(day,i/30+member*.97,.17*member)
        if(value>.04){
          frames[member]++
          talking++
          assert.equal(speaker(tableTime,count).member,member)
          assert.ok(speechAt({...day,quiet:true},i/30,.15)<value)
        }
        assert.equal(speechAt({...day,company:false},i/30,.15),0)
        assert.equal(speechAt({...day,pastime:'read'},i/30,.15),0)
      }
      assert.ok(talking<=1)
      if(!talking)pauses++
    }
    assert.ok(frames.every(n=>n>80))
    assert.ok(pauses>20)
  }
})

test('table partners look across the table, or turn toward their neighbor on a banquette',()=>{
  for(let turns=0;turns<4;turns++){
    const [table,sofa]=seating(['bistro','sofa'],[{turns},{turns}])
    for(const [a,b] of [table.seats,[...table.seats].reverse()]){
      assert.ok(Math.abs(partnerAngle(a,b))<1e-6)
    }
    assert.ok(Math.abs(partnerAngle(sofa.seats[0],sofa.seats[1])-Math.PI/2)<1e-6)
    assert.ok(Math.abs(partnerAngle(sofa.seats[1],sofa.seats[0])+Math.PI/2)<1e-6)
  }
})
