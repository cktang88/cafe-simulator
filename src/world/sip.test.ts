import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {createGame} from '../sim'
import {dispose} from './build'
import {seating} from './seating'
import {drinking} from './sip'
import {tableDrink} from './tableware'

test('drink lifts to the lips and comes back to the same saucer at any rotation or counter height',()=>{
  const game=createGame()
  game.decor.layout=['bistro','stool','communal']
  const person=new T.Group()
  const cycle=drinking(person,2,.41)
  const head=new T.Vector3(0,1.194,.041),q=new T.Quaternion(.5,.5,.5,.5)
  const at=new T.Vector3()
  for(let turns=0;turns<4;turns++){
    for(const fixture of seating(game.decor.layout,game.decor.layout.map(()=>({turns})))){
      const seat=fixture.seats.at(-1)!
      person.position.set(seat.x,seat.height-.48+.018,seat.z)
      person.rotation.y=seat.yaw
      for(const id of ['matcha-iced','espresso-hot']){
        const cup=tableDrink(game.decor,seat,game.products.find(p=>p.id===id)!)
        const vessel=cup.getObjectByName('vessel')!
        const bottom=cup.position.clone()
        const mood={drink:cup,pastime:'break',furniture:fixture.item} as const
        let full=0
        for(let frame=0;frame<160;frame++){
          cycle.prepare(.05,mood)
          cycle.move(head,q)
          cup.updateMatrixWorld(true)
          const {lift,at:target}=cycle.state
          if(lift>.99)full++
          if(lift>0){
            vessel.getWorldPosition(at)
            person.worldToLocal(at)
            assert.ok(at.distanceTo(target)<1e-7)
          }
          assert.ok(bottom.equals(cup.position))
        }
        assert.ok(full>=16)
        assert.ok(vessel.position.length()<1e-7)
        assert.ok(vessel.quaternion.angleTo(new T.Quaternion())<1e-7)
        dispose(cup)
      }
    }
  }
})

test('checking on a guest in mid-sip lets them settle the cup and blocks the next sip until the owner leaves',()=>{
  const g=createGame()
  const seat=seating(g.decor.layout).find(f=>f.item==='bistro')!.seats[0]
  const root=new T.Group()
  root.position.set(seat.x,.007,seat.z)
  root.rotation.y=seat.yaw
  const head=new T.Vector3(0,1.19,.041),q=new T.Quaternion(.5,.5,.5,.5)
  for(const id of ['matcha-iced','latte-hot'])for(const pastime of ['laptop','read','phone','chat','break'] as const){
    const drink=tableDrink(g.decor,seat,g.products.find(p=>p.id===id)!,pastime)
    const cycle=drinking(root,3,.5)
    const mood={drink,pastime,checking:false,interrupted:false,visitProgress:0,furniture:'bistro'}
    const cup=drink.getObjectByName('vessel')!
    const surface=cup.getObjectByName('drink-surface')!
    const start=surface.position.y
    const sample=()=>{
      cycle.prepare(.05,mood)
      cycle.move(head,q)
      return cycle.state.lift
    }
    let lifted=false
    for(let i=0;i<300;i++)if(sample()>.56){lifted=true;break}
    assert.ok(lifted)
    const prev=cup.position.clone()
    if(pastime==='chat')mood.interrupted=true
    else mood.checking=true
    for(let i=0;i<500;i++){
      const lift=sample()
      assert.ok(prev.distanceTo(cup.position)<.137,'jump at '+pastime+' '+i)
      prev.copy(cup.position)
      if(i>29)assert.equal(lift,0)
    }
    assert.equal(cup.position.length(),0)
    mood.interrupted=mood.checking=false
    let sips=0
    for(let i=0;i<800;i++){
      mood.visitProgress=Math.min(1,i/500)
      if(sample()>.9)sips++
      if(i<5||i>530)assert.equal(cycle.state.lift,0)
    }
    assert.ok(sips>0)
    assert.ok(surface.position.y<start*.44)
    assert.equal(cup.position.length(),0)
    dispose(drink)
  }
})

test('a switch to a call or a missing dish resets the cup transform, even while paused',()=>{
  const g=createGame()
  const seat=seating(g.decor.layout).find(f=>f.item==='bistro')!.seats[0]
  const root=new T.Group()
  const cycle=drinking(root,1,0)
  const drink=tableDrink(g.decor,seat,g.products.find(p=>p.id==='matcha-iced')!)
  const cup=drink.getObjectByName('vessel')!
  for(const back of [true,false]){
    cycle.prepare(3.4,{drink,pastime:'break',furniture:'bistro'})
    cycle.move(new T.Vector3(0,1.2,0),new T.Quaternion())
    assert.ok(cup.position.length()>.1)
    cycle.prepare(0,back?{drink,pastime:'call',furniture:'bistro'}:{})
    assert.equal(cup.position.length(),0)
    assert.ok(cup.quaternion.angleTo(new T.Quaternion())<1e-5)
  }
  dispose(drink)
})
