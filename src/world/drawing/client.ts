import {sound} from '../../audio'
import type {Game} from '../../sim'
import {framing,publisher,type Frame} from './state'
import type {Reply,Request,Screen} from './channel'
import type {Spot} from '../places'
import {walkInput} from '../walkInput'

export type Properties=Frame & {
  onGuest?:(id:string)=>void
  onPickup?:(id:string)=>void
  g:Game;quality:boolean;onSpot:(target:Spot|null)=>void;setUnavailable:(value:boolean)=>void
}
// A machine installation changes the static meshes. Maintenance, orders
// and stock change in place, so they must not discard the whole room.
export function roomSignature({view,g}:Pick<Properties,'view'|'g'>){
  return JSON.stringify(view==='stock'||view==='kitchen'?[g.decor.theme,g.decor.design,g.brand]:
    [g.decor,g.brand,g.equipment.espresso.level,g.equipment.prep.level])
}

// One simulation in the browser. The renderer can skip intermediate
// snapshots while loading, but never writes stock, clocks, orders or saves.
export function background(canvas:HTMLCanvasElement,current:()=>Properties,fallback:(error:unknown)=>void){
  const worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'})
  const state=publisher()
  const send=(data:Request,transfers:Transferable[]=[])=>worker.postMessage(data,transfers)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const avoid=()=>document.hidden||!!canvas.closest('[inert]')
  const walking=()=>current().explore&&!current().speaker&&!avoid()
  const controls=walkInput(canvas,walking)
  const film=document.createElement('canvas')
  film.setAttribute('aria-hidden','true')
  film.className='walk-film'
  Object.assign(film.style,{opacity:'1',position:'absolute',inset:'0',pointerEvents:'none',transition:'none'})
  let active=true,pending=false,dirty=false,watch=0,id=0,raf=0
  let last='',zone='',setting='',position='',camera='',width=canvas.clientWidth,height=canvas.clientHeight
  let context:CanvasRenderingContext2D|null=null
  const screen=()=>{
    const screen:Screen={
      width,height,dpr:devicePixelRatio,hidden:document.hidden,blocked:!!canvas.closest('[inert]'),
      audio:!!(sound.started&&sound.enabled&&sound.ambience),reduced:reduced.matches,
    }
    const key=Object.values(screen).join()
    if(last!==key){send({kind:'screen',screen});last=key}
  }
  const observer=new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;screen()
  })
  observer.observe(canvas)
  const update=()=>{
    if(!active)return
    try{
      const p=current(),view=p.view
      const newZone=view==='stock'||view==='kitchen'?view:'shop'
      const stamp=roomSignature(p)
      const frame=framing(p.g,p)
      const key=JSON.stringify([frame.view,frame.focus?.bay,frame.focus?.item,(frame.focus?.tray??-1)>=0,frame.explore,frame.speaker,frame.watch])
      if(zone!==newZone||setting!==stamp||position!==key){
        ++id
        position=key
        film.remove()
        canvas.setAttribute('aria-busy','true')
        delete canvas.dataset.speaker
        if(zone!==newZone||setting!==stamp||camera!==view){
          zone=newZone;setting=stamp;camera=view
          canvas.classList.remove('shown')
          delete canvas.dataset.view
          delete canvas.dataset.bay
          clearTimeout(watch)
          watch=window.setTimeout(()=>fail('Background scene timed out'),120000)
        }
      }
      if(pending){dirty=true;return}
      screen()
      pending=true;dirty=false
      send({kind:'update',state:state(p.g),frame,stamp,id})
    }catch(e){fail(e)}
  }
  function running(){
    if(!active)return
    if(!walking())film.remove()
    // take() also clears any held keys when leaving walk mode or
    // entering the desk, even if the browser never sends a keyup.
    const path=controls.take()
    if(path.length)send({kind:'move',path})
    raf=requestAnimationFrame(running)
  }
  function close(){
    if(!active)return
    active=false
    clearTimeout(watch)
    cancelAnimationFrame(raf)
    observer.disconnect()
    controls.dispose()
    film.remove()
    document.removeEventListener('visibilitychange',screen)
    worker.terminate()
    sound.watchDoor();sound.listen()
    current().onSpot(null)
  }
  function fail(error:unknown){
    if(!active)return
    close()
    fallback(error)
  }
  worker.onerror=event=>{event.preventDefault();fail(event.message)}
  worker.onmessageerror=fail
  worker.onmessage=({data:r}:MessageEvent<Reply>)=>{
    if(!active)return
    const p=current()
    switch(r.kind){
      case 'error': fail(r.reason);break
      case 'sync': pending=false;if(dirty)update();break
      case 'door': sound.watchDoor(r.angle,r.audible&&!avoid()&&!p.paused);break
      case 'listen': sound.listen(r.place,r.eye,r.front);break
      case 'voices': sound.actors(r.actors,r.moving);break
      case 'spot': if(r.id===id)p.onSpot(r.target);break
      case 'shelves': if(r.id===id)p.backFocus?.shelves?.(r.zones);break
      case 'grip': if(r.id===id)p.backFocus?.grip?.(r.x,r.y,r.w,r.h);break
      case 'film': {
        const image=r.image
        if(!image||!walking()){film.remove();return}
        context??=film.getContext('2d',{alpha:false,willReadFrequently:true})
        if(!context)return
        if(film.width!==image.width||film.height!==image.height){
          film.width=image.width;film.height=image.height
        }
        context.putImageData(image,0,0)
        if(!film.isConnected)canvas.parentElement?.appendChild(film)
        break
      }
      case 'present':
        if(id!==r.id||p.view!==r.view)return
        clearTimeout(watch)
        if(r.guest)p.onGuest?.(r.guest)
        if(r.pickedUp)p.onPickup?.(r.pickedUp)
        canvas.dataset.view=r.view
        canvas.dataset.speaker=r.speaker
        canvas.dataset.bay=r.bay
        canvas.dataset.station=r.station
        if(canvas.dataset.receipt!==r.receipt)canvas.dataset.receipt=r.receipt
        if(canvas.hasAttribute('aria-busy'))canvas.removeAttribute('aria-busy')
        if(!canvas.classList.contains('shown')){
          canvas.classList.add('shown')
          p.setUnavailable(false)
        }
        break
    }
  }
  try{
    const surface=canvas.transferControlToOffscreen()
    const root=new URL(import.meta.env.BASE_URL,document.baseURI).href
    send({kind:'start',canvas:surface,root,quality:current().quality},[surface])
    document.addEventListener('visibilitychange',screen)
    running()
  }catch(e){fail(e)}
  return {close,update}
}
