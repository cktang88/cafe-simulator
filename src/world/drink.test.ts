import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {makeProducts} from '../sim/products'
import {dispose} from './build'
import {makeVessel, vessel} from './drinkware'

const recipes = makeProducts().filter(p=>p.temp)
test('every vessel sits level and provides a rising, non-overflowing fill profile', () => {
  for (const p of recipes) {
    const cup = vessel(p)
    assert.ok(cup.floor > 0 && cup.floor < cup.level && cup.level < cup.rim,p.id)
    for (let i=1;i<=24;i++) assert.ok(cup.radius(i/24) >= cup.radius((i-1)/24),p.id)
    const g = new T.Group()
    makeVessel(g,cup,false)
    const bounds = new T.Box3().setFromObject(g,true)
    assert.ok(Math.abs(bounds.min.y) < .1 && Math.abs(bounds.max.y - cup.rim) < .5,p.id)
    g.traverse(o=>{
      if (o instanceof T.Mesh) {
        for (const a of Object.values(o.geometry.attributes) as T.BufferAttribute[]) {
          assert.ok(a.array.every(Number.isFinite),p.id)
        }
      }
    })
    dispose(g)
  }
})
