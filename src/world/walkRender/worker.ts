import {processor} from './processor'
import type {Raster} from './storage'
import type {WalkRequest,Reply} from './model'

// WebGL remains available in the game while the worker receives, bakes
// and draws its private copy. Only one frame can be in flight.
const channel=self as unknown as {
  onmessage:(e:MessageEvent<WalkRequest>)=>void
  postMessage:(data:Reply,transfer?:Transferable[])=>void
}
let ready:Promise<ReturnType<typeof processor>>
let initial:number[]
let failed=false
async function handle(r:WalkRequest){
  if(failed)return
  if(r.kind==='start'){
    initial=r.sky.values
    ready=(async()=>{
      const response=await fetch(r.url)
      if(!response.ok)throw Error('Walking renderer unavailable')
      const loaded=await WebAssembly.instantiate(await response.arrayBuffer())
      return processor(loaded.instance.exports as Raster,r.sky)
    })()
    await ready
    return
  }
  const p=await ready
  if(failed)return
  if(r.kind==='geometry')p.add(r.data)
  if(r.kind==='finish'){
    p.light(initial)
    channel.postMessage({kind:'ready',memory:p.memory()})
  }
  if(r.kind==='light')p.light(r.values)
  if(r.kind==='frame'){
    const {pose,data,id}=r
    p.add(data)
    const {rgba,ms}=p.frame(pose)
    const image=new ImageData(rgba,pose.width,pose.height)
    channel.postMessage({kind:'frame',id,image,ms,memory:p.memory()},[rgba.buffer])
  }
}
channel.onmessage=e=>{
  void handle(e.data).catch(error=>{
    if(!failed)channel.postMessage({kind:'failed',reason:String(error)})
    failed=true
  })
}
