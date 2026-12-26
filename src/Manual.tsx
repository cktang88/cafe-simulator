import {useEffect,useMemo,useRef,useState} from 'react'
import {Check,FastForward,Pause,Target,X} from 'lucide-react'
import {money,type Game,type Order} from './sim'
import {preparation,techniqueScore} from './sim/preparation'
import {prepCue} from './audio'
import {prepCommand,prepReading} from './prepActions'
import {ProductArt} from './Art'
import {Manual3D,type PrepClock} from './Manual3D'
import './manual.css'

type PrepTicket=Pick<Order,'id'|'items'|'takeaway'|'modifier'|'customer'|'total'>
type Props={g:Game;order:PrepTicket;sample?:boolean;quality:boolean;skip:()=>void;finish:(score:number,readings:readonly number[])=>void}
const initial=():PrepClock=>({time:0,progress:0,finish:0,measure:0})

export function Manual({g,order,sample=false,quality,skip,finish}:Props){
  const products=order.items.map(item=>g.products.find(p=>p.id===item.productId)!)
  const p=products.find(p=>p.temp)??products[0]
  const cups=products.reduce((n,p,i)=>n+(p.temp?order.items[i].qty:0),0)
  const steps=useMemo(()=>preparation(p,order),[p,order])
  const [results,setResults]=useState<number[]>([])
  const [feedback,feedbackNow]=useState<number|null>(null)
  const readings=useRef<number[]>([])
  const [visible,setVisible]=useState(-1)
  const [fallback,noPreview]=useState(false)
  const opening=useRef<HTMLDivElement>(null)
  const cursor=useRef<HTMLDivElement>(null)
  const reading=useRef<HTMLOutputElement>(null)
  const clock=useRef(initial())
  const committed=useRef(false)
  const index=results.length
  const ready=visible===index
  const s=steps[index]
  const speed=quality?2100:3500
  const toPercent=(n:number)=>Math.min(100,Math.max(0,(n-s.min)/(s.max-s.min)*100))
  const left=toPercent(s.target-s.tolerance),right=toPercent(s.target+s.tolerance)
  const display=(n:number)=>prepReading(n,s.unit)
  const {kind,action}=prepCommand(p,order,s)
  const locked=!ready||feedback!==null
  const act=()=>{
    if(!ready||feedback!==null||committed.current)return
    committed.current=true
    readings.current[index]=clock.current.measure
    const accuracy=techniqueScore(s,clock.current.measure)
    feedbackNow(accuracy)
  }
  useEffect(()=>{
    if(locked)return
    let stop:undefined|(()=>void)
    const cue=()=>{
      stop?.()
      stop=document.hidden?undefined:prepCue(kind)
    }
    cue()
    document.addEventListener('visibilitychange',cue)
    return ()=>{document.removeEventListener('visibilitychange',cue);stop?.()}
  },[index,kind,locked])
  useEffect(()=>{
    if(!fallback)return
    let stale=false
    const show=()=>{if(!stale)setVisible(index)}
    const img=opening.current?.querySelector('img')
    if(img?.decode)void img.decode().then(show,show)
    else show()
    return ()=>{stale=true}
  },[fallback,index])
  useEffect(()=>{
    if(!ready)return
    let raf=0,previous=0,elapsed=0
    function paint(ms:number){
      if(!document.hidden){
        const delta=previous?Math.min(ms-previous,64):0
        elapsed+=delta
        const c=clock.current
        c.time+=delta/1000
        if(feedback!==null){
          c.finish=Math.min(1,elapsed/445)
          if(elapsed>=630){
            const next=[...results,feedback]
            clock.current=initial()
            if(next.length===steps.length)finish(next.reduce((sum,v)=>sum+v,0)/steps.length,readings.current)
            else {setResults(next);feedbackNow(null)}
            return
          }
        }else{
          c.progress=elapsed/speed
          const t=1-Math.abs((c.progress%2)-1)
          c.measure=s.min+t*(s.max-s.min)
          if(cursor.current)cursor.current.style.transform='translateX('+t*100+'%)'
          c.read?.(c.measure,c.time)
          if(reading.current)reading.current.textContent=display(c.measure)
        }
      }
      previous=ms
      raf=requestAnimationFrame(paint)
    }
    if(feedback===null){
      committed.current=false
      clock.current.measure=s.min
      if(reading.current)reading.current.textContent=display(s.min)
    }
    raf=requestAnimationFrame(paint)
    const key=(e:KeyboardEvent)=>{
      if((e.code==='Space'||e.key==='Enter')&&!e.repeat&&!(e.target instanceof HTMLButtonElement&&e.target.classList.contains('auto-prep'))){
        e.preventDefault()
        act()
      }
    }
    window.addEventListener('keydown',key)
    return ()=>{cancelAnimationFrame(raf);window.removeEventListener('keydown',key)}
  },[index,feedback,speed,ready])

  return <div className={'hands'+(ready?'':' loading')+(quality?'':' reduced')} role={sample?'group':'dialog'} aria-label="Make by hand" aria-modal={sample?undefined:true}>
    {!fallback&&<Manual3D g={g} order={order} product={p} quality={quality} index={index} step={s}
      clock={clock} opening={opening} onReady={setVisible} onError={()=>noPreview(true)}/>}
    <header className="hands-header">
      <div className="prep-ticket">
        <span className="eyebrow">{order.customer} <i/> {cups>1&&order.modifier?order.modifier:money(order.total)}</span>
        <h2>{p.name}</h2>
      </div>
      <ol className="prep-stages" aria-label={'Step '+(index+1)+' of '+steps.length}>
        {steps.map((v,i)=><li key={i} className={i===index?'current':i<index?'done':''} aria-current={i===index?'step':undefined}>
          <b>{i<index?<Check size={13}/>:i+1}</b>{prepCommand(p,order,v).stage}
        </li>)}
      </ol>
      <button className="auto-prep" onClick={skip}>
        {sample?<><X size={16}/><span>End test</span></>:<><FastForward size={16}/><span>Use quick prep</span></>}
      </button>
    </header>
    <div className="hands-stage" ref={opening}>
      {fallback&&<ProductArt product={p} brand={g.brand} size={144}/>}
      {!ready&&<span className="prep-loading" role="status"><i/>Setting up</span>}
    </div>
    <section className="technique" aria-busy={!ready}>
      <div className="technique-copy">
        <span className="prep-step">Step {index+1} of {steps.length}</span>
        <h2>{s.label}</h2>
        <p>{s.hint}</p>
      </div>
      <div className="prep-operation">
        <button type="button" className="prep-gauge" key={index} disabled={locked} onClick={act}
          aria-label={action+' in the green zone at '+display(s.target)}>
          <span className="technique-label"><span><Target size={17}/>Target {display(s.target)}</span><output ref={reading} aria-live="off">{display(s.min)}</output></span>
          <span className="range-track">
            <span className="range-goal" style={{left:left+'%',width:right-left+'%'}}/>
            <span className="range-point" ref={cursor}/>
          </span>
        </button>
        <button type="button" className="engraved prep-action" disabled={locked} onClick={act} aria-keyshortcuts="Space Enter">
          {feedback===null?<><span>{action}<span className="timing-hint">Tap in the green</span></span><kbd>Space</kbd></>:feedback===1?<><Check size={18}/>Perfect timing</>:Math.round(feedback*100)+'% accuracy'}
        </button>
      </div>
      <small><Pause size={12} fill="currentColor"/>Time paused <i/>{sample?'Test cup':cups>1?'1 by hand, '+(cups-1)+' automatic':[order.takeaway?'To go':'Dine in',order.modifier].filter(Boolean).join(' · ')}</small>
    </section>
  </div>
}
