import {createCanvas,Path2D} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createGame} from '../sim'
import {oak} from '../sim/design'
import {liveSigns} from './liveSigns'
import {menuTexture} from './casework'
import {printSigns} from './storefrontSigns'
import type {Palette} from './interior'

test('drinks, prices, specials and hours update in the same A-board and wall menu canvases',t=>{
  Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'Path2D');Reflect.deleteProperty(globalThis,'document')})
  const g=createGame()
  const {sync,watch}=liveSigns(g)
  const menu=menuTexture({design:oak} as Palette,g,watch)
  const outside=printSigns(g,oak,watch)
  const sign=outside.board.map!
  const left=menu.image as HTMLCanvasElement,right=sign.image as HTMLCanvasElement
  const photo=()=>[left.toDataURL(),right.toDataURL()]
  const [before,street]=photo()
  assert.equal(sync(),false)
  const p=g.products.find(p=>p.special)!
  p.name='Bergamot & coffee'
  p.price=7.85
  assert.equal(sync(),true)
  assert.equal(sync(),false)
  assert.equal(menu.image,left)
  assert.equal(sign.image,right)
  const [after,changed]=photo()
  assert.ok(after!==before&&changed!==street)
  g.closeHour--
  assert.equal(sync(),true)
  const [unchanged,early]=photo()
  assert.ok(unchanged===after&&early!==changed)
  p.enabled=false
  assert.equal(sync(),true)
  p.price=9
  assert.equal(sync(),false,'an unpublished price is invisible')
  g.products.reverse()
  assert.equal(sync(),true)
  g.products.pop()
  assert.equal(sync(),true)
  assert.equal(sync(),false)
})
