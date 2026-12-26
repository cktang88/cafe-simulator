import {test} from 'node:test'
import assert from 'node:assert/strict'
import {pavementAt,walkDistance,walkingRoute} from './sidewalk'
import {carAt,carHalfLength,carHalfWidth,planTraffic,traffic} from './traffic'

test('right-hand traffic yields to both zebra crossings and leaves space at each shoulder',()=>{
  const directions=new Set<string>()
  let passes=0,yields=0
  for(const tracks of [2,4])for(let day=1;day<=20;day++){
    let start=1.7+day%5*.83
    for(let n=0;n<12;n++){
      const plan=planTraffic(day,n,start,tracks,day%3===0)
      const {end,next,lane}=plan
      const horizontal=lane.axis==='x'
      directions.add(lane.axis+lane.sign)
      passes++
      if(plan.yields){
        yields++
        const stop=carAt(plan,plan.stop+.2)!
        assert.equal(stop.pace,0)
        assert.ok(stop.braking)
        assert.ok(stop.distance< -carHalfLength-1.2)
        assert.ok(plan.release>plan.stop+.61)
        assert.ok(plan.release-plan.stop<30)
      }
      assert.ok(next>end+12)
      assert.ok(plan.brake>start)
      let last=-Infinity
      for(let t=start;t<=end;t+=.083){
        const at=carAt(plan,t)!
        assert.ok(at.distance>=last-1e-8&&at.pace>=0&&at.pace<=plan.speed+1e-8)
        assert.ok(Math.abs(Math.cos(at.yaw)-(horizontal?lane.sign:0))<1e-8)
        assert.ok(Math.abs(-Math.sin(at.yaw)-(horizontal?0:lane.sign))<1e-8)
        last=at.distance
        for(let i=0;i<tracks;i++){
          const route=walkingRoute(day,t,i)
          if(route.distance>walkDistance(route.reverse))continue
          const p=pavementAt(route.distance,route.reverse)
          const x=Math.max(0,Math.abs(at.x-p.x)-(horizontal?carHalfLength:carHalfWidth))
          const z=Math.max(0,Math.abs(at.z-p.z)-(horizontal?carHalfWidth:carHalfLength))
          assert.ok(x*x+z*z>1)
        }
      }
      start=next
    }
  }
  assert.equal(directions.size,4)
  assert.ok(yields>80&&yields<passes-80)
})

test('distance, braking, restarting and the next car are independent of frame rate',()=>{
  const at=traffic(2),direct=traffic(2)
  for(let t=0;t<=420;t+=.179){
    const position=at(1,t,false)
    assert.deepEqual(position,at(1,t,false))
    if(Math.floor(t)%5===0)assert.deepEqual(position,direct(1,t,false))
  }
  assert.deepEqual(at(1,12,false),traffic(2)(1,12,false))
  assert.deepEqual(at(2,23,true),traffic(2)(2,23,true))
  assert.equal(at(2,0,true),undefined)
  const sunny=planTraffic(1,0,3,4),wet=planTraffic(1,0,3,4,true)
  assert.ok(sunny.speed>wet.speed&&wet.speed>3.8)
  assert.equal(carAt(wet,2),undefined)
  assert.equal(carAt(sunny,sunny.end+.01),undefined)
  for(const t of [sunny.brake,sunny.stop,sunny.release,sunny.release+sunny.acceleration]){
    const dt=.002
    const a=carAt(sunny,t-dt)!,b=carAt(sunny,t)!,c=carAt(sunny,t+dt)!
    assert.ok(Math.abs((c.distance-a.distance)/(dt*2)-b.pace)<.002)
    assert.ok(Math.abs(c.pace-a.pace)<.012)
  }
})
