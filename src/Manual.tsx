import {useEffect,useRef,useState} from 'react'
import {Check,ChevronRight,FastForward,Target} from 'lucide-react'
import {type Game,type Order} from './sim'
import {preparation,techniqueScore} from './sim/preparation'
import {sound} from './audio'
import {ProductArt} from './Art'
import './manual.css'

type Props={g:Game,order:Order,quality:boolean,skip:()=>void,finish:(score:number)=>void}
export function Manual({g,order,quality,skip,finish}:Props){
 const products=order.items.map(item=>g.products.find(p=>p.id===item.productId)!)
 const p=products.find(p=>p.temp)??products[0]
 const steps=preparation(p,order)
 const [results,setResults]=useState<number[]>([])
 const [feedback,feedbackNow]=useState<number|null>(null)
 const cursor=useRef<HTMLDivElement>(null)
 const reading=useRef<HTMLOutputElement>(null)
 const value=useRef(0)
 const index=results.length
 const s=steps[index]
 const speed=quality?2100:3500
 const toPercent=(n:number)=>Math.min(100,Math.max(0,(n-s.min)/(s.max-s.min)*100))
 const left=toPercent(s.target-s.tolerance),right=toPercent(s.target+s.tolerance)
 const act=()=>{
  if(feedback!==null)return
  const accuracy=techniqueScore(s,value.current)
  feedbackNow(accuracy)
  if(p.temp)sound.effect(s.action==='brew'&&p.category==='coffee'?'shot':'pour',.3)
 }
 useEffect(()=>{
  let raf=0,previous=0,progress=0
  function paint(ms:number){
   if(!document.hidden){
    if(previous)progress+=Math.min(ms-previous,62)/speed
    const t=1-Math.abs((progress%2)-1)
    value.current=s.min+t*(s.max-s.min)
    if(cursor.current)cursor.current.style.transform='translateX('+t*100+'%)'
    if(reading.current)reading.current.textContent=(s.max<=12?value.current.toFixed(1):Math.round(value.current))+s.unit
   }
   previous=ms
   raf=requestAnimationFrame(paint)
  }
  if(feedback!==null){
    const timer=setTimeout(()=>{
      const next=[...results,feedback]
      if(next.length===steps.length)finish(next.reduce((sum,v)=>sum+v,0)/steps.length)
      else {setResults(next);feedbackNow(null)}
    },630)
    return ()=>clearTimeout(timer)
  }
  value.current=s.min
  raf=requestAnimationFrame(paint)
  const key=(e:KeyboardEvent)=>{
    if((e.code==='Space'||e.key==='Enter')&&!e.repeat&&!(e.target instanceof HTMLButtonElement&&e.target.classList.contains('auto-prep'))){
      e.preventDefault()
      act()
    }
  }
  window.addEventListener('keydown',key)
  return ()=>{cancelAnimationFrame(raf);window.removeEventListener('keydown',key)}
 },[index,feedback,speed])
 return <div className="hands" role="dialog" aria-label="Make by hand" aria-modal="true">
  <header className="hands-header">
   <div><span className="eyebrow">Order for {order.customer}</span><h2>{p.name}</h2></div>
   <button className="glass auto-prep" onClick={skip}><FastForward size={17}/>Use quick prep</button>
  </header>
  <div className="hands-stage"><ProductArt product={p} brand={g.brand} size={152}/></div>
  <section className="paper technique">
   <div className="prep-stages" aria-label={'Step '+(index+1)+' of '+steps.length}>
    {steps.map((v,i)=><span key={i} className={i===index?'current':i<index?'done':''}>{i<index?<Check size={14}/>:i+1} {v.action}</span>)}
   </div>
   <h2>{s.label}</h2><p>{s.hint}</p>
   <div className="technique-label"><span><Target size={16}/>Target {s.target} {s.unit}</span><output ref={reading}/></div>
   <div className="range-track">
     <div className="range-goal" style={{left:left+'%',width:right-left+'%'}}/>
     <div className="range-point" ref={cursor}/>
   </div>
   <button className="solid wide" disabled={feedback!==null} onClick={act}>
    {feedback===null?<>Tap in the green <ChevronRight size={20}/></>:feedback===1?'Perfect timing':Math.round(feedback*100)+'% accuracy'}
   </button>
   <small>{!p.temp?'Pack the full ticket':order.modifier||'Follow the house recipe'} · Time paused</small>
  </section>
 </div>
}
