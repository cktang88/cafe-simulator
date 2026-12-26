import {fast} from './fast'
import type {Game} from '../sim'
import type {Plan} from '../sim/renovation'
import {borrowRenderer,type RendererLease} from './rendererLease'
import {dispose} from './build'
import {Lens} from './lens'
import {fitOut,type LightingStudy} from './fitOut'
import {designView,type Angle} from './designViews'

export type Shot={plan:Plan;view:Angle;slot:number;zoom:number;lighting?:LightingStudy}
export type PreviewState='working'|'ready'|'unavailable'

export function preview(host:HTMLElement,g:Game,quality:boolean,initial:Shot,
  status:(s:PreviewState)=>void,select:(slot:number)=>void){
  const lease=borrowRenderer(host)
  const canvas=lease?.canvas??host.appendChild(document.createElement('canvas'))
  const release=()=>{if(lease)lease.release();else canvas.remove()}
  let lens:Lens|undefined
  try{
    lens=new Lens(canvas,quality,lease?.renderer)
    return mount(host,g,initial,status,select,lens,canvas,lease,release)
  }catch(error){
    try{
      if(lens){
        dispose(lens.scene)
        lens.dispose()
      }
    }finally{release()}
    throw error
  }
}

function mount(host:HTMLElement,g:Game,initial:Shot,
  status:(s:PreviewState)=>void,select:(slot:number)=>void,
  lens:Lens,canvas:HTMLCanvasElement,lease:RendererLease|null,release:()=>void){
  const scene=fitOut(lens,g)
  let simpler:ReturnType<typeof fast>|undefined
  let desired=initial
  let rendering=initial
  let dead=false,busy=false,needs=true,first=true
  let yaw=0,pitch=0
  let focus=0
  let timer=0,raf=0
  let gesture:{x:number;y:number;u:number;v:number;id:number}|undefined
  let announced:PreviewState='working'
  function report(s:PreviewState){
    if(!dead&&s!==announced){status(s);announced=s}
  }
  const gl=lens.renderer.getContext() as WebGL2RenderingContext
  let fence:WebGLSync|null=null
  function finished(){
    if(dead)return
    if(gl.isContextLost()){lost();return}
    if(fence){
      const state=gl.clientWaitSync(fence,0,0)
      if(state===gl.WAIT_FAILED){lost();return}
      if(state===gl.TIMEOUT_EXPIRED){
        raf=requestAnimationFrame(finished)
        return
      }
      gl.deleteSync(fence)
      fence=null
    }
    busy=false
    if(needs){
      schedule()
      return
    }
    first=false
    host.dataset.light=rendering.lighting??'morning'
    host.dataset.ready='true'
    report('ready')
  }
  async function draw(){
    if(dead||busy||!needs||!host.clientWidth||!host.clientHeight)return
    busy=true;needs=false
    rendering=desired
    const {plan,view,slot,zoom,lighting}=rendering
    try {
      const changed=await scene.apply(plan,lighting)
      if(dead)return
      if(lens.software&&!simpler)simpler=fast(lens.scene)
      if(changed||first)simpler?.update()
      if(desired.plan!==plan||desired.lighting!==lighting){
        busy=false
        needs=true
        schedule()
        return
      }
      const density=lens.software?(gesture?.53:.84):gesture?.79:1
      lens.resize(host.clientWidth,host.clientHeight,density)
      focus=designView(lens.camera,view,plan,slot,yaw,pitch,zoom)
      lens.config.focus.value=focus
      lens.config.aperture.value=1.04
      lens.render(true,changed||first)
      // Prevent a long queue of obsolete frames when a player scrubs a
      // control on integrated graphics or a CPU WebGL implementation.
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      gl.flush()
      raf=requestAnimationFrame(finished)
    }catch(error){
      if(dead)return
      console.error('Could not render this angle',error)
      lost()
    }
  }
  function schedule(delay=0){
    if(dead)return
    needs=true
    if(busy)return
    window.clearTimeout(timer)
    timer=window.setTimeout(()=>{if(!dead&&!busy)raf=requestAnimationFrame(()=>void draw())},delay)
  }
  function set(shot:Shot){
    if(dead)return
    const changed=desired.plan!==shot.plan||desired.lighting!==shot.lighting
    if(shot.view!==desired.view||shot.slot!==desired.slot){yaw=pitch=0}
    desired=shot
    if(changed||lens.software)report('working')
    schedule(changed?112:0)
  }
  function down(e:PointerEvent){
    if(e.button!==0||!e.isPrimary)return
    canvas.setPointerCapture(e.pointerId)
    gesture={x:e.clientX,y:e.clientY,u:yaw,v:pitch,id:e.pointerId}
  }
  function move(e:PointerEvent){
    if(gesture?.id!==e.pointerId)return
    const dx=gesture.x-e.clientX,dy=gesture.y-e.clientY
    if(Math.abs(dx)+Math.abs(dy)<4)return
    const free=desired.view==='piece'
    const span=free?Math.PI:desired.view==='street'?.65:.81
    yaw=Math.min(span,Math.max(-span,gesture.u+dx/host.clientWidth*(free?5:2.4)))
    pitch=Math.max(-.45,Math.min(free?1.02:.48,gesture.v-dy/host.clientHeight*1.4))
    schedule()
  }
  function up(e:PointerEvent){
    if(gesture?.id!==e.pointerId)return
    const tap=e.type==='pointerup'&&Math.abs(e.clientX-gesture.x)+Math.abs(e.clientY-gesture.y)<5
    gesture=undefined
    if(tap){
      const b=host.getBoundingClientRect()
      const slot=scene.pick((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height)
      if(slot>=0)select(slot)
    }else schedule()
  }
  const reset=()=>{yaw=pitch=0;schedule()}
  const observer=new ResizeObserver(()=>schedule())
  observer.observe(host)
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointermove',move)
  canvas.addEventListener('pointerup',up)
  canvas.addEventListener('pointercancel',up)
  canvas.addEventListener('dblclick',reset)
  schedule()
  const close=()=>{
    if(dead)return
    dead=true
    scene.close()
    delete host.dataset.ready
    lease?.signal.removeEventListener('abort',lost)
    canvas.removeEventListener('webglcontextlost',lost)
    canvas.removeEventListener('pointerdown',down)
    canvas.removeEventListener('pointermove',move)
    canvas.removeEventListener('pointerup',up)
    canvas.removeEventListener('pointercancel',up)
    canvas.removeEventListener('dblclick',reset)
    observer.disconnect()
    window.clearTimeout(timer)
    cancelAnimationFrame(raf)
    try{
      if(fence&&!gl.isContextLost())gl.deleteSync(fence)
      simpler?.dispose()
      dispose(lens.scene)
    }finally{
      try{lens.dispose()}finally{release()}
    }
  }
  function lost(){
    if(dead)return
    report('unavailable')
    close()
  }
  lease?.signal.addEventListener('abort',lost,{once:true})
  canvas.addEventListener('webglcontextlost',lost)
  return {set,close,reset}
}
