import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,MINUTES_PER_SECOND,openDay,tick} from './sim'
import {minutesPerSecond,startShift} from './sim/featured'
import {nextSeconds,quietPace} from './quietPace'

test('quiet playback stops before any walk-in, decision or end of service, on either clock',()=>{
  for(const open of [startShift,openDay])for(const speed of [1,2]){
    const g=createGame(17)
    open(g)
    assert.equal(quietPace(g,speed,true),speed)
    g.orders=[]
    const rate=minutesPerSecond(g)
    g.nextArrival=g.time+19*rate
    g.nextIncident=g.time+40*rate
    assert.equal(quietPace(g,speed,false),speed)
    assert.equal(quietPace(g,.5,true),.5)
    assert.equal(quietPace(g,speed,true),4)
    assert.equal(nextSeconds(g,speed,4),speed===1?7:6)
    for(const reason of ['arrival','event','close']){
      const shop=structuredClone(g)
      if(reason==='event')shop.nextIncident=shop.time+8.03*rate
      if(reason==='close'){
        shop.nextArrival=shop.nextIncident=shop.closeHour*60+10
        shop.time=(shop.today.featured?.end??shop.closeHour*60)-6.18*rate
      }
      const at=Math.min(shop.nextArrival,shop.nextIncident,shop.today.featured?.end??shop.closeHour*60)
      let steps=0
      while(quietPace(shop,speed,true)===4&&++steps<12)tick(shop,2*rate/MINUTES_PER_SECOND)
      assert(steps>0&&steps<12)
      assert(shop.time<at)
      assert(quietPace(shop,speed,true)===speed)
      assert(!shop.orders.length&&!shop.event&&shop.phase==='open')
    }
  }
})
