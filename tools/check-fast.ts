import * as T from 'three'
import {createGame} from '../src/sim'
import {Lens} from '../src/world/lens'
import {ready} from '../src/world/readiness'
import {environment} from '../src/world/build'
import {intro} from '../src/world/intro'
import {aim,room,type View} from '../src/world/room'

async function benchmark(){
  const q=new URLSearchParams(location.search)
  performance.setResourceTimingBufferSize(2000)
  const game=createGame(2026)
  const sceneName=q.get('scene')??'floor'
  const view=(['bar','tea','stock','kitchen'].includes(sceneName)?sceneName:'floor') as View
  const start=performance.now()
  const lens=new Lens(document.body.appendChild(document.createElement('canvas')),q.get('quality')!=='0')
  const {scene,camera,renderer}=lens
  const gl=renderer.getContext()
  const readback=new Uint8Array(4)
  const sample=(window as Window&{cpu?:()=>Promise<number>}).cpu
  const stages:Record<string,number>={}
  if(q.get('profile')==='1'){
    const before=await sample?.()??0
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,readback)
    stages.context=(await sample?.()??0)-before
  }
  const simple=q.get('mode')==='fast'
  const panorama=simple&&q.get('probe')==='hdr'
  if(sceneName==='portrait'){
    const [{makePerson},{light}]=await Promise.all([import('../src/world/people'),import('../src/world/light')])
    const [{sun},person]=await Promise.all([light(scene,false,simple),makePerson(3,'guest')])
    scene.background=new T.Color(0x443628)
    scene.add(person.root)
    person.update(.7,false,true)
    const at=person.root.getObjectByName('LEye')!.getWorldPosition(new T.Vector3())
    camera.position.set(at.x-.07,at.y+.02,at.z+.52)
    camera.lookAt(at.x-.03,at.y-.072,at.z)
    lens.config.focus.value=.52
    sun.shadow.mapSize.setScalar(512)
    sun.position.set(2.5,4,3)
  }else if(sceneName==='intro'){
    await intro(lens,game.brand)
  }else{
    await room(lens,game,view,simple)
    aim(lens,view)
    if(sceneName==='entry'){
      camera.position.set(-.18,1.61,-5.92)
      camera.lookAt(.11,1.414,.43)
    } else if(sceneName==='rack'){
      camera.position.set(-3.02,1.78,-3.21)
      camera.lookAt(-4.93,1.951,-3.215)
    }
  }
  if(panorama)scene.environment=await environment()
  await ready()
  const built=performance.now()
  let release=()=>{}
  if(simple){
    const {fast}=await import('../src/world/fast')
    const optimized=fast(scene)
    optimized.update()
    release=optimized.dispose
  }
  const prep=performance.now()-built
  renderer.info.autoReset=false
  let calls=0,triangles=0
  const frame=(shadow:boolean)=>{
    renderer.info.reset()
    const before=performance.now()
    lens.render(true,shadow)
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,readback)
    const ms=performance.now()-before
    if(shadow){calls=renderer.info.render.calls;triangles=renderer.info.render.triangles}
    return Math.round(ms)
  }
  if(q.get('profile')==='1'){
    // For diagnosis alone, drain canvas work and force texture upload before
    // the first shadow draw. Keep normal paired runs free of stage barriers.
    const textures=new Set<T.Texture>()
    scene.traverseVisible(o=>{
      if(o instanceof T.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])
        for(const tex of Object.values(m))if(tex instanceof T.Texture)textures.add(tex)
    })
    const before=await sample?.()??0
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,readback)
    const idle=await sample?.()??0
    stages.drain=idle-before
    for(const t of textures)renderer.initTexture(t)
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,readback)
    stages.upload=(await sample?.()??0)-idle
    stages.textures=textures.size
  }
  const preCpu=await sample?.()??0
  const first=frame(true)
  const postCpu=await sample?.()??0
  const frames=[]
  for(let i=0;i<Number(q.get('repeat'));i++)frames.push(frame(false))
  const endCpu=await sample?.()??0
  const assets=performance.getEntriesByType('resource').filter(r=>/\/(people|bar|back|mat)\//.test(r.name))
    .map(entry=>{
      const r=entry as PerformanceResourceTiming
      return {name:new URL(r.name).pathname,transfer:r.transferSize,body:r.encodedBodySize,duration:Math.round(r.duration)}
    }).sort((a,b)=>b.transfer-a.transfer)
  Object.assign(window,{inspect:async(surfaces=false)=>{
    const {inspect}=await import('./inspect-fast')
    return inspect(lens,sample??(async()=>0),surfaces?release:undefined)
  }})
  const programs=renderer.info.programs??[]
  const ext=gl.getExtension('WEBGL_debug_renderer_info')
  const agent=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'
  return {
    agent,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight,built:Math.round(built-start),
    prep:Math.round(prep),first,frames,cpu:[postCpu-preCpu,endCpu-postCpu],calls,triangles,programs:programs.length,
    assets,stages,kinds:programs.map(p=>(p as {name?:string}).name??''),
  }
}
Object.assign(window,{benchmark:benchmark()})
