import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,openDay,hire,tick,chooseEvent,launchCampaign,campaigns,MINUTES_PER_SECOND} from '../sim'
import {approaches,walkIn} from './entrances'

test('entrance staging never spends cash, alters stock, reserves a ticket or advances the real customer stream',()=>{
  for(const seed of [11,41,131]){
    const g=createGame(seed)
    for(const c of campaigns)launchCampaign(g,c.id)
    hire(g,'jo')
    hire(g,'mei')
    openDay(g)
    const preview=approaches()
    let checked=0,busy=false
    for(let i=0;i<70&&g.phase==='open';i++){
      if(g.event)chooseEvent(g,1)
      if(g.nextArrival>g.time+walkIn){
        assert.equal(preview(g).length,0)
        tick(g,(g.nextArrival-g.time-walkIn+.005)/MINUTES_PER_SECOND)
      }
      if(g.phase!=='open')break
      if(g.event){assert.equal(preview(g).length,0);continue}
      const before=structuredClone(g)
      const visitors=preview(g)
      assert.equal(visitors,preview(g))
      assert.deepEqual(g,before)
      busy ||= visitors.length>1
      const at=g.nextArrival
      tick(g,(at-g.time+.0001)/MINUTES_PER_SECOND)
      if(g.phase!=='open'||g.event)continue
      const actual=g.orders.find(o=>o.arrivedAt===at)
      const expected=visitors.find(o=>o.arrivedAt===at)
      assert.equal(actual?.customer,expected?.customer)
      assert.equal(actual?.portrait,expected?.portrait)
      checked++
    }
    assert.ok(checked>25)
    assert.ok(busy)
  }
})
