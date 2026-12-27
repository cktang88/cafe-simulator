import {borrowRenderer} from './world/rendererLease'
import {useEffect,useRef,type RefObject} from 'react'
import type {Game,Order,Product} from './sim'
import type {Step} from './sim/preparation'
import type {Framing} from './world/prepViewport'

export interface PrepClock {time:number;progress:number;finish:number;measure:number;read?:(n:number,time:number)=>void}
interface Props {
  g:Game
  order:Pick<Order,'id'|'takeaway'|'modifier'>
  product:Product
  quality:boolean
  step:Step
  index:number
  opening:RefObject<HTMLDivElement|null>
  clock:RefObject<PrepClock>
  onReady:(index:number)=>void
  onError:()=>void
}

function framing(host:HTMLElement,opening:HTMLElement):Framing {
  const full=host.getBoundingClientRect()
  const box=opening.getBoundingClientRect()
  return {
    width:Math.max(1,full.width),height:Math.max(1,full.height),
    x:box.left-full.left,y:box.top-full.top,
    w:Math.max(100,box.width),h:Math.max(100,box.height),
  }
}

// The animation loop is deliberately separate from the timing control.
// A busy GPU can drop a frame without delaying a tap or the reading.
export function Manual3D(props:Props) {
  const host=useRef<HTMLDivElement>(null)
  const current=useRef(props)
  current.current=props
  useEffect(()=>{
    const target=host.current!,opening=props.opening.current!
    let closed=false,raf=0
    let cleanup=()=>{}
    const stop=()=>{
      if(closed)return
      closed=true
      cancelAnimationFrame(raf)
      cleanup()
    }
    const fail=(error?:unknown)=>{
      if(closed)return
      if(error)console.warn('Prep preview unavailable',error)
      stop()
      current.current.onError()
    }
    const start=async()=>{
      const [{prepViewport},{prepStep},{motion,clearShot},{mountDial}]=await Promise.all([
        import('./world/prepViewport'),
        import('./world/prepSteps'),import('./world/prepStage'),import('./world/prepDial'),
      ])
      if(closed)return
      const lease=borrowRenderer(target)
      const canvas=lease?.canvas??document.createElement('canvas')
      if(!lease){
        if(!canvas.getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true})){
          fail()
          return
        }
        target.appendChild(canvas)
      }
      const release=()=>{if(lease)lease.release();else canvas.remove()}
      cleanup=release
      const preview=prepViewport(canvas,props.quality,props.g.decor,lease?.renderer,props.g.equipment)
      const lost=()=>fail()
      lease?.signal.addEventListener('abort',lost,{once:true})
      canvas.addEventListener('webglcontextlost',lost)
      let display:ReturnType<typeof mountDial>|undefined
      let resize=true
      const observer=new ResizeObserver(()=>{resize=true})
      observer.observe(target)
      observer.observe(opening)
      cleanup=()=>{
        display?.remove()
        observer.disconnect()
        lease?.signal.removeEventListener('abort',lost)
        canvas.removeEventListener('webglcontextlost',lost)
        try{preview.dispose()}finally{release()}
      }
      let requested=-1,staged=-1,visible=-1,lastFrame=0,settled=false
      const prepare=async({product,order,g,index,step}:Props)=>{
        const setup=await prepStep({product,order,brand:g.brand,equipment:g.equipment,detail:props.quality&&!preview.software},step)
        if(closed||requested!==index){clearShot(setup);return}
        await preview.stage(setup)
        if(closed||requested!==index)return
        resize=true
        staged=index
      }
      function draw(ms:number) {
        if(closed||document.hidden)return
        const state=current.current
        const {index,step,quality}=state
        if(index!==requested){
          display?.remove()
          display=undefined
          requested=index
          settled=false
          void prepare(state).catch(fail)
          return
        }
        if(index!==staged)return
        const shown=visible===index
        const {time,progress,finish,measure}=state.clock.current
        const still=!quality
        const m=still?motion(1.14,.55,finish):motion(time,progress,finish)
        m.measure=measure
        if(resize){
          resize=false
          const screen=preview.frame(framing(target,opening),m)
          display?.remove()
          display=screen&&mountDial(target,screen.dial,screen.matrix,step.unit)
          state.clock.current.read=display?.read
          display?.read(shown?measure:step.min,time)
          return
        }
        if(!preview.ready())return
        if(!shown){
          visible=index
          state.onReady(index)
          return
        }
        if(settled||!quality&&finish<1)return
        const gap=preview.software?102:1000/32
        if(ms-lastFrame<gap&&finish<1)return
        if(preview.draw(m)){
          lastFrame=ms
          settled=finish>=1
        }
      }
      const loop=(ms:number)=>{
        if(closed)return
        try{draw(ms)}catch(error){fail(error);return}
        if(!closed)raf=requestAnimationFrame(loop)
      }
      raf=requestAnimationFrame(loop)
    }
    void start().catch(fail)
    return stop
  },[props.g,props.order.id,props.quality])
  return <div ref={host} className="manual-scene" aria-hidden="true"/>
}
