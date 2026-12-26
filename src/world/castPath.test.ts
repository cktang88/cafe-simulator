import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {FloorRoutes,entry,exit,distance,lane} from './castPath'
import {seating} from './seating'
import {createGame,decorCatalog} from '../sim'

test('the entrance, register and chair approaches connect even with every slot filled',()=>{
  const full=decorCatalog.map(piece=>Array<string>(12).fill(piece.id))
  for(const layout of [createGame().decor.layout,...full]) {
    const room=new FloorRoutes(layout)
    for(let i=0;i<8;i++)assert(room.clear(lane(i)))
    const seats=seating(layout).flatMap(f=>f.seats)
    const capacity=layout.reduce((n,id)=>n+(decorCatalog.find(f=>f.id===id)?.seats??0),0)
    assert.equal(seats.length,capacity)
    for(const seat of seats){
      const target=room.beside(seat)
      assert(distance(target,seat)<.96,'chair turn is too long')
      for(const start of [entry,lane(0),exit]){
        const route=room.route(start,target)
        assert.deepEqual(route.at(-1),target)
        let p=start
        for(const q of route) {
          const steps=Math.ceil(distance(p,q)/.076)
          for(let j=0;j<steps;j++){
            const t=j/steps
            assert(room.clear({x:p.x+t*(q.x-p.x),z:p.z+t*(q.z-p.z)},.19),'fixture intersection')
          }
          p=q
        }
      }
    }
  }
})
