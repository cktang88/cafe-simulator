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

test('answers vary in length, listeners can anticipate the next voice and everyone participates',()=>{
  for(const size of [2,3,4]){
    const starts:number[]=[],replies=Array.from({length:size},()=>new Set<number>())
    let previous=speaker(-1,size)
    let warned=0
    for(let i=-59;i<6000;i++){
      const t=i/60,m=speaker(t,size)
      assert(m.member>=0&&m.member<size&&m.next>=0&&m.next<size)
      assert.notEqual(m.member,m.next)
      assert(m.voice>=0&&m.voice<=1&&m.gesture>=0&&m.gesture<=m.voice)
      if(previous.member!==m.member){
        assert(previous.anticipating&&previous.next===m.member)
        assert(previous.voice<.01&&m.voice<.01)
        assert(warned>=10&&warned<=12)
        starts.push(t)
        warned=0
      }
      if(m.anticipating)warned++
      replies[m.member].add(m.next)
      previous=m
    }
    const spans=starts.slice(1).map((t,i)=>t-starts[i])
    assert(Math.max(...spans)-Math.min(...spans)>1.4)
    assert(replies.every(s=>s.size===size-1))
  }
})

test('a check-in silences the old conversation and the remote caller',()=>{
  for(const pastime of ['call','chat'] as const)for(let i=0;i<120;i++){
    const moment={pastime,company:true,tableTime:i/10,member:0}
    assert.equal(speechAt({...moment,checking:true},i/10,.26),0)
    assert.equal(speechAt({...moment,interrupted:true},i/10,.26),0)
  }
})
