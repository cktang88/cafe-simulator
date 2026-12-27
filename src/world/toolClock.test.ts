import assert from 'node:assert/strict'
import {test} from 'node:test'
import {toolClock} from './toolClock'

test('service animation shares the same sample at both stations between ticks',()=>{
  for(const rate of [.5,1.5])for(const speed of [.5,1,2,4]){
    const step=toolClock()
    let last=0
    for(let i=0;i<60;i++){
      const now=420+Math.floor(i/6)*rate*speed/10
      const sample=step(now,1/60,true,speed,rate)
      assert(sample>last)
      assert(Math.abs(sample-(420+i*rate*speed/60))<1e-8)
      assert(sample>=now&&sample<now+.1*rate*speed)
      last=sample
    }
  }
})

test('a paused readback, speed change and suppressed timer do not rewind a pour',()=>{
  const sample=toolClock()
  assert.equal(sample(420,.1,true,2,.5),420)
  const early=sample(420,.043,true,2,.5)
  assert(early>420)
  for(let i=0;i<20;i++)assert.equal(sample(420,.05,false,2,.5),early)
  assert.equal(sample(420,0,false,undefined,.5),early)
  assert(sample(420,.041,true,.5,.5)>=early)
  assert(sample(420,1,true,.5,.5)<420.1)
  assert.equal(sample(455,.016,false,1,.5),455)
  assert.equal(sample(440,.016,true,4,1.5),440)
  assert.equal(sample(440,.016,true,undefined,.5),440)
  assert.equal(sample(440,.016,true,undefined,.5),440)
})


test('early timer callbacks cannot accumulate a lead on the simulation',()=>{
  const sample=toolClock()
  for(let i=0;i<120;i++){
    const time=421+i*.017
    sample(time,.016,true,1,.5)
    assert(sample(time,.095,true,1,.5)<=time+.0491)
  }
})
