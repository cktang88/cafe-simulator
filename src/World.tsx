import {useRef,useEffect,useState} from 'react'
import {ChevronDown,ChevronLeft,ChevronRight,ChevronUp, X} from 'lucide-react'
import {art,Logo} from './Art'
import {focusBack,type BackFocus} from './world/backView'
import type {Game,Order,Brand} from './sim'
import type {View} from './world/room'
import type {Lens} from './world/lens'
import {offerRenderer} from './world/rendererLease'

function release(lens:Lens){
 lens.dispose()
 void import('./world/build').then(({dispose})=>dispose(lens.scene))
}

export function CupPreview({brand}:{brand:Brand}){
 const canvas=useRef<HTMLCanvasElement>(null)
 const latest=useRef(brand);latest.current=brand
 const redraw=useRef<()=>void>(()=>{})
 const [failed,fail]=useState(false)
 useEffect(()=>{
  let dead=false,timeout=0
  let dispose=()=>{}
  const el=canvas.current!
  void import('./world/displayCup').then(({displayCup})=>{
    if(dead)return
    const preview=displayCup(el,latest.current)
    dispose=preview.dispose
    redraw.current=()=>{clearTimeout(timeout);timeout=window.setTimeout(()=>preview.print(latest.current),42)}
    void document.fonts.ready.then(()=>{if(!dead)redraw.current()})
  }).catch(()=>{if(!dead)fail(true)})
  return ()=>{dead=true;dispose();clearTimeout(timeout)}
 },[])
 useEffect(()=>redraw.current(),[brand])
 return <div className={'hero-world'+(failed?' no-gl':'')}>
   <div className="countertop" style={{backgroundImage:'url('+art(failed?'intro':'countertop')+')'}}>
     {failed&&<div className="fallback-stamp"><Logo brand={brand} size={200} paper="#fff6e8"/></div>}
   </div>
   <canvas ref={canvas} title={failed?undefined:"Drag to turn the cup"} aria-label="Your café on a 3D cup"/>
   {failed&&<small>Enable WebGL 2 for a live cup preview</small>}
 </div>
}
interface WorldProps {backFocus:BackFocus|null,setUnavailable:(v:boolean)=>void,g:Game,view:View,ticket?:Order,explore:boolean,paused:boolean,quality:boolean}
export function World(props:WorldProps){
 const {g,view,explore,quality}=props
 const [restore,rebuild]=useState(0)
 const canvas=useRef<HTMLCanvasElement>(null)
 const current=useRef(props);current.current=props
 const signature=[view==='stock'||view==='kitchen'?view:'shop',JSON.stringify(g.decor),g.openHour,g.closeHour,JSON.stringify(g.brand),JSON.stringify(g.products.filter(p=>p.enabled).map(p=>[p.id,p.base,p.name,p.price,p.special,p.color,p.topping,p.flavor,p.temp,p.milk,p.decaf]))].join('|')
 useEffect(()=>{
   let dead=false,raf=0,lens:Lens|undefined
   let cleanup=()=>{}
   const el=canvas.current!
   el.classList.remove('shown')
   let lost=false
   const loss=(event:Event)=>{
     event.preventDefault()
     lost=true
     cancelAnimationFrame(raf)
     el.classList.remove('shown')
     current.current.setUnavailable(true)
     cleanup()
     cleanup=()=>{}
   }
   const retry=()=>{if(!dead)rebuild(n=>n+1)}
   el.addEventListener('webglcontextlost',loss)
   el.addEventListener('webglcontextrestored',retry)
   const world=async()=>{
    const [{Lens},{room,aim},{walk},{ready},{fast}]=await Promise.all([import('./world/lens'),import('./world/room'),import('./world/walk'),import('./world/readiness'),import('./world/fast')])
    if(dead)return
    const l=lens=new Lens(el,quality)
    const r=await room(l,g,current.current.view,l.software)
    await ready()
    if(dead||lost){r.dispose();void import('./world/build').then(({dispose})=>dispose(l.scene));return}
    const simpler=l.software?fast(l.scene):null
    const gl=l.renderer.getContext() as WebGL2RenderingContext
    let fence:WebGLSync|null=null
    const controls=walk(el,l.camera,current.current.view,r.colliders,()=>current.current.explore&&!current.current.paused)
    let resized=true
    const observer=new ResizeObserver(()=>{if(el.clientWidth!==w||el.clientHeight!==h)resized=true})
    let last=0,refresh=true,lastView='',lit=-1,w=0,h=0
    let shadows=true
    let offer:ReturnType<typeof offerRenderer>|undefined
    const resume=()=>{
      if(dead)return
      // A borrowed renderer has independent targets. The shop plate and
      // shadow map are still valid and can be presented immediately.
      l.render(false,false)
      last=performance.now()
    }
    observer.observe(el)
    const tick=(ms:number)=>{
      if(dead||lost)return
      raf=requestAnimationFrame(tick)
      if(offer?.borrowed)return
      if(fence){
        if(gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)return
        gl.deleteSync(fence);fence=null
      }
      const {paused,ticket:o,view:v,explore:free}=current.current
      if(document.hidden||ms-last<(l.software?160:quality?1000/45:1000/24))return
      const dt=Math.min(.19,(ms-last)/1000);last=ms
      if(resized){
        w=el.clientWidth;h=el.clientHeight
        l.resize(w,h,l.software?.87:1)
        resized=false;lastView=''
      }
      const newView=[v,!!o,free,JSON.stringify(current.current.backFocus)].join()
      if(lastView!==newView){
        aim(l,v,!!o)
        focusBack(l,v,current.current.backFocus)
        lastView=newView;refresh=true
      }
      const bucket=Math.floor(g.time/30)
      if(bucket!==lit){
        r.setSun()
        simpler?.update()
        lit=bucket;refresh=shadows=true
      }
      if(controls.step(dt))refresh=true
      if(r.syncDisplays())refresh=shadows=true
      r.sync(o)
      const moving=r.animate(dt,!paused)
      if(refresh||moving){
        l.render(refresh,shadows)
        if(l.software){fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush()}
        if(!el.classList.contains('shown'))current.current.setUnavailable(false)
        el.classList.add('shown');el.dataset.view=v
        offer??=offerRenderer(l,resume)
        refresh=shadows=false
      }
    }
    cleanup=()=>{
      offer?.withdraw()
      if(fence)gl.deleteSync(fence)
      simpler?.dispose()
      observer.disconnect()
      r.dispose()
      controls.dispose()
    }
    raf=requestAnimationFrame(tick)
   }
   void world().catch(err=>{
     if(dead)return
     console.warn('Could not initialize world',err)
     current.current.setUnavailable(true)
     if(lens){release(lens);lens=undefined}
   })
   return ()=>{
     dead=true
     el.removeEventListener('webglcontextlost',loss)
     el.removeEventListener('webglcontextrestored',retry)
     cancelAnimationFrame(raf);cleanup();if(lens)release(lens)
   }
 },[g,signature,quality,restore])
 const still=art(view==='floor'?g.decor.theme:view)
 return <div className={'viewport'+(explore?' exploring':'')} style={{backgroundImage:'url('+still+')'}}><canvas ref={canvas}/></div>
}
export function WalkPad({close}:{close:()=>void}){
 const key=(key:string,held:boolean)=>window.dispatchEvent(new CustomEvent('walk-key',{detail:{key,held}}))
 return <div className="walk-controls">
 <div className="walk-hint glass">Drag to look · WASD to walk<button className="round" onClick={close} aria-label="Exit walk mode"><X size={18}/></button></div>
 <div className="walk-pad">{([['W',ChevronUp],['A',ChevronLeft],['S',ChevronDown],['D',ChevronRight]] as const).map(([code,Icon])=><button className="glass" key={code} aria-label={'Walk '+code} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);key('Key'+code,true)}} onLostPointerCapture={()=>key('Key'+code,false)}><Icon/></button>)}</div>
 </div>
}
