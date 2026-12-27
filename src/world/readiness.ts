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
// TextureLoader uses an HTMLImageElement. Decode scans without a DOM on
// a dedicated renderer. Retain a canvas as the source so both Three and
// the walking renderer apply the same UV transforms and Y orientation.
async function bitmap(url:string){
  const file=await fetch(url)
  if(!file.ok)throw Error('Missing material '+url)
  const image=await createImageBitmap(await file.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'})
  try {
    const canvas=Object.assign(new OffscreenCanvas(image.width,image.height),{src:url})
    canvas.getContext('2d',{willReadFrequently:true})!.drawImage(image,0,0)
    return canvas
  }finally{image.close()}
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
  return {source,task}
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
