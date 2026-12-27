import {barWear} from './barWear'
import * as T from 'three'
import {resolveDesign} from '../sim/design'
import type {Game} from '../sim'
import {makeBar,makeTea} from './bar'
import {enamel} from './enamel'
import {polish,type Steel} from './steel'
import {batch,box,dispose,group,mat,vec} from './build'
import {counterMaterial} from './finishes'
import {Lens} from './lens'
import {ibl} from './probe'
import {fast} from './fast'
import {dialProjection} from './prepDial'
import {trimStation} from './prepFrustum'
import {clearShot,lightVessels,prepSunDirection as sunDirection,type Motion,type PrepShot} from './prepStage'

export interface Framing {
  width:number
  height:number
  // Position and size of the opening between the header and controls.
  x:number
  y:number
  w:number
  h:number
}

function setCamera(l:Lens,step:PrepShot,f:Framing) {
  const eye=vec(...step.eye),target=vec(...step.center)
  const height=Math.max(step.span[0]*f.height/f.w,step.span[1]*f.height/f.h)
  const distance=Math.max(eye.length(),height*.68)
  const c=l.camera
  c.clearViewOffset()
  c.fov=T.MathUtils.radToDeg(2*Math.atan(.5*height/distance))
  c.position.copy(target).add(eye.setLength(distance))
  c.lookAt(target)
  c.near=.009
  c.far=6
  c.setViewOffset(f.width,f.height,(f.width-f.w)/2-f.x,(f.height-f.h)/2-f.y,f.width,f.height)
  c.updateProjectionMatrix()
  l.config.clip.value.set(c.near,c.far)
  l.config.focus.value=distance
  l.config.aperture.value=step.station==='bar'?6.8:9.2
}

function lighting(l:Lens) {
  const sun=new T.DirectionalLight(0xffefe3,2.32)
  sun.castShadow=true
  sun.shadow.mapSize.setScalar(l.software?768:1536)
  sun.shadow.bias=-.00016
  sun.shadow.normalBias=.0018
  sun.shadow.radius=2.86
  Object.assign(sun.shadow.camera,{left:-.56,right:.56,bottom:-.56,top:.56,near:.1,far:4})
  sun.shadow.camera.updateProjectionMatrix()
  const fill=new T.DirectionalLight(0xc7e9ff,1.22)
  fill.position.set(-.46,.37,.72)
  // Match the shop's light types so a borrowed renderer can reuse its
  // compiled programs as well as the environment convolution.
  const rim=new T.PointLight(0xffcb88,.19,1.4,1.65)
  l.scene.fog=new T.FogExp2(0x5d3923,.021)
  l.scene.add(sun,sun.target,fill,rim,new T.HemisphereLight(0xffedd1,0x9c603b,.58))
  return (s:PrepShot)=>{
    sun.target.position.set(...s.center)
    rim.position.copy(sun.target.position).add(vec(.36,.28,-.15))
    sun.position.copy(sun.target.position).add(sunDirection)
  }
}

function workbench(l:Lens,decor:Game['decor']) {
  const d=resolveDesign(decor.theme,decor.design)
  const slab=counterMaterial(d,3.6,1.66)
  const still=group(l.staticRoot)
  box(still,slab,0,-.032,.354,3.6,.064,1.66,.01)
  box(still,mat(d.grout),0,.689,-.489,3.62,1.38,.026)
  const tile=mat(d.tile,.22)
  const trim=mat(d.metal,.28,.87)
  const width=.001*Math.max(105,Math.min(d.tileWidth,320)),height=width*.5
  const gap=.001*d.joint
  for(let i=0;i<Math.ceil(.895/height);i++)for(let j=-Math.ceil(1.68/width);j<=Math.ceil(1.68/width);j++){
    box(still,tile,(j+(i%2)*.5)*width,(i+.5)*height,-.473,width-gap,height-gap,.011,.0016)
  }
  box(still,trim,0,.011,-.463,3.5,.023,.009,.001)
  batch(still)
  return slab
}

// The static color and depth are photographed once per angle. During a
// timing pass the GPU shades only the liquid, moving tool and active cup.
export function prepViewport(canvas:HTMLCanvasElement,quality:boolean,decor:Game['decor'],renderer?:T.WebGLRenderer,equipment?:Game['equipment']) {
  const l=new Lens(canvas,quality,renderer)
  let shot:PrepShot|undefined,disposed=false
  let mirror:Promise<Steel|undefined>|undefined
  const gl=l.renderer.getContext() as WebGL2RenderingContext
  const positionSun=lighting(l)
  const counter=workbench(l,decor)
  const optimized=l.software?fast(l.scene):null
  const env=ibl(l.software).then(map=>{
    if(disposed)return
    l.scene.environment=map
    l.scene.environmentIntensity=.69
    l.scene.environmentRotation.y=.67
    l.scene.background=new T.Color(0x321a10)
  })
  const stations=new Map<string,T.Group>()
  const closeups=new Map<string,ReturnType<typeof trimStation>>()
  let fence:WebGLSync|null=null
  function clearFence(){
    if(fence){gl.deleteSync(fence);fence=null}
  }
  function ready(){
    if(!fence)return true
    const status=gl.clientWaitSync(fence,0,0)
    if(status===gl.TIMEOUT_EXPIRED)return false
    clearFence()
    return true
  }
  function draw(m:Motion,refresh=false) {
    if(disposed||!shot||!refresh&&!ready())return false
    if(gl.isContextLost())throw new Error('Prep context lost')
    shot.pose(m)
    clearFence()
    l.render(refresh,refresh)
    fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
    return true
  }
  function frame(f:Framing,m:Motion) {
    if(!shot||disposed)return
    const budget=l.software?398000:quality?1830000:700000
    l.resize(f.width,f.height,1,budget)
    setCamera(l,shot,f)
    closeups.get(shot.station)?.frame(l.camera,sunDirection,shot.carried)
    l.config.quality.value=1
    l.config.exposure.value=.685
    positionSun(shot)
    optimized?.update()
    draw(m,true)
    if(shot.dial)return {dial:shot.dial,matrix:dialProjection(shot.dial,l.camera,f.width,f.height)}
  }
  function clear(){
    clearFence()
    if(shot)clearShot(shot)
    shot=undefined
  }
  async function stage(next:PrepShot) {
    clear()
    if(disposed){clearShot(next);return}
    shot=next
    const name=next.station
    if(name!=='wrap'&&!stations.has(name)){
      const bar=name==='bar'?enamel(makeBar(equipment?.espresso.level),resolveDesign(decor.theme,decor.design)):makeTea(equipment?.prep.level)
      if(name==='bar')mirror=polish(bar,l.config).then(steel=>{
        if(!disposed)barWear(bar,equipment?.espresso.condition)
        return steel
      })
      else barWear(bar,equipment?.prep.condition)
      stations.set(name,bar)
      closeups.set(name,trimStation(bar,!l.software))
      l.staticRoot.add(bar)
    }
    for(const [key,o] of stations)o.visible=key===name
    lightVessels(next)
    l.staticRoot.add(next.still)
    l.actors.add(next.live)
    await env
    const steel=await mirror
    if(disposed||shot!==next)return
    steel?.pour(next)
    // Counter maps may still be decoding the first time the café opens.
    for(let i=0;i<45&&!disposed&&shot===next;i++){
      if([counter.map,counter.normalMap,counter.roughnessMap].every(map=>!map||map.image))break
      await new Promise<void>(done=>setTimeout(done,22))
    }
  }
  return {
    stage,frame,draw,ready,clear,software:l.software,
    dispose(){
      if(disposed)return
      disposed=true
      clear()
      for(const cut of closeups.values())cut.dispose()
      optimized?.dispose()
      dispose(l.scene)
      l.dispose()
    },
  }
}
