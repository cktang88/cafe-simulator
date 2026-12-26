import {asset} from '../../paint'
import type {Lens} from '../lens'
import {skyState,building,movement,transfers,sunState} from './data'
import {surfaces} from './surfaces'
import type {Reply,WalkRequest} from './model'

export function frameSize(w:number,h:number,budget:number){
  const scale=Math.min(.84,Math.sqrt(budget/(Math.max(w,1)*Math.max(h,1))))
  return [Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale))]
}

// One background renderer for a room visit. The same camera still drives
// picking, sound and the WebGL lens. The overlay never takes pointer input.
export type ShowMovement=(image?:ImageData)=>void
function overlay(l:Lens):ShowMovement{
  const parent=l.renderer.domElement.parentElement!
  const canvas=document.createElement('canvas')
  const context=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  if(!context)throw Error('No presentation canvas')
  canvas.setAttribute('aria-hidden','true')
  canvas.className='walk-film'
  Object.assign(canvas.style,{opacity:'1',position:'absolute',inset:'0',pointerEvents:'none',transition:'none'})
  return image=>{
    if(!image){canvas.remove();return}
    if(canvas.width!==image.width||canvas.height!==image.height){
      canvas.width=image.width;canvas.height=image.height
    }
    context.putImageData(image,0,0)
    if(!canvas.isConnected)parent.appendChild(canvas)
  }
}

export function walkView(l:Lens,failed:()=>void,visible=()=>true,show=overlay(l)){
  const bank=surfaces(),collect=movement(l,bank)
  const sky=skyState(l)
  const source=new URL(asset('engine/foot.wasm'),typeof document==='undefined'?location.href:document.baseURI).href
  const worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'})
  let active=true,warm=false,displayed=false,serial=0,cancelled=0,pending=0
  let budget=145000,average=0,frames=0,heap=0
  let delay:ReturnType<typeof setTimeout>|undefined,abandon:ReturnType<typeof setTimeout>|undefined
  const send=(data:WalkRequest,transfers:Transferable[]=[])=>worker.postMessage(data,transfers)
  function hide(){
    // A frame requested before a talk prompt, camera resize or room change
    // must never appear again, even if the worker was halfway through it.
    cancelled=serial
    if(displayed)show()
    displayed=false
  }
  function stop(){
    if(!active)return
    active=false;warm=false;pending=0
    clearTimeout(delay)
    clearTimeout(abandon)
    worker.terminate()
    hide()
  }
  function fail(reason?:unknown){
    if(!active)return
    if(import.meta.env.DEV)console.warn('Walk renderer unavailable',reason)
    stop()
    failed()
  }
  function watch(){
    clearTimeout(abandon)
    abandon=setTimeout(()=>fail(warm?'Frame timed out':'Room upload timed out'),warm?6000:30000)
  }
  worker.onerror=event=>{event.preventDefault();fail(event.message)}
  worker.onmessageerror=fail
  worker.onmessage=({data}:MessageEvent<Reply>)=>{
    if(!active)return
    if(data.kind==='failed'){fail(data.reason);return}
    clearTimeout(abandon)
    heap=data.memory
    if(data.kind==='ready'){warm=true;return}
    pending=0
    if(data.id<=cancelled||!visible())return
    const {image,ms}=data
    show(image)
    displayed=true
    average=average?average*.76+ms*.24:ms
    if(++frames%5===0){
      if(average>119)budget=Math.max(82500,Math.floor(budget*.78))
      if(average<59)budget=Math.min(205000,Math.floor(budget*1.16))
    }
  }
  const stream=building(l.staticRoot,bank)
  function load(){
    if(!active)return
    try{
      const part=stream.next()
      if(part.done){send({kind:'finish'});watch();return}
      send({kind:'geometry',data:part.value},transfers(part.value))
      watch()
      delay=setTimeout(load,0)
    }catch(error){fail(error)}
  }
  try{send({kind:'start',url:source,sky});watch();load()}catch(error){fail(error)}
  return {
    get ready(){return warm},
    get busy(){return pending!==0},
    get showing(){return displayed},
    get active(){return active},
    get stats(){return {ms:average,frames,heap}},
    hide,stop,
    relight(){
      if(!active)return
      try{send({kind:'light',values:sunState(l).values})}catch(error){fail(error)}
    },
    request(width:number,height:number){
      if(!warm||pending)return false
      try{
        const [w,h]=frameSize(width,height,budget)
        const {data,pose}=collect(w,h)
        pending=++serial
        send({kind:'frame',id:serial,data,pose},transfers(data))
        watch()
        return true
      }catch(error){fail(error);return false}
    },
  }
}
export type WalkView=ReturnType<typeof walkView>

