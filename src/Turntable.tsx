import {useEffect,useRef,useState} from 'react'
import {Rotate3D} from 'lucide-react'
import type {Brand,ProductDesign} from './sim'
import type {studio} from './world/studio'

interface Props {
 design:ProductDesign
 brand:Brand
 signature:string
 onPreview?:(src:string)=>void
}

export function Turntable({design,brand,signature,onPreview}:Props) {
 const canvas=useRef<HTMLCanvasElement>(null)
 const controller=useRef<ReturnType<typeof studio>|null>(null)
 const latest=useRef({design,brand,signature,onPreview})
 latest.current={design,brand,signature,onPreview}
 const [shown,set]=useState('')
 const [bad,fail]=useState(false)
 const last=useRef<{x:number,y:number}|null>(null)
 const redraw=useRef<()=>void>(()=>{})
 useEffect(()=>{
   let dead=false,timer=0
   void import('./world/studio').then(({studio})=>{
    if(dead)return
    const el=canvas.current!
    const s=controller.current=studio(el)
    async function draw(){
      if(dead)return
      const {signature,design,brand,onPreview}=latest.current
      try{
       if(!await s.display(design,brand)||dead||signature!==latest.current.signature)return
       set(signature)
       if(onPreview){
        el.toBlob(blob=>{
         if(!blob||dead||signature!==latest.current.signature)return
         const reader=new FileReader()
         reader.onload=()=>{if(!dead&&signature===latest.current.signature)onPreview(String(reader.result))}
         reader.readAsDataURL(blob)
        },'image/webp',.86)
       }
      }catch{if(!dead)fail(true)}
    }
    redraw.current=()=>{
      clearTimeout(timer)
      timer=window.setTimeout(draw,120)
    }
    void draw()
   }).catch(()=>{if(!dead)fail(true)})
   return ()=>{
    dead=true
    clearTimeout(timer)
    controller.current?.dispose()
    controller.current=null
   }
 },[])
 useEffect(()=>redraw.current(),[signature])
 if(bad)return null
 return <span className={'turntable'+(signature===shown?' loaded':'')}>
 <canvas ref={canvas} tabIndex={0} aria-label={'3D preview of '+design.name+'. Drag to rotate or use the arrow keys.'} title="Drag to rotate"
  onPointerDown={e=>{last.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}}
  onPointerMove={e=>{
   if(!last.current)return
   const ratio=3/e.currentTarget.clientWidth
   controller.current?.turn((last.current.x-e.clientX)*ratio,(e.clientY-last.current.y)*ratio)
   last.current={x:e.clientX,y:e.clientY}
  }}
  onLostPointerCapture={()=>{last.current=null}}
  onKeyDown={e=>{
   if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return
   e.preventDefault()
   controller.current?.turn(e.key==='ArrowLeft'?.3:e.key==='ArrowRight'?-.3:0,e.key==='ArrowUp'?.15:e.key==='ArrowDown'?-.15:0)
  }}/>
  <Rotate3D aria-hidden size={17}/>
 </span>
}
