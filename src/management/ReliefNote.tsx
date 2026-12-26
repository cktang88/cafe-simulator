import {useLayoutEffect,useRef,useState} from 'react'
import {Undo2} from 'lucide-react'
import {arrangeCover,projectedWages,reliefRequest,undoCover,type Employee,type Game} from '../sim'
import {coverLocked,steadyHours,trialShift} from '../sim/relief'
import {cash,Picker,timeLabel,useQuote,type PanelProps} from './common'
import {hoursForecast,overBudget} from './shiftPlan'
import './relief.css'

const first=(p:Employee)=>p.name.split(' ')[0]
const span=(a:number,b:number)=>timeLabel(a)+'–'+timeLabel(b)
const changeInPay=(delta:number)=>delta===0?'Same pay':delta>0?'+'+cash(delta):'−'+cash(-delta)

export function RotaLabel({game:g,person:p}:{game:Game;person:Employee}){
  const hours=steadyHours(g,p)
  const r=g.today.relief
  if(coverLocked(g,p.id)){
    const lead=g.staff.find(e=>e.id===r!.id)!
    const name=first(lead)
    const label=lead===p?'Short shift':trialShift(g,p.id)?'Paid trial for '+name:'Covering for '+name
    return <small className="rota-label">{label} · {span(p.startHour,p.endHour)}</small>
  }
  if(hours>5)return <small className="rota-label">“Thanks for the cover yesterday.” Steady pace for {hours}h.</small>
  if(hours<5&&p.endHour-p.startHour>hours)return <small className="rota-label">
    Long week · Tiring after {hours}h. A shift under 7½h resets it.
  </small>
  return null
}

type Props=Pick<PanelProps,'game'|'change'>
export function ReliefNote({game:g,change}:Props){
  const booked=g.today.relief
  const offer=reliefRequest(g)
  const pad=useRef<HTMLElement>(null)
  const [choice,set]=useState('owner')
  const prev=useRef(booked)
  useLayoutEffect(()=>{
    if(prev.current===booked)return
    prev.current=booked
    pad.current?.querySelector('button')?.focus({preventScroll:true})
    pad.current?.scrollIntoView({block:'nearest'})
  },[booked])
  const other=offer?.choices.find(c=>c.person.id===choice)
  const pick=other?.person.id??'owner'
  const accept=useQuote(offer?.confirm+pick,()=>{
    if(offer)change(()=>arrangeCover(g,pick,offer.confirm))
  })
  if(g.phase!=='planning')return null
  if(booked){
    const leader=g.staff.find(p=>p.id===booked.id)!
    const cover=booked.cover&&g.staff.find(p=>p.id===booked.cover!.id)
    const who=cover?(booked.cover?.trial?first(cover)+' on trial':first(cover)):'You'
    return <section className="cover-booked" ref={pad} role="status">
      {booked.keep?<strong>Usual shifts today</strong>:<span>
        <strong>{who} covering for {first(leader)} · {span(booked.start,booked.end)}</strong>
        <small>Back to the usual shifts tomorrow.</small>
      </span>}
      <button type="button" className="mg-link" onClick={()=>change(()=>undoCover(g))}>
        <Undo2 size={15}/>Undo
      </button>
    </section>
  }
  if(!offer)return null
  const {request:r,person,line,choices,savings}=offer
  const rows=hoursForecast(g).values.filter(row=>row.hour>=r.start&&row.hour<r.end)
  const visits=Math.round(rows.reduce((total,v)=>total+v.expected,0))
  const solo=rows.filter(v=>v.staff.length===1).length
  const delta=(other?.cost??0)-savings
  const over=overBudget(g,delta)
  const who=solo?'You solo'+(solo===rows.length?'':' for '+solo+'h'):'Your team'
  const options=[{id:'owner',name:who+' · '+changeInPay(-savings)},...choices.map(c=>({
    id:c.person.id,name:first(c.person)+(c.trial?' · trial':' · +'+c.extra+'h')+' · '+changeInPay(c.cost-savings),
  }))]
  return <section className="cover-request" ref={pad} aria-label="Shift request">
    <div className="cover-story">
      <img alt="" src={import.meta.env.BASE_URL+'people/staff-portrait'+g.staff.indexOf(person)+'.webp'}/>
      <div><strong>{person.name} · {span(r.start,r.end)} off</strong>
        <blockquote>“{line}”</blockquote>
        <small>About {visits} orders then. A short shift gives {first(person)} a fresher start tomorrow.</small>
      </div>
    </div>
    <div className="cover-actions">
      {choices.length>0&&<Picker name="Cover" value={pick} onChange={set} options={options}/>}
      <div aria-live="polite">
        <small>{other?(other.trial?'Trial '+cash(other.cost)+' · '+other.extra+'h':'New shift · '+span(other.from,other.to)):
          choices.length?'On the floor':'You cover · '+changeInPay(delta)} · {cash(projectedWages(g)+delta)} wages</small>
        {over>0&&<small className="mg-warn">{cash(over)} over budget</small>}
      </div>
      <div>
        <button type="button" className="mg-link" onClick={()=>change(()=>arrangeCover(g,'keep',offer.confirm))}>Keep shifts</button>
        <button type="button" className="mg-primary" data-purchase {...accept}>{other?.trial?'Book trial':'Cover today'}</button>
      </div>
    </div>
  </section>
}
