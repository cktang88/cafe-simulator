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
