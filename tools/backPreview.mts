/** Use the bare-three CLI from the repository root. ROOM can be kitchen or stock. */
import * as T from 'three'
import {readFileSync, existsSync} from 'node:fs'
import {buyStock,createGame,openDay,orderMerch} from '../src/sim/index.ts'
import {makeKitchen, makeStock} from '../src/world/back.ts'
import {applyAOBytes} from '../src/world/backAO.ts'
import {light} from '../src/world/light.ts'

export default async () => {
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(62,16/9,.02,50)
  const p=(process.env.EYE??'0,1.58,1.85').split(',').map(Number)
  const q=(process.env.TARGET??'0,1.25,-1.25').split(',').map(Number)
  camera.position.fromArray(p)
  camera.lookAt(new T.Vector3().fromArray(q))
  const game=createGame()
  if(process.env.DELIVERIES){
    openDay(game)
    buyStock(game,'oat',1,'courier')
    buyStock(game,'beans',2)
    orderMerch(game,'mug',8)
  }
  const room=process.env.ROOM==='stock'?makeStock(game):makeKitchen()
  const file='public/back/'+room.name+'.ao'
  if (existsSync(file) && !process.env.NOBake) {
    const bytes=readFileSync(file)
    if (!applyAOBytes(room,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))) {
      console.warn('Skipping stale AO in '+file)
    }
  }
  scene.add(room)
  await light(scene,true)
  return {scene, camera, options:{tm:'aces',exposure:1.05}}
}
