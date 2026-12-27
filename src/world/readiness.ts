import * as T from 'three'

// Static plates are long-lived. Wait for their scans and bounce light before
// the first draw so no fixed-delay second shadow pass is needed.
const pending=new Set<Promise<unknown>>()
export function loading<A>(task:Promise<A>){
  pending.add(task)
  const done=()=>pending.delete(task)
  task.then(done,done)
  return task
}
// WebGL ignores UNPACK_FLIP_Y for ImageBitmap. Flip once at decode and
// mark the texture accordingly, so the walking renderer sees the same UVs.
// The worker keeps this immutable bitmap for redraws and context recovery.
async function bitmap(url:string){
  const file=await fetch(url)
  if(!file.ok)throw Error('Missing material '+url)
  const image=await createImageBitmap(await file.blob(),{
    colorSpaceConversion:'none',premultiplyAlpha:'none',imageOrientation:'flipY',
  })
  return Object.isExtensible(image)?Object.assign(image,{src:url}):image
}
// Keep a single immutable Three source for every scan. Texture options
// and transforms still belong to each material. With matching sampler
// state Three also shares the WebGL texture and its mip chain.
function read(loader:T.TextureLoader,url:string){
  const source=new T.TextureSource<unknown>()
  const worker=typeof document==='undefined'&&typeof OffscreenCanvas!=='undefined'
  const task=worker?bitmap(url).then(image=>{source.data=image}):
    new Promise<void>((resolve,reject)=>{
      loader.load(url,texture=>{source.data=texture.image;resolve()},undefined,reject)
    })
  return {source,task,worker}
}
const scans=new Map<string,ReturnType<typeof read>>()
export function scan(loader:T.TextureLoader,url:string) {
  const key=[loader.path,loader.crossOrigin,url].join('|')
  let entry=scans.get(key)
  if(!entry){
    entry=read(loader,url)
    scans.set(key,entry)
    entry.task.catch(()=>scans.delete(key))
  }
  const map=new T.Texture()
  // Wire the source before any material clones this texture, even when
  // loading is still in flight. Late clones then receive the same pixels.
  map.source=entry.source
  if(entry.worker)map.flipY=false
  if(map.image)map.needsUpdate=true
  else loading(entry.task.then(()=>{map.needsUpdate=true}))
  return map
}

export async function ready(){
  if(!pending.size)return
  const tasks=[...pending]
  let timer:ReturnType<typeof setTimeout>|undefined
  await Promise.race([Promise.allSettled(tasks),new Promise<void>(resolve=>{
    timer=setTimeout(resolve,6000)
  })])
  clearTimeout(timer)
}
