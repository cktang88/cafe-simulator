import * as T from 'three'
import {travelCup} from './brand'
import {dispose,shade} from './build'
import type {Brand} from '../sim'

// Same physical camera as the opening shot. The backdrop is a separate
// Three render from that camera, with the cup participating in shadows only.
// Only this small transparent viewport needs to change while typing a name.
export function displayCup(el:HTMLCanvasElement, initial:Brand) {
 const r=new T.WebGLRenderer({canvas:el,alpha:true,antialias:true,powerPreference:'low-power'})
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(32.8,.52,.008,2)
 camera.position.set(0,.123,.407);camera.lookAt(0,.0805,0)
 const cup=travelCup(initial)
 scene.add(cup.root)
 shade(scene,0,-.001,0,.116,.105,.78,.51)
 shade(scene,0,-.0001,0,.072,.075,.95,.75)
 const sun=new T.DirectionalLight(0xffeac4,6.12)
 sun.position.set(.948,.55,-.51)
 const fill=new T.DirectionalLight(0xffeddb,1.19)
 fill.position.set(.68,.31,.74)
 const rim=new T.DirectionalLight(0xffdbbb,.76)
 rim.position.set(-.55,.18,-.18)
 const toplight=new T.HemisphereLight(0xfff3ec,0xe4ad77,.81)
 scene.add(sun,fill,rim,toplight)
 r.toneMapping=T.ACESFilmicToneMapping
 r.toneMappingExposure=1.18
 let width=0,height=0,raf=0,disposed=false
 let target=0,start=0,angle=0,captured=false
 function render(){
   if(disposed||!el.clientHeight)return
   const w=el.clientWidth,h=el.clientHeight
   if(w!==width||h!==height){
    width=w;height=h
    const scale=Math.min(1.7,devicePixelRatio,1350/h)
    r.setSize(Math.round(w*scale),Math.round(h*scale),false)
    camera.aspect=w/h;camera.updateProjectionMatrix()
   }
   r.render(scene,camera)
   el.classList.add('shown')
 }
 const resize=new ResizeObserver(render)
 resize.observe(el)
 render()
 // Inspect the print by turning the cup. Spring back to make the chosen
 // emblem legible, then stop all frame work when the rotation has settled.
 function spin(){
   angle+=(target-angle)*.24
   const moving=Math.abs(target-angle)>.001
   if(!moving)angle=target
   cup.root.rotation.y=angle
   render()
   raf=moving?requestAnimationFrame(spin):0
 }
 const down=(e:PointerEvent)=>{
   if(e.button!==0)return
   start=e.clientX;captured=true
   el.setPointerCapture(e.pointerId)
 }
 const drag=(e:PointerEvent)=>{
   if(!captured)return
   if(Math.abs(e.clientX-start)>6)el.classList.add('turned')
   target=Math.max(-Math.PI,Math.min(Math.PI,(e.clientX-start)*5/width))
   if(!raf)raf=requestAnimationFrame(spin)
 }
 const release=()=>{captured=false;target=0;if(!raf)raf=requestAnimationFrame(spin)}
 // Hold a keyboard inspection angle until focus leaves the cup. This gives
 // the player time to inspect a curved name without holding down a key.
 const turn=(e:KeyboardEvent)=>{
   if(captured||e.altKey||e.ctrlKey||e.metaKey)return
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight'&&e.key!=='Home')return
   e.preventDefault()
   const step=e.key==='ArrowLeft'?-Math.PI/8:Math.PI/8
   target=e.key==='Home'?0:Math.max(-Math.PI,Math.min(Math.PI,target+step))
   el.classList.add('turned')
   if(!raf)raf=requestAnimationFrame(spin)
 }
 const reset=()=>{if(!captured&&target)release()}
 el.addEventListener('pointerdown',down)
 el.addEventListener('pointermove',drag)
 el.addEventListener('lostpointercapture',release)
 el.addEventListener('keydown',turn)
 el.addEventListener('blur',reset)
 return {
   print(b:Brand){cup.relabel(b);render()},
   dispose(){
    disposed=true;resize.disconnect();cancelAnimationFrame(raf)
    el.removeEventListener('pointerdown',down)
    el.removeEventListener('pointermove',drag)
    el.removeEventListener('lostpointercapture',release)
    el.removeEventListener('keydown',turn)
    el.removeEventListener('blur',reset)
    dispose(scene);r.dispose()
   }
 }
}
