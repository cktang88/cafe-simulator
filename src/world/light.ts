import * as T from 'three'
import {ibl} from './probe'
export async function light(scene:T.Scene,back=false,software=false){
 scene.background=new T.Color(0xffe8b7).multiplyScalar(3.3)
 scene.environment=await ibl(software)
 scene.environmentIntensity=back?.48:.54
 scene.environmentRotation.y=.61
 scene.fog=new T.FogExp2(0xffdfb5,.026)
 const sun=new T.DirectionalLight(0xffdfb1,back?9.21:6.9)
 sun.position.set(5,back?2.147:1.82,back?2.68:-2.1).multiplyScalar(3.8)
 sun.castShadow=true
 const radius=back?4.5:8.5
 Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:.2,far:44})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(2048,2048)
 sun.shadow.bias=-.00016;sun.shadow.normalBias=.012;sun.shadow.radius=2
 scene.add(sun,sun.target)
 const sky=new T.HemisphereLight(0xffefde,0xd99662,.34)
 const bounce=new T.DirectionalLight(0xffe5c9,.55)
 bounce.position.set(-3.5,3.8,4.5)
 scene.add(sky,bounce)
 return {sun,sky,bounce}
}
