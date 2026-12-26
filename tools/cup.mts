import {travelCup} from '../src/world/brand'
import {environment,box,pbr,shade,place,model} from '../src/world/build'
import * as T from 'three'
import {Path2D} from '@napi-rs/canvas'
export default async function(){
 if(!globalThis.Path2D)Object.assign(globalThis,{Path2D})
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(33,1,.001,20)
 camera.position.set(0,.114,.365)
 camera.lookAt(0,.078,0)
 scene.background=new T.Color(0x351e11)
 scene.environment=await environment()
 scene.environmentIntensity=.65
 const sun=new T.DirectionalLight(0xffeccd,3.3)
 sun.position.set(5,4,-3);sun.castShadow=true
 sun.shadow.camera.left=sun.shadow.camera.bottom=-.45
 sun.shadow.camera.right=sun.shadow.camera.top=.45
 sun.shadow.camera.updateProjectionMatrix()
 scene.add(sun)
 box(scene,pbr('oak',0xb4794c),0,-.026,0,1,.052,.6)
 const cup=travelCup({name:'Honey & Oak',logo:'sun',color:'#285441'})
 scene.add(cup.root)
 shade(scene,0,0,0,.13,.13,.8)
 const croissant=await model('croissant')
 place(scene,croissant,.17,.001,0,.42)
 return {scene,camera}
}
