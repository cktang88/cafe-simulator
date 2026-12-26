import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame,openDay,hire,tick,chooseEvent,launchCampaign,campaigns,MINUTES_PER_SECOND,startOrder} from '../sim'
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
      if(g.event)continue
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
      assert.equal(expected?.customer,before.approaching)
      if(actual){
        assert.equal(actual.customer,expected?.customer)
        assert.equal(actual.portrait,expected?.portrait)
      }
      checked++
    }
    assert.ok(checked>25)
    assert.ok(busy)
  }
})

test('the reserved walk-in waits through a decision, an owner handoff and a sold-out menu',()=>{
  const g=createGame(101)
  openDay(g)
  const name=g.approaching!
  const preview=approaches()
  g.nextArrival=g.time+7
  assert.equal(startOrder(g,g.orders[0].id),null)
  const before=structuredClone(g)
  assert.equal(preview(g)[0]?.customer,name)
  assert.deepEqual(g,before)
  g.nextIncident=g.time+1
  tick(g,1)
  assert.ok(g.event)
  assert.equal(preview(g)[0]?.customer,name)
  chooseEvent(g,0)
  for(const p of g.products)p.enabled=false
  assert.equal(preview(g)[0]?.customer,name)
  tick(g,(g.nextArrival-g.time+.001)/MINUTES_PER_SECOND)
  assert.equal(g.orders.some(o=>o.customer===name),false)
  assert.equal(g.today.lost,1)
})
