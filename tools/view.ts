import {ready} from '../src/world/readiness'
import {designView,angles,type Angle} from '../src/world/designViews'
import {currentPlan} from '../src/sim/renovation'
import {collections} from '../src/sim/design'
import {Lens} from '../src/world/lens'
import {intro} from '../src/world/intro'
import {fresh} from '../src/state'
import {openDay} from '../src/sim'
import {room,aim,type View} from '../src/world/room'
import * as T from 'three'
const [mode,angle,slot]=location.search.slice(1).split('-')
async function inspect(){
 const g=fresh(2026).game
 const lens=new Lens(document.body.appendChild(document.createElement('canvas')),true)
 if(new URLSearchParams(location.hash.slice(1)).has("native"))lens.resize(innerWidth,innerHeight,Math.max(1,Math.sqrt(innerWidth*innerHeight/900000)))
 lens.renderer.domElement.style.cssText='display:block;width:100vw;height:100dvh'
 const start=performance.now()
 const loaded=new Promise<void>(resolve=>{T.DefaultLoadingManager.onLoad=()=>resolve()})
 if(mode==='intro'||mode==='countertop')await intro(lens,g.brand,mode==='countertop',mode==='intro')
 else{
   const service=mode==='service'
   const view=['bar','tea','stock','kitchen'].includes(mode)?mode as View:'floor'
   if(['fern','walnut'].includes(mode))g.decor.theme=mode
   if(mode in collections)g.decor.design=collections[mode as keyof typeof collections].design
   if((view==='bar'||view==='tea')&&['1','2','3'].includes(angle)){
     const machine=g.equipment[view==='bar'?'espresso':'prep']
     machine.level=Number(angle)-1
     if(slot==='service')machine.condition=28
   }
   if(service)openDay(g)
   const r=await room(lens,g,view)
   aim(lens,view,service)
   if(angle in angles)lens.config.focus.value=designView(lens.camera,angle as Angle,currentPlan(g.decor),+slot||0)
   if(service){r.sync(g.orders[0]);await new Promise(r=>setTimeout(r,1100));r.animate(.3,false)}
 }
 await loaded
 await ready()
 await new Promise(r=>setTimeout(r,300))
 console.log('Built in',performance.now()-start)
 if(location.hash==='#levels'){
   ;(window as any).compareLevels=()=>{
     const c=new T.PerspectiveCamera()
     c.zoom=100
     const list=lens.detail.splice(0)
     for(const update of list)update(c)
     lens.render()
     return list.length
   }
 }
 lens.render()
 console.log('Rendered in',performance.now()-start)
 ;(window as any).rendered=true
}
inspect()
