import {payroll} from '../sim/payroll'
import {RotaLabel} from './ReliefNote'
import {LivePractice,ShiftNote} from './Coaching'
import {ArrowRight,Clock3} from 'lucide-react'
import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {extendShift,formatTime,type Game} from '../sim'
import {cash,LinkButton,timeLabel,useQuote,type PanelProps} from './common'
import {liveShift} from './liveShift'
import {budgetLeft} from './shiftPlan'
import './liveCrew.css'

type Assignment=ReturnType<typeof liveShift>['assignments'][number]
const job={barista:'Barista',cashier:'Cashier','all-rounder':'All-rounder'}

export function Relief({game,change,assignment,children}:{game:Game,change:PanelProps['change'],assignment:Assignment,children?:ReactNode}){
  const button=useRef<HTMLButtonElement>(null)
  const terms=useRef<HTMLDivElement>(null)
  const [review,ask]=useState('')
  const {quote,person}=assignment
  useLayoutEffect(()=>{
    // Native autofocus centers the button alone, hiding the quoted pay on
    // short screens. Keep the amount and the decision in view together.
    if(terms.current){
      terms.current.querySelector('button')?.focus({preventScroll:true})
      terms.current.scrollIntoView({block:'nearest'})
    }
  },[review])
  const accept=useQuote(quote?.confirmation??'',()=>{
    if(quote)change(()=>extendShift(game,person.id,quote.confirmation))
  })
  if(!quote)return null
  const first=person.name.split(' ')[0]
  const when=timeLabel(quote.until)
  return review!==quote.confirmation?
    <button ref={button} className="extra-hour" onClick={()=>ask(quote.confirmation)}>
      <Clock3 size={16}/>Ask {first} to stay 1h · +{cash(quote.cost)}
    </button>:
    <div className="extra-terms" ref={terms} role="group" aria-label={'Extra hour for '+first}>
      <strong>{first} until {when} · +{cash(quote.cost)} at close</strong>
      {children}
      <p>Wages today {cash(quote.wages)}. Usual finish tomorrow.</p>
      {quote.overBudget>0&&<p className="mg-warn">{cash(quote.overBudget)} over budget.</p>}
      {quote.cashGap>0&&<p className="mg-warn">Need {cash(quote.cashGap)} in sales to cover bills.</p>}
      <div className="mg-row">
        <button className="mg-button" onClick={()=>{
          ask('')
          requestAnimationFrame(()=>{
            button.current?.focus({preventScroll:true})
            button.current?.scrollIntoView({block:'nearest'})
          })
        }}>Cancel</button>
        <button className="mg-primary" data-purchase {...accept}>Add hour · {cash(quote.cost)}</button>
      </div>
    </div>
}

function Workmate({assignment:a,game:g,change,go}:{assignment:Assignment}&Pick<PanelProps,'game'|'change'|'go'>){
  const {person:p,order,next}=a
  const running=a.duty||order
  const state=a.sick?'Home sick':order?.checkoutAt!==undefined?'Checking out '+order.customer:order?(order.remedy?'Remaking for ':'Serving ')+order.customer:
    next?'Next up · '+next.customer:a.duty?'Free for the next ticket':a.upcoming?a.relief?'Arrives '+formatTime(a.starting):'Starts '+timeLabel(p.startHour):'Off duty'
  const tips=g.today.staffTips?.[p.id]
  const assists=g.today.checkouts?.[p.id]
  const count=assists?a.count+' served · '+assists+' at till':g.today.byEmployee?(a.count+' served today'):(p.served+' career orders')
  const history=tips?count+' · '+cash(tips)+'\u00a0tips':count
  const clock=a.overtime?'In overtime':running?(p.extended?'Extended to ':'Until ')+timeLabel(a.ending/60):
    a.upcoming?'Until '+timeLabel(a.ending/60):history
  const selected=order??next
  const contents=<>
    <img alt="" src={import.meta.env.BASE_URL+'people/staff-portrait'+g.staff.indexOf(p)+'.webp'}/>
    <span>
      <strong>{p.name}</strong>
      <small>{a.relief?'Cover · ':''}{job[p.role]}{running?' · '+history:''}</small>
    </span>
    <span><b>{state}</b><small>{clock}</small></span>
    {selected&&<ArrowRight size={15}/>}
  </>
  return <article aria-label={p.name} className="live-workmate">
    {selected?<button className="watch-ticket" onClick={()=>go('visit:ticket/'+selected.id)}
      aria-label={'View '+selected.customer+' with '+p.name}>{contents}</button>:<div className="watch-ticket">{contents}</div>}
    {a.sick?<small>Left at {formatTime(a.ending)} with full shift pay.</small>:
      a.relief?<small>{cash(a.relief.paid)} cover paid · {formatTime(a.starting)}–{formatTime(a.ending)}</small>:
      <RotaLabel game={g} person={p}/>}
    {a.slowed&&<small>{p.name.split(' ')[0]} is slowing down late in the shift.</small>}
    <LivePractice game={g} person={p}/>
    <ShiftNote game={g} person={p}/>
    <Relief game={g} change={change} assignment={a}/>
  </article>
}

export function CounterLink({shift,go}:{shift:ReturnType<typeof liveShift>,go:PanelProps['go']}){
  const {ticket,held,remaining}=shift
  const heading=ticket?.status==='ready'?ticket.missedCall?'Call again':ticket.concern&&!ticket.remedy?'Check':'Serve':ticket?.status==='making'?'In prep':ticket===held?'Yours':'Help'
  return ticket?<button className="mg-primary" onClick={()=>go('visit:ticket/'+ticket.id)}>
    <span>{heading} · {ticket.customer}
      {ticket.status==='waiting'&&remaining<=3&&<small>About to leave</small>}
    </span><ArrowRight size={17}/>
  </button>:<LinkButton onClick={()=>go('')}>Back to café</LinkButton>
}

type LiveProps=Pick<PanelProps,'game'|'change'|'go'>&{roles:ReactNode,coverage:ReactNode}
export function LiveCrew({game:g,change,go,roles,coverage}:LiveProps){
  const shift=liveShift(g)
  const {working,waiting,assignments}=shift
  const running=working.length
  const remainingBudget=budgetLeft(g)
  const {wages,premium}=payroll(g)
  const team=running?running+' on duty':assignments.some(a=>a.overtime)?'Finishing up':
    assignments.length?'No crew on duty':'Working solo'
  return <div className="team-book live-crew">
    <div className="live-counter">
      <div aria-live="polite">
        <h3>{waiting.length?waiting.length+' waiting':'No one waiting'}</h3>
        <span>{formatTime(g.time)} · {team}</span>
      </div>
      <CounterLink shift={shift} go={go}/>
    </div>
    {assignments.length?<div className="live-spread">
      {roles}
      <section className="live-list" aria-label="Today’s crew">
        {assignments.map(a=><Workmate key={a.person.id} assignment={a} game={g} change={change} go={go}/>)}
      </section>
      <section className="live-cost">
        {coverage}
        <div className="mg-between">
          <strong>{cash(wages+g.today.wages)} wages</strong>
          <LinkButton onClick={()=>go('finance')}>{remainingBudget!==null&&remainingBudget<0?
            cash(-remainingBudget)+' over budget':'Review bills'}</LinkButton>
        </div>
        {premium>0&&<small>Includes {cash(premium)} weekly overtime</small>}
        <p className="mg-copy">{g.phase==='closing'?'Staff are paid through the final call.':
          'Plan shifts before opening. Offer one extra hour in the final hour of a shift, up to 10h total.'}</p>
      </section>
    </div>:<div className="solo-crew">
      <p>{g.staff.some(p=>p.hired)?'The team is off today. Adjust working days before opening tomorrow.':
        'Hire before opening tomorrow. You can ask for help just during the rush.'}</p>
      <LinkButton onClick={()=>go('hours')}>Check busy hours</LinkButton>
    </div>}
  </div>
}
