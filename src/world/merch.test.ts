import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas, Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import type {ProductDesign} from '../sim'
import {dispose} from './build'
import {makeMerch} from './merch'

const brand = {name: 'Lemon & Oak', color: '#285441', logo: 'sun'}
const design:ProductDesign = {
  base: 'mug', name: 'Glaze', color: '#efe4ce', price: 18,
  flavor: '', topping: '', temp: null,
}
const dimensions = {
  cup: [.097, .156], mug: [.127, .097], bottle: [.077, .245],
  hat: [.189, .128], tote: [.399, .606], shirt: [.766, .777],
}

function triangles(root:T.Group) {
  let count = 0
  root.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    const g = o.geometry
    for (const a of Object.values(g.attributes) as T.BufferAttribute[]) {
      assert.ok(a.array.every(Number.isFinite))
    }
    count += (g.index?.count ?? g.getAttribute('position').count) / 3
  })
  return count
}

test('merchandise rests at counter height, is centered, and has cheaper shelf models', async () => {
  for (const [base, [width, height]] of Object.entries(dimensions)) {
    const product = {...design, base}
    const full = await makeMerch(product, brand)
    const shelf = await makeMerch(product, brand, false)
    for (const model of [full, shelf]) {
      const box = new T.Box3().setFromObject(model, true)
      const center = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3())
      assert.ok(Math.abs(center.x) < .012 && Math.abs(center.z) < .012, base)
      assert.ok(Math.abs(box.min.y) < .004, base)
      assert.ok(Math.abs(size.x - width) < .02 && Math.abs(size.y - height) < .02, base)
    }
    assert.ok(triangles(shelf) < .45 * triangles(full), base)
    dispose(shelf)
    dispose(full)
  }
})

test('actual logo, tint and unprinted thumbnail use the same geometry', async () => {
  Object.assign(globalThis, {document: {createElement: () => createCanvas(1, 1)}, Path2D})
  try {
    for (const base of Object.keys(dimensions)) {
      const product = {...design, base}
      const printed = await makeMerch(product, brand)
      const blank = await makeMerch(product, {...brand, name: ''})
      assert.equal(triangles(printed), triangles(blank))
      const decals = (root:T.Group) => {
        const textures = new Set<T.Texture>()
        root.traverse(o => {
          if (o instanceof T.Mesh && o.material.map) textures.add(o.material.map)
        })
        return [...textures]
      }
      assert.equal(decals(blank).length, 0)
      const maps = decals(printed)
      assert.equal(maps.length, 1, base)
      const c = maps[0].image as HTMLCanvasElement
      const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      assert.deepEqual([...data.slice(0, 4)], [239, 228, 206, 255])
      assert.ok(data.some((x, i) => i % 4 === 0 && x === 40 && data[i+1] === 84 && data[i+2] === 65))
      dispose(printed)
      dispose(blank)
    }
  } finally {
    Reflect.deleteProperty(globalThis, 'document')
    Reflect.deleteProperty(globalThis, 'Path2D')
  }
})
