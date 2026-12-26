import {test} from 'node:test'
import assert from 'node:assert/strict'
import {castClock} from './castClock'
import {MINUTES_PER_SECOND as rate} from '../sim/catalog'

test('the cast keeps a steady walk between discrete simulation ticks at every speed',()=>{
  for(const speed of [.5,1,2,4]){
    for(const fps of [24,45,60]){
      const elapsed=castClock()
      let time=0
      for(let i=0;i<fps*15;i++){
        const minutes=420+Math.floor(i*10/fps)*.1*rate*speed
        const dt=elapsed(minutes,1/fps,true,speed)
        assert.ok(Math.abs(dt-speed/fps)<.001)
        time+=dt
      }
      assert.ok(Math.abs(time-15*speed)<.001)
      assert.equal(elapsed(930,.04,false,speed),0)
      assert.equal(elapsed(930,.04,true,speed),.04*speed)
    }
  }
})

test('a slow renderer repays missing ticks without a jump after changing rooms',()=>{
  const elapsed=castClock()
  let time=0
  for(let i=0;i<25;i++)time+=elapsed(420+rate*i*.4,.19,true,1)
  assert.ok(time>=9.5&&time<=10)
  assert.equal(elapsed(750,.1,true,1),.1)
  assert.equal(elapsed(750,.1,false,2),0)
  assert.equal(elapsed(750,.1,true,2),.2)
})
