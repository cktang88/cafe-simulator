// node --import tsx tools/people/check-floor.mts 4500
// Occupy all slots, favoring four-tops, extreme angles and tightly packed
// mixed layouts. Test flood-connected targets without creating a full cast.
import assert from 'node:assert/strict'
import {FloorRoutes,distance,lane} from '../../src/world/castPath.ts'
import {seating} from '../../src/world/seating.ts'
import {adjustable,angleLimit} from '../../src/sim/design.ts'

let seed=476
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32)
function pick<T>(items:T[]){return items[Math.floor(items.length*random())]}
const n=Number(process.argv[2]??100)
assert.ok(Number.isInteger(n)&&n>0)
const types=['communal','bistro','bench','sofa','stool']
let capacity=0,worst=0
for(let j=0;j<n;j++){
  const layout=Array.from({length:12},()=>pick(j%3?[...types,'communal','bistro','communal']:types.slice(0,2)))
  const pieces=layout.map(id=>{
    const turns=Math.floor(random()*4)
    if(!adjustable(id))return {turns}
    const max=angleLimit(id)
    return {turns,angle:pick([-max,max,Math.round((random()*2-1)*max)])}
  })
  const room=new FloorRoutes(layout,pieces)
  for(let i=0;i<8;i++)assert.ok(room.clear(lane(i)),'Blocked queue position '+i+' in layout '+j)
  for(const seat of seating(layout,pieces).flatMap(f=>f.seats)){
    const target=room.beside(seat)
    const dist=distance(target,seat)
    capacity++
    worst=Math.max(worst,dist)
    if(dist>=.96||!room.clear(target))assert.fail(JSON.stringify({j,seat,target,dist,layout,pieces}))
  }
}
console.log(n+' rooms, '+capacity+' seats and '+(n*8)+' queue positions passed. Longest approach '+worst.toFixed(3)+' m.')

