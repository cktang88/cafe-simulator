import {imageRoot} from '../../paint'
import {printingFonts} from './fonts'
import {drive,type DrawingHost} from './drive'
import {bind,subscriber,type Frame} from './state'
import {walker} from '../walk'
import type {Action} from '../walkInput'
import {venue} from '../venue'
import type {Request,Reply,Screen} from './channel'

const channel=self as unknown as {
  postMessage:(data:Reply,transfers:Transferable[])=>void
  onmessage:(message:MessageEvent<Request>)=>void
}
const send=(data:Reply,transfers:Transferable[]=[])=>channel.postMessage(data,transfers)
const receive=subscriber()
let setup:Extract<Request,{kind:'start'}>
let surface:Screen
let frame:Frame
let home:ReturnType<typeof venue>|undefined
let active:ReturnType<typeof drive>|undefined
let loading:Promise<void>
let current='',serial=0,id=0
let failed=false
const steps:Action[]=[]
function failure(error:unknown){
  if(failed)return
  failed=true
  send({kind:'error',reason:error instanceof Error?error.message:String(error)})
}
let door:number|undefined
const host:DrawingHost={
  frame:()=>frame,
  width:()=>surface.width,height:()=>surface.height,dpr:()=>surface.dpr,
  hidden:()=>surface.hidden,blocked:()=>surface.blocked,reduced:()=>surface.reduced,
  borrowed:()=>false,
  sound:{
    get enabled(){return surface.audio},started:true,ambience:1,
    listen:(place,eye,front)=>send({kind:'listen',place,eye,front}),
    actors:(actors,moving)=>{
      // Do not try to structured-clone an Object3D, its skeleton or a
      // carried mesh. Only table audio coefficients cross to the page.
      const voices=actors.filter(o=>o.userData.customer).map(({visible,userData:d})=>({
        visible,userData:{customer:d.customer,activity:d.activity,pastime:d.pastime,checking:d.checking,
          interrupted:d.interrupted,tableVoice:d.tableVoice,drinking:d.drinking,typing:d.typing},
      }))
      send({kind:'voices',actors:voices,moving})
    },
    watchDoor(angle,audible=false){
      if(door===angle)return
      door=angle
      send({kind:'door',angle,audible})
    },
  },
  controls(l,view,boxes,active){
    const move=walker(l.camera,view,boxes)
    return {
      step(){
        if(!active()){steps.length=0;return false}
        return move(steps.splice(0))
      },
      dispose(){steps.length=0},
    }
  },
  spot:target=>send({kind:'spot',target,id}),
  film:image=>send({kind:'film',image},image?[image.data.buffer as ArrayBuffer]:[]),
  request:()=>id,
  reveal:(view,speaker,bay,id,guest,station,receipt,pickedUp)=>send({kind:'present',view,speaker,bay,id,guest,station,receipt,pickedUp}),
  failure,
}
async function update(message:Extract<Request,{kind:'update'}>){
  const g=receive(message.state)
  id=message.id
  const owned=id
  frame=bind(g,message.frame,(x,y,w,h)=>send({kind:'grip',x,y,w,h,id:owned}),
    zones=>send({kind:'shelves',zones,id:owned}))
  const {view,explore,speaker}=frame
  if(!explore||speaker)steps.length=0
  const key=(view==='stock'||view==='kitchen'?view:'shop')+message.stamp
  send({kind:'sync'})
  if(key===current)return
  current=key
  const order=++serial
  active?.dispose()
  active=undefined
  await loading
  if(order!==serial||failed)return
  home??=venue(setup.canvas as unknown as HTMLCanvasElement,setup.quality,g)
  const room=await home.visit(view,message.stamp)
  if(order!==serial||failed)return
  active=drive(home.lens,g,view,room,host)
}
channel.onmessage=({data})=>{
  if(failed)return
  try{
    if(data.kind==='start'){
      setup=data
      imageRoot(data.root)
      data.canvas.addEventListener('webglcontextlost',()=>failure('Lost background GL context'))
      if(!globalThis.requestAnimationFrame||!globalThis.createImageBitmap||!globalThis.Path2D)
        throw Error('Worker lacks frame or painting support')
      loading=printingFonts()
    }else if(data.kind==='screen'){
      surface=data.screen
      if(surface.blocked||surface.hidden)steps.length=0
    }else if(data.kind==='move'){
      if(steps.length<256)steps.push(...data.path)
    }else void update(data).catch(failure)
  }catch(error){failure(error)}
}
