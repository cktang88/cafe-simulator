import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {inputBurst,partnerAngle,readAcross,settle,speaker,speechAt,turnToward} from './guestMotion'
import {seating} from './seating'

test('a mid-gesture interruption keeps momentum at any actor update rate',()=>{
  const frame=settle(9),crowd=settle(9)
  let a=0,b=0
  for(const target of [1,1,0,0,1,0,0,0]){
    for(let i=0;i<6;i++){
      a=frame(a,target,1/60)
      assert(a>=0&&a<=1)
    }
    b=crowd(b,target,.1)
    assert(Math.abs(a-b)<1e-10)
  }
  // A held refocus resolves to the requested pose, clearing any
  // remaining momentum before the player resumes service.
  a=frame(a,1,0)
  assert.equal(a,1)
  assert.equal(frame(a,0,.05),settle(9)(1,0,.05))
  assert.equal(frame(.5,0,0),0)
})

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


test('a desk user alternates input and reading with a smooth return across each line',()=>{
  const activity=(texting:boolean)=>{
    let active=0,inactive=0,prior=inputBurst(0,texting)
    for(let i=1;i<3600;i++){
      const at=i/60
      const level=inputBurst(at,texting)
      if(level>.96)active++
      if(level<.02)inactive++
      assert(level>=0&&level<=1)
      assert(Math.abs(level-prior)<.15)
      prior=level
      const x=readAcross(at)
      assert(Math.abs(x)<=.093)
      assert(Math.abs(x-readAcross(at-1/60))<.014)
    }
    assert(active>550&&inactive>550)
    return active
  }
  assert(activity(true)<activity(false))
})

test('thinking and following a gesture leave room to make eye contact again',()=>{
  let thinking=0,following=0,still=0
  let last=speaker(-1,4)
  for(let i=-59;i<9600;i++){
    const now=speaker(i/60,4)
    for(const key of ['recall','follow'] as const){
      assert(now[key]>=0&&now[key]<=1)
      assert(Math.abs(now[key]-last[key])<.14)
    }
    assert(!now.recall||!now.follow)
    if(now.follow>.74){assert(now.gesture>.28);following++}
    if(now.recall>.74){assert(now.voice>.5);thinking++}
    if(now.recall===0&&now.follow===0)still++
    last=now
  }
  assert(thinking>60&&following>40&&still>5700)
})

test('turns follow the next speaker without snapping across the bench',()=>{
  for(const hz of [12,30,60]){
    let yaw=-Math.PI/2
    for(let i=0;i<1.3*hz;i++){
      const before=yaw
      yaw=turnToward(yaw,Math.PI/2,15,3.92,1/hz)
      assert(yaw>=before&&yaw-before<=3.92/hz+1e-6)
    }
    assert(Math.abs(yaw-Math.PI/2)<.002)
    assert.equal(turnToward(yaw,-.74,15,3.92,0),-.74)
  }
})
