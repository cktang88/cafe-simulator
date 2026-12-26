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
const decoded=new Map<string,Promise<OffscreenCanvas>>()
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
export function scan(loader:T.TextureLoader,url:string) {
  if(typeof document==='undefined'&&typeof OffscreenCanvas!=='undefined'){
    const map=new T.Texture()
    let task=decoded.get(url)
    if(!task){
      decoded.set(url,task=bitmap(url))
      task.catch(()=>decoded.delete(url))
    }
    loading(task.then(image=>{map.image=image;map.needsUpdate=true}))
    return map
  }
  let done!:()=>void
  loading(new Promise<void>(resolve=>{done=resolve}))
  return loader.load(url,done,undefined,done)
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
