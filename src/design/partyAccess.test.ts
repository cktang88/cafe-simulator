import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {createGame,openDay} from '../sim'
import {currentPlan,renovate} from '../sim/renovation'
import {createCast} from '../world/cast'
import {seating} from '../world/seating'
import {arrangeRoom,arrangements} from './arrangements'

test('every chair in the four plans supports a group leaving at closing',async t=>{
  for(const floor of Object.values(arrangements)){
    const game=createGame(7)
    const plan=arrangeRoom(currentPlan(game.decor),floor)
    assert.equal(renovate(game,plan),null)
    openDay(game)
    game.orders=[]
    const furniture=seating(plan.layout,plan.pieces)
    const seats=furniture.flatMap(f=>f.seats)
    game.guests=furniture.filter(f=>f.seats.length).map(f=>({
      customer:'Group '+f.slot,portrait:f.slot,party:f.seats.length,until:520,
      chairs:f.seats.map(s=>s.id),companions:f.seats.slice(1).map((_,i)=>(i+7+f.slot)%16),
    }))
    const camera=new T.PerspectiveCamera()
    camera.position.set(0,1.5,.89)
    camera.lookAt(0,1.3,-5)
    const actors=new T.Group()
    for(const door of ['arrivals','departures']){
      const hinge=new T.Group()
      hinge.name=door
      actors.add(hinge)
    }
    // Reverse reservations on a second run to cover the parties beyond
    // the simultaneous actor budget on devices that cull distant diners.
    const groups=[...game.guests]
    const tested=new Set<string>()
    for(const order of [groups,groups.slice().reverse()]){
      const cast=createCast({actors,camera,software:false,quality:true},game,seats,async(id,role)=>{
        const root=new T.Group()
        root.userData.rig=id%2?'m':'f'
        root.userData.family=role
        return {root,update:()=>{},dispose:()=>root.removeFromParent()}
      })
      const active=()=>actors.children.filter(o=>o.userData.customer)
      const step=async()=>{
        cast.sync()
        await Promise.resolve()
        cast.animate(.1,true,1)
      }
      game.guests=order
      await step()
      for(const a of active()){
        const id=a.userData.seat
        const guests=order.find(g=>g.customer===a.userData.customer)!
        assert.ok(guests.chairs?.includes(id),floor.name+' assigned the wrong chair')
        tested.add(id)
      }
      const count=active().length
      game.guests=[]
      let frame=0
      while(active().length&&frame++<320)await step()
      const stuck=active().map(a=>[a.userData.customer,a.position.x,a.position.z])
      assert.deepEqual(stuck,[],floor.name+' retains customers after closing')
      t.diagnostic(floor.name+' · '+count+' guests exited in '+frame/10+' s')
      cast.dispose()
      if(tested.size===seats.length)break
    }
    assert.deepEqual(tested,new Set(seats.map(s=>s.id)),floor.name)
  }
})
