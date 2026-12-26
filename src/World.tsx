import {useRef,useEffect,useState} from 'react'
import {MoveHorizontal} from 'lucide-react'
import {sound} from './audio'
import {conversationView} from './world/conversationView'
import {pickupMark,pickupSide} from './world/orderView'
import {makePicker,type Spot} from './world/places'
import {art,Logo} from './Art'
import {focusBack,type BackFocus} from './world/backView'
import type {Game,Order,Brand} from './sim'
import type {View} from './world/room'
import {visit as walkingVisit} from './world/walkRender/visit'
import type {venue} from './world/venue'
import {offerRenderer} from './world/rendererLease'
type Venue=ReturnType<typeof venue>

export function CupPreview({brand}:{brand:Brand}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const latest=useRef(brand);latest.current=brand
 const redraw=useRef<()=>void>(()=>{})
 const [failed,fail]=useState(false)
 const [ready,reveal]=useState(false)
 useEffect(()=>{
  let dead=false,timeout=0
  let dispose=()=>{}
  const el=canvas.current!
  // The still from the same Three camera takes live ink while the module,
  // materials and cup-free backdrop load. Swap them together in one paint.
  const backdrop=new Image()
  backdrop.src=art('countertop')
  const loaded=backdrop.decode().catch(()=>{})
  void import('./world/displayCup').then(({displayCup})=>{
    if(dead)return
    const preview=displayCup(el,latest.current)
    dispose=preview.dispose
    redraw.current=()=>{clearTimeout(timeout);timeout=window.setTimeout(()=>preview.print(latest.current),42)}
    void document.fonts.ready.then(()=>{if(!dead)redraw.current()})
    void loaded.then(()=>{if(!dead)reveal(true)})
  }).catch(()=>{if(!dead)fail(true)})
  return ()=>{dead=true;dispose();clearTimeout(timeout)}
 },[])
 useEffect(()=>redraw.current(),[brand])
 return <div className={'hero-world'+(ready?'':' no-gl')}>
   <div className="countertop" style={{backgroundImage:'url('+art(ready?'countertop':'intro')+')'}}>
     {!ready&&<div className="fallback-stamp"><Logo brand={brand} size={200} paper="#fff6e8"/></div>}
   </div>
   <canvas ref={canvas} tabIndex={ready?0:-1} aria-label="Your café on a 3D cup"
     aria-description="Drag to turn, or use the left and right arrows. Home returns to the front."/>
   {failed?<small>3D rotation unavailable</small>:ready&&
     <span className="cup-hint" aria-hidden><MoveHorizontal size={18} strokeWidth={1.5}/>
       <span>Drag to turn</span><span>Arrows to turn · Home to center</span>
     </span>}
 </div>
}
interface WorldProps {speaker?:string,onSpot:(spot:Spot|null)=>void,speed:number,backFocus:BackFocus|null,setUnavailable:(v:boolean)=>void,g:Game,view:View,ticket?:Order,explore:boolean,paused:boolean,quality:boolean}
export function World(props:WorldProps){
 const {g,view,explore,quality}=props
 const [restore,rebuild]=useState(0)
 const canvas=useRef<HTMLCanvasElement>(null)
 const current=useRef(props);current.current=props
 const owner=useRef<Promise<Venue|null>|null>(null)
 const zone=view==='stock'||view==='kitchen'?view:'shop'
 const stamp=JSON.stringify(zone==='shop'?[g.decor,g.brand]:[g.decor.theme,g.decor.design,g.brand])
 useEffect(()=>{
   const el=canvas.current!
   let closed=false
   let instance:Venue|undefined
   owner.current=import('./world/venue').then(({venue})=>{
     if(closed)return null
     instance=venue(el,quality,g)
     return instance
   })
   return ()=>{closed=true;owner.current=null;instance?.close()}
 },[g,quality,restore])
 useEffect(()=>{
   let dead=false,raf=0
   let cleanup=()=>{}
   const el=canvas.current!
   el.classList.remove('shown')
   delete el.dataset.speaker
   let lost=false
   const loss=(event:Event)=>{
     event.preventDefault()
     lost=true
     cancelAnimationFrame(raf)
     el.classList.remove('shown')
     current.current.setUnavailable(true)
     cleanup()
     cleanup=()=>{}
     // Release WebGL handles while their original context is still lost.
     // Once restored, deleting one of those handles would address a new GL.
     void owner.current?.then(home=>home?.close(),()=>{})
   }
   const retry=()=>{if(!dead)rebuild(n=>n+1)}
   el.addEventListener('webglcontextlost',loss)
   el.addEventListener('webglcontextrestored',retry)
   const world=async()=>{
    const [home,{aim},{walk}]=await Promise.all([owner.current,import('./world/room'),import('./world/walk')])
    if(!home||dead||lost)return
    const {lens:l}=home
    if(l.renderer.getContext().isContextLost())return
    const {room:r,simpler,stage}=await home.visit(view,stamp)
    if(dead||lost)return
    l.select(stage)
    const gl=l.renderer.getContext() as WebGL2RenderingContext
    let fence:WebGLSync|null=null
    const onFoot=()=>current.current.explore&&!current.current.speaker&&!document.hidden&&!el.closest('[inert]')
    const controls=walk(el,l.camera,current.current.view,r.colliders,onFoot)
    const conversation=conversationView(l)
    const entrance=l.actors.getObjectByName('arrivals')
    sound.watchDoor(entrance?.rotation.y)
    const picker=makePicker(view,g)
    const heading=l.camera.position.clone()
    let previousSpot:Spot|null=null
    let resized=true
    const observer=new ResizeObserver(()=>{if(el.clientWidth!==w||el.clientHeight!==h)resized=true})
    let last=0,rainDraw=0,voiceSample=0,refresh=true,lastView='',lit='',w=0,h=0
    let shadows=true,walking=false,settle=0
    let swap=false,pendingActors=false
    let firstPaint:(()=>void)|undefined
    const travel=walkingVisit(l,()=>{refresh=true},()=>!dead&&!lost&&!offer?.borrowed&&onFoot())
    let offer:ReturnType<typeof offerRenderer>|undefined
    const resume=()=>{
      if(dead||lost)return
      // A borrowed renderer has independent targets. The shop plate and
      // shadow map are still valid and can be presented immediately.
      l.render(false,false)
      last=performance.now()
    }
    observer.observe(el)
    const tick=(ms:number)=>{
      if(dead||lost)return
      raf=requestAnimationFrame(tick)
      const {speed,paused,ticket:o,view:v,explore:free}=current.current
      const active=onFoot()
      if(!free||document.hidden)travel.leave()
      else if(!active||offer?.borrowed||resized)travel.hide()
      if(offer?.borrowed||document.hidden)return
      const fast=active&&travel.ready
      if(fence){
        if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
          if(firstPaint||!fast||resized)return
        }else{
          gl.deleteSync(fence);fence=null
          if(firstPaint){
            firstPaint()
            firstPaint=undefined
            return
          }
          if(swap){travel.hide();swap=false}
        }
      }
      if(ms-last<(l.software?(fast?32:160):quality?1000/45:1000/24))return
      const dt=Math.min(.19,(ms-last)/1000);last=ms
      if(resized){
        conversation.restore()
        walking=false;settle=0
        w=el.clientWidth;h=el.clientHeight
        l.resize(w,h,l.software?.87:1)
        resized=false;refresh=true
        if(!free)lastView=''
        else {l.camera.fov=l.camera.aspect<1?79:65;l.camera.updateProjectionMatrix()}
      }
      const aside=!free&&v==='floor'&&!!o&&pickupSide(l.actors,o.customer)
      const newView=[v,!free&&!!o,aside,free,JSON.stringify(current.current.backFocus)].join()
      if(lastView!==newView){
        conversation.restore()
        aim(l,v,!free&&!!o,w,h)
        if(aside)l.camera.position.x+=pickupMark.x
        if(free){
          l.camera.position.y=1.615
          l.camera.fov=l.camera.aspect<1?79:65
          l.camera.updateProjectionMatrix()
          l.config.focus.value=2.45
          l.config.aperture.value=.54
        }
        focusBack(l,v,current.current.backFocus)
        lastView=newView;refresh=true
      }
      const bucket=g.weather+Math.floor(g.time/30)
      if(bucket!==lit){
        r.setSun()
        simpler?.update()
        travel.relight()
        lit=bucket;refresh=shadows=true
      }
      const speaker=current.current.speaker
      if(conversation.frame(speaker,w,h,free))refresh=true
      const moved=controls.step()
      if(moved){refresh=true;settle=ms+(fast?450:260)}
      if(!active)settle=0
      const quick=active&&(moved||ms<settle)
      if(r.syncDisplays()){travel.leave();refresh=shadows=true}
      if(active)travel.enter()
      r.sync(o)
      const moving=r.animate(dt,!paused,speed,speaker,refresh)||pendingActors
      if(entrance)sound.watchDoor(entrance.rotation.y,!paused&&speed<=2)
      // Pan around the actual view, including the angle used for a table
      // visit. No renderer or game state is retained by the audio system.
      if(refresh)sound.listen(v,l.camera.position,l.camera.getWorldDirection(heading))
      if(ms-voiceSample>=85&&sound.enabled&&sound.ambience&&sound.started){
        sound.actors(l.actors.children,quality&&!paused)
        voiceSample=ms
      }
      if(!speaker&&(free||previousSpot)){
        const currentSpot=free?picker(l.camera.position,l.camera.getWorldDirection(heading),l.actors.children):null
        if(currentSpot!==previousSpot){
          previousSpot=currentSpot
          current.current.onSpot(currentSpot)
        }
      }
      // The background pass keeps the WebGL targets intact and follows
      // the same camera, props, poses and picking, even while GL is busy.
      if(quick&&travel.step(w,h)){
        swap=false;refresh=true
        return
      }
      // Picking and actors continue while WebGL completes its last frame.
      // Remember a one-off change (e.g. a table cleared while paused)
      // even if the room is still and no later animation requests a draw.
      if(fence){pendingActors=moving;return}
      pendingActors=false
      if(quick!==walking){
        walking=quick
        l.resize(w,h,l.software?(quick?.53:.87):quick?.78:1)
        if(quick)l.config.quality.value=0
        refresh=true
      }
      const rain=!paused&&g.weather==='Rain'
      if(rain)l.config.weatherTime.value+=dt
      const drops=rain&&ms-rainDraw>(l.software?325:65)
      if(refresh||moving||drops){
        // On a CPU renderer presenting a long command queue can stall
        // the whole page. Keep the first frame in the existing targets
        // until a fence signals. This leaves the UI and audio responsive.
        const first=!el.classList.contains('shown')
        const defer=first&&l.software
        if(refresh||moving)l.render(refresh,shadows,quick&&l.software,!defer)
        else l.present()
        rainDraw=ms
        fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()
        // Keep the last moving frame until the full-resolution room
        // has finished. A new step in the meantime cancels this swap.
        swap=!!fence
        if(!swap)travel.hide()
        const reveal=()=>{
          if(defer)l.present()
          if(first)current.current.setUnavailable(false)
          el.classList.add('shown');el.dataset.view=v
          if(el.dataset.speaker!==conversation.speaker)el.dataset.speaker=conversation.speaker
          offer??=offerRenderer(l,resume)
        }
        if(defer&&fence)firstPaint=reveal
        else reveal()
        refresh=shadows=false
      }
    }
    cleanup=()=>{
      travel.leave()
      conversation.restore()
      current.current.onSpot(null)
      sound.listen()
      sound.watchDoor()
      offer?.withdraw()
      if(fence)gl.deleteSync(fence)
      observer.disconnect()
      controls.dispose()
    }
    raf=requestAnimationFrame(tick)
   }
   void world().catch(err=>{
     if(dead)return
     console.warn('Could not initialize world',err)
     current.current.setUnavailable(true)
   })
   return ()=>{
     dead=true
     el.removeEventListener('webglcontextlost',loss)
     el.removeEventListener('webglcontextrestored',retry)
     cancelAnimationFrame(raf);cleanup()
   }
 },[g,zone,stamp,quality,restore])
 const still=art(view==='floor'?g.decor.theme:view)
 return <div className={'viewport'+(explore?' exploring':'')} style={{backgroundImage:'url('+still+')'}}><canvas ref={canvas}/></div>
}
