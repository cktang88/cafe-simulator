import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fresh,decodeSave} from './state'
import {oak} from './sim/design'

test('load old interiors, reject broken or partial furnishings',()=>{
  const data=fresh()
  data.game.decor.design={...oak}
  const copy=JSON.parse(JSON.stringify(data))
  delete copy.game.decor.design.shelving
  assert.equal(decodeSave(JSON.stringify(copy)),null)
  delete copy.game.decor.design.taskLight
  assert.deepEqual(decodeSave(JSON.stringify(copy)),data)
  assert.equal(decodeSave('{}'),null)
  assert.equal(decodeSave('oops'),null)
})
