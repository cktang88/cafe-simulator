import * as T from 'three'
import type {Brand,ProductDesign} from '../sim'
import {dispose,group,shade,vec} from './build'
import {ibl} from './probe'
import {goods,productModel} from './products'

// One camera for the offline contact sheet and in-game product turntable.
// A menu of 72 products still only uses a WebGL context for the active design.
export function studio(canvas:HTMLCanvasElement,resolution=360) {
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'})
 renderer.setSize(resolution,resolution,false)
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.14
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene()
 const camera=new T.OrthographicCamera(-.1,.1,.1,-.1,.001,5)
 const sun=new T.DirectionalLight(0xfff1dc,2.04)
 sun.position.set(.59,.85,.47)
 sun.castShadow=true
 sun.shadow.mapSize.set(512,512)
 sun.shadow.bias=-.00012
 sun.shadow.radius=2.6
 const strip=new T.DirectionalLight(0xe7f5ff,1.51)
 strip.position.set(-.55,.4,-.43)
 scene.add(sun,sun.target,strip,new T.HemisphereLight(0xfffbf6,0xe4a568,.67))
 const env=ibl().then(map=>{
   scene.environment=map;scene.environmentRotation.y=1.2
   scene.environmentIntensity=.75
 })
 const platform=group(scene)
 let active:T.Group|undefined,angle=0,tilt=0,seq=0
 let frame=1
 const center=vec(0,0,0)
 const size=vec(0,0,0)
 const render=()=>{
  camera.position.copy(center).add(vec(Math.sin(angle)*Math.cos(tilt),Math.sin(tilt),Math.cos(angle)*Math.cos(tilt)).multiplyScalar(2.3))
  camera.lookAt(center)
  renderer.render(scene,camera)
 }
 async function display(p:ProductDesign,b:Brand) {
  const request=++seq
  const [model]=await Promise.all([productModel(p,b),env])
  if(request!==seq){dispose(model);return false}
  if(active)dispose(active)
  active=group(platform);active.add(model)
  const bounds=new T.Box3().setFromObject(model,true)
  bounds.getCenter(center);bounds.getSize(size)
  const retail=goods.has(p.base),cold=p.temp==='iced'
  const fabric=p.base==='shirt'||p.base==='tote'
  angle=fabric?-.075:p.base==='hat'?.23:retail?.04:p.temp?-.195:0
  tilt=fabric?.044:p.base==='hat'?.21:retail?.204:cold?.327:p.temp?.57:p.base==='bagel'?.791:p.base==='bread'?.739:.465
  const width=Math.max(size.x,size.z)
  const height=size.y*Math.cos(tilt)+size.z*Math.sin(tilt)
  frame=Math.max(size.x,height)*(retail?1.17:1.09)
  if(!fabric) {
    shade(active,0,-.00048,0,width*1.14,size.z*1.38,.45,.44)
    shade(active,-width*.07,-.0006,-size.z*.05,width*1.15,size.z*1.16,.2,.55)
  }
  Object.assign(camera,{left:-frame/2,right:frame/2,top:frame/2,bottom:-frame/2})
  camera.updateProjectionMatrix()
  const span=frame*.75
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.02,far:3.5})
  sun.target.position.copy(center)
  sun.position.copy(center).add(vec(.72,.9,.55))
  sun.shadow.normalBias=frame*.004
  sun.shadow.camera.updateProjectionMatrix()
  render()
  return true
 }
 return {
   display,
   turn(dx:number,dy:number) {
     if(!active)return
     angle+=dx
     tilt=T.MathUtils.clamp(tilt+dy,.045,1.41)
     render()
   },
   dispose(){
     seq++
     dispose(scene)
     renderer.dispose()
   }
 }
}
