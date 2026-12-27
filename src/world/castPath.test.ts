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
      assert(distance(target,seat)<.96,JSON.stringify({seat:seat.id,layout:layout[0],target}))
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

test('quarter turns rotate both chairs and walking clearance in mixed, tightly furnished layouts',()=>{
  const layout=['bistro','sofa','communal','communal','bistro','sofa','communal','plant','plant','bench','bench','bench']
  const initial=seating(layout)
  for(let rotation=0;rotation<4;rotation++){
    const pieces=[0,3,0,3,2,3,3,1,0,1,2,1].map(t=>({turns:(t+rotation)%4}))
    const room=new FloorRoutes(layout,pieces)
    const arrangement=seating(layout,pieces)
    const chairs=arrangement.flatMap(f=>f.seats)
    for(const f of arrangement) {
      assert.equal(f.yaw,initial[f.slot].yaw+pieces[f.slot].turns*Math.PI/2)
      for(const seat of f.seats){
        const side=room.beside(seat)
        assert(distance(seat,side)<.96)
        assert(room.clear(side))
        assert.deepEqual(room.route(lane(0),side).at(-1),side)
        assert.deepEqual(room.route(side,exit).at(-1),exit)
        for(const chair of chairs)if(chair!==seat)assert(distance(chair,seat)>.49)
      }
    }
  }
})

test('rotating a plan stamp points the drawn bistro chairs down the actual seating axis',async()=>{
  const {symbolAngle}=await import('./seating')
  for(const item of ['bistro','communal','sofa','bench']){
    const layout=Array(12).fill(item)
    for(let turns=0;turns<4;turns++){
      const slots=seating(layout,layout.map(()=>({turns})))
      for(const f of slots){
        const angle=symbolAngle(item,f.slot,turns)*Math.PI/180
        const a=f.seats[0], b=f.seats[1]
        const dx=b.x-a.x,dz=b.z-a.z
        assert.ok(Math.abs(Math.cos(angle)*dz-Math.sin(angle)*dx)<.00001)
      }
    }
  }
})

test('pots never overlap a seat or a table, including rotated booths and corner positions',async()=>{
  const {planters}=await import('./planting')
  for(const density of ['garden','spare','none'] as const){
    const pots=planters(density)
    assert.equal(pots.length,density==='none'?0:density==='garden'?4:2)
    for(const layout of decorCatalog.map(item=>Array(12).fill(item.id)))for(let turns=0;turns<4;turns++){
      const plan=layout.map(()=>({turns}))
      const space=new FloorRoutes(layout,plan,density)
      for(const pot of pots){
        assert.equal(space.clear(pot,.01),false)
        assert(space.clear(pot,pot.radius+.02,-2),JSON.stringify({layout:layout[0],turns,pot}))
      }
      for(const f of seating(layout,plan))for(const s of f.seats){
        const side=space.beside(s)
        assert(distance(s,side)<.96,JSON.stringify({layout:layout[0],turns,seat:s.id,side}))
      }
    }
  }
})

test('the collection area fits beside a full queue, including rotated furniture',()=>{
  for(const piece of decorCatalog)for(const turns of [0,1,2,3]){
    const room=new FloorRoutes(Array(12).fill(piece.id),Array(12).fill({turns}))
    for(let i=0;i<8;i++){
      const p=room.atPass(i)
      assert(room.clear(p),JSON.stringify({piece:piece.id,turns,p}))
      for(let j=0;j<8;j++)assert(distance(p,lane(j))>.51)
      for(let j=0;j<i;j++)assert(distance(p,room.atPass(j))>.5)
    }
  }
})

test('the space behind the paying guest leaves a crossing to the tables on the left',()=>{
  // Two people at their marks, plus 50 cm of clearance on both sides of
  // the crossing guest. Their approach is diagonal, so check the path.
  const first=lane(0),second=lane(1)
  const gap=distance(first,second)
  assert.ok(gap>=1.03)
  const mid={x:(first.x+second.x)/2,z:(first.z+second.z)/2}
  for(let i=-4;i<=4;i++){
    const p={x:mid.x+(first.z-second.z)*i*.1,z:mid.z-(first.x-second.x)*i*.1}
    for(let j=0;j<8;j++)assert(distance(p,lane(j))>.51)
  }
})
