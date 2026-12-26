import * as T from 'three'
import {Path2D} from '@napi-rs/canvas'
import {light} from '../src/world/light'
import {architecture,surfaces,street} from '../src/world/interior'
import {makeBar} from '../src/world/bar'
import {place} from '../src/world/build'
import {fixtures,props,barX,barY} from '../src/world/shop'
import {furnish} from '../src/world/furnish'
import {createGame} from '../src/sim'
export default async function(){
 if(!globalThis.Path2D)Object.assign(globalThis,{Path2D})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,16/9,.017,65)
 const g=createGame(),m=surfaces('oak')
 scene.add(architecture(m),street(),fixtures(m,g))
 place(scene,makeBar(),barX,barY,0)
 scene.add((await furnish(g.decor.layout,m)).root,await props(m))
 camera.position.set(.05,1.52,1.395);camera.lookAt(.11,1.24,-5.3)
 await light(scene)
 return {scene,camera}
}
