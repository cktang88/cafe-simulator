import {useRef,useEffect,useState,useMemo} from 'react'
import {MoveHorizontal} from 'lucide-react'
import {sound} from './audio'
import {firstPortrait} from './sim/game'
import {background,roomSignature,type Properties as WorldProps} from './world/drawing/client'
import {art,Logo} from './Art'
import type {Brand} from './sim'
import type {venue} from './world/venue'
import {offerRenderer} from './world/rendererLease'
type Venue=ReturnType<typeof venue>

// Some browsers still expose worker WebGL when the document has disabled
// it. Respect the document setting for the entire game, including walking
// and the by-hand bench. Reuse the opening cup result on a new lease.
let pageGL:boolean|undefined
function graphicsEnabled(){
 if(pageGL!==undefined)return pageGL
 const probe=document.createElement('canvas')
 probe.width=probe.height=1
 const gl=probe.getContext('webgl2',{powerPreference:'high-performance'})
 gl?.getExtension('WEBGL_lose_context')?.loseContext()
 return pageGL=!!gl
}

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
    const gl=el.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
    if(!gl){fail(true);return}
    pageGL=true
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
function stillFor({view,g}:WorldProps){
 if(view==='floor')return art(g.decor.theme)
 const level=view==='bar'?g.equipment.espresso.level:view==='tea'?g.equipment.prep.level:0
 return art(level?view+'-'+(level+1):view)
}

// A canvas transferred to a worker cannot acquire another GL context.
// Remount a fresh canvas for quality changes or a fallback on context loss.
export function World(props:WorldProps){
 const [inline,local]=useState(()=>typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||
   !HTMLCanvasElement.prototype.transferControlToOffscreen||
   new URLSearchParams(location.search).get('renderer')==='local')
 const [enabled]=useState(graphicsEnabled)
 const {setUnavailable,g}=props
 const morningGuest=useMemo(()=>enabled?firstPortrait(g):undefined,
   [enabled,g,g.phase,g.day,g.seed,g.openHour,g.closeHour,g.preorder])
 useEffect(()=>{if(!enabled)setUnavailable(true)},[enabled,setUnavailable])
 if(!enabled){
   const still=stillFor(props)
   return <div className="viewport" style={{backgroundImage:'url('+still+')'}}/>
 }
 return inline?<LocalWorld {...props} morningGuest={morningGuest}/>:<RemoteWorld key={String(props.quality)} {...props} morningGuest={morningGuest} fallback={()=>local(true)}/>
}

function RemoteWorld(props:WorldProps & {fallback:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const render=useRef<ReturnType<typeof background>|undefined>(undefined)
 const current=useRef(props);current.current=props
 useEffect(()=>{
   const fail=(error:unknown)=>{
     if(import.meta.env.DEV)console.warn('Using page renderer',error)
     current.current.fallback()
   }
   try{
     render.current=background(canvas.current!,()=>current.current,fail)
   }catch(error){fail(error)}
   return ()=>{render.current?.close();render.current=undefined}
 },[props.g])
 useEffect(()=>render.current?.update())
 const still=stillFor(props)
 return <div className={'viewport'+(props.explore?' exploring':'')} style={{backgroundImage:'url('+still+')'}}>
   <canvas ref={canvas} data-renderer="worker"/>
 </div>
}

function LocalWorld(props:WorldProps){
 const {g,view,explore,quality}=props
 const [restore,rebuild]=useState(0)
 const canvas=useRef<HTMLCanvasElement>(null)
 const current=useRef(props);current.current=props
 const owner=useRef<Promise<Venue|null>|null>(null)
 const zone=view==='stock'||view==='kitchen'?view:'shop'
 const stamp=roomSignature(props)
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
   let dead=false
   let cleanup=()=>{}
   const el=canvas.current!
   el.classList.remove('shown')
   delete el.dataset.speaker
   let lost=false
   const loss=(event:Event)=>{
     event.preventDefault()
     lost=true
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
    const [home,{drive},{walk}]=await Promise.all([owner.current,import('./world/drawing/drive'),import('./world/walk')])
    if(!home||dead||lost)return
    const {lens:l}=home
    if(l.renderer.getContext().isContextLost())return
    const room=await home.visit(view,stamp)
    if(dead||lost)return
    let offer:ReturnType<typeof offerRenderer>|undefined
    const display=drive(l,g,view,room,{
      frame:()=>current.current,hidden:()=>document.hidden,blocked:()=>!!el.closest('[inert]'),
      width:()=>el.clientWidth,height:()=>el.clientHeight,dpr:()=>devicePixelRatio,
      reduced:()=>matchMedia('(prefers-reduced-motion: reduce)').matches,
      controls:(l,v,boxes,active)=>walk(el,l.camera,v,boxes,active),
      sound,spot:target=>current.current.onSpot(target),borrowed:()=>!!offer?.borrowed,
      reveal(v,speaker,bay,_id,guest,station,receipt,pickedUp){
        if(pickedUp)current.current.onPickup?.(pickedUp)
        if(guest)current.current.onGuest?.(guest)
        if(!el.classList.contains('shown'))current.current.setUnavailable(false)
        el.classList.add('shown');el.dataset.view=v;el.dataset.bay=bay;el.dataset.station=station
        if(el.dataset.speaker!==speaker)el.dataset.speaker=speaker
        if(el.dataset.receipt!==receipt)el.dataset.receipt=receipt
        offer??=offerRenderer(l,display.resume)
      },
      failure(err){
        console.warn('Could not present room',err)
        current.current.setUnavailable(true)
      },
    })
    cleanup=()=>{display.dispose();offer?.withdraw()}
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
     cleanup()
   }
 },[g,zone,stamp,quality,restore])
 const still=stillFor(props)
 return <div className={'viewport'+(explore?' exploring':'')} style={{backgroundImage:'url('+still+')'}}><canvas ref={canvas} data-renderer="local"/></div>
}
