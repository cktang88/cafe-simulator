import * as T from 'three'
import type {Lens} from '../src/world/lens'

// Development-only access to the same HDR/depth plate. Benchmark post work
// independently from scene loading, rasterization and visitor animation.
type Plates={
  pass:(m:T.ShaderMaterial,from:T.WebGLRenderTarget,to:T.WebGLRenderTarget|null)=>void
  raw:T.WebGLRenderTarget
  cached:T.WebGLRenderTarget
  post:T.ShaderMaterial
  output:T.ShaderMaterial
}

export async function inspect(lens:Lens,measureCpu:()=>Promise<number>,release?:(()=>void)){
  const samples=release?2:3
  const p=lens as unknown as Plates
  const {renderer}=lens,gl=renderer.getContext()
  const read=new Uint8Array(4)
  const stages:Record<string,unknown>={}
  const previews:Record<string,string>={}
  function frame(draw:()=>void){
    const start=performance.now()
    draw()
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,read)
    return Math.round(performance.now()-start)
  }
  async function time(name:string,draw:()=>void){
    const first=frame(draw)
    const before=await measureCpu()
    const frames=Array.from({length:samples},()=>frame(draw))
    stages[name]={first,frames,cpu:Math.round(((await measureCpu())-before)/samples)}
    previews[name]=renderer.domElement.toDataURL()
  }
  if(release){
    const {scene}=lens
    const draw=()=>lens.render(true,false)
    await time('standard',draw)
    const near=(a:T.RenderItem,b:T.RenderItem)=>
      a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id
    renderer.setOpaqueSort(near)
    await time('front',draw)
    const maps=new Map<T.Texture,number>()
    scene.traverseVisible(o=>{
      if(o instanceof T.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])
        for(const t of Object.values(m))if(t instanceof T.Texture&&t.anisotropy>1){
          maps.set(t,t.anisotropy)
          t.anisotropy=1
          t.needsUpdate=true
        }
    })
    await time('frontLinear',draw)
    renderer.setOpaqueSort(null)
    await time('linear',draw)
    for(const [tex,original] of maps){tex.anisotropy=original;tex.needsUpdate=true}
    release()
    await time('native',draw)
    const plain=new T.MeshBasicMaterial({color:0x999999})
    scene.overrideMaterial=plain
    await time('geometry',draw)
    plain.dispose()
    scene.overrideMaterial=null
    return {stages,previews}
  }
  const original=p.post.defines
  p.post.defines={...original}
  delete p.post.defines.SOFTWARE_OPTICS
  p.post.needsUpdate=true
  const photograph=()=>{
    p.pass(p.post,p.raw,p.cached)
    lens.render(false,false)
  }
  await time('full',photograph)
  p.post.defines.SOFTWARE_OPTICS=1
  p.post.needsUpdate=true
  const originalEdge=lens.config.edgeMix.value
  const compare=async(name:string,mix:number)=>{
    lens.config.edgeMix.value=mix
    await time(name,photograph)
  }
  await compare('unfiltered',0)
  await compare('lean',1)
  await compare('partial',.54)
  await compare('leanAgain',1)
  await compare('unfilteredAgain',0)
  lens.config.edgeMix.value=originalEdge
  photograph()
  await time('cached',()=>lens.render(false,false))
  const {makePerson}=await import('../src/world/people')
  const guest=await makePerson(3,'guest')
  guest.root.position.set(.012,0,-.827)
  lens.actors.add(guest.root)
  await time('guest',()=>{
    guest.update(.094,false,true)
    lens.render(false,false)
  })
  guest.dispose()
  p.post.defines=original
  p.post.needsUpdate=true
  return {stages,previews}
}
