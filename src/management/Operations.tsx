import {phoneStatus} from '../sim/phone'
import {carryHours,slowFrom} from '../sim/ownerShift'
import {utilities,utilityRate} from '../sim/openCosts'
import {shiftWage,weeklyWage} from '../sim/payroll'
import {stockAdvice} from '../sim/parAdvice'
import {WorkingWeek} from './WorkingWeek'
import {onRota,resting} from '../sim/week'
import {Introduction} from './Introduction'
import {shiftEnd} from '../sim/callOut'
import {ReliefNote,RotaLabel} from './ReliefNote'
import {coverLocked,trialShift} from '../sim/relief'
import {Application,Coaching,ShiftNote} from './Coaching'
import {guestPhoto} from '../guestPhoto'
import {
  Check, ChevronLeft, ChevronRight, Undo2, GraduationCap,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  campaigns, fire, formatTime, launchCampaign, MAX_HOUR, MAX_STAFF, MIN_HOUR, onDuty,
  projectedWages, schedule, setHours, setOwnerFocus, teamTips, train, TRAIN_COST, weekday, type Employee, type Game, type OwnerFocus, type Role,
} from '../sim'
import { cash, LinkButton, Meter, Metric, percent, Picker, timeLabel, type PanelProps } from './common'
import {tradingTarget} from '../sim/business'
import {Logo,ProductArt} from '../Art'
import {listedPortions} from './sellable'
import {money} from '../sim/common'
import {budgetLeft, campaignEstimate, extraItems, hireForShift, hiringPlan, hoursForecast, nextHandoff, rushShift, type ShiftOffer} from './shiftPlan'
import {CounterLink, LiveCrew, Relief} from './LiveCrew'
import {liveShift} from './liveShift'
import './operations.css'

const roles: {id: Role; name: string; description: string}[] = [
  {id:'barista', name:'Barista', description:'30% less drink prep time.'},
  {id:'cashier', name:'Cashier', description:'40% less food and retail prep. Helps sell extras.'},
  {id:'all-rounder', name:'All-rounder', description:'12% less prep time on all orders.'},
]

function HourPicker({name, min, max, value, onChange, disabled}: {
  name: string; min: number; max: number; value: number; onChange: (hour: number) => void; disabled: boolean
}) {
  const options = Array.from({length: max - min + 1}, (_, i) => ({id: String(min + i), name: timeLabel(min + i)}))
  return <Picker name={name} value={String(value)} options={options} onChange={value => onChange(Number(value))} disabled={disabled}/>
}

type Recruit=(offer:ShiftOffer)=>void

type HiringPlan=NonNullable<ReturnType<typeof hiringPlan>>

const itemCount=(n:number)=>n.toLocaleString('en-US')+(n===1?' item':' items')

function ShiftChoice({offer:q,person,recruit,shop}:{offer:ShiftOffer;person:Employee;recruit:Recruit;shop:boolean}){
  const title=q.rush?'Rush hire':'Hire'
  const weekly=cash(weeklyWage(person.wage,7*(q.end-q.start)))
  const hours=timeLabel(q.start)+' – '+timeLabel(q.end)
  const n=shop?q.breakEven:q.items
  const count=itemCount(n)
  const cover=Number.isFinite(n)?'~'+count+(shop?' total':' to cover'):'No margin'
  const note=shop?' to break even today.':' to cover wages.'
  return <button type="button" className="mg-primary" data-purchase data-rush={q.rush||undefined}
    aria-label={title+' '+person.name+' · '+cash(q.wages)+' · '+hours}
    aria-description={'Hire daily at '+weekly+' per full week. '+(Number.isFinite(n)?'About '+count+note:'No margin to cover wages.')+
      (q.over?' '+cash(q.over)+' over today’s budget.':'')}
    onClick={()=>recruit(q)}>
    <b>{title} · {cash(q.wages)}</b>
    <span>{hours}</span>
    <span>{cover}</span>
    <span>{weekly}/week</span>
    {q.wages>(q.end-q.start)*person.wage&&<span>Includes overtime</span>}
    {q.over>0&&<span className="offer-over">{cash(q.over)} over budget</span>}
  </button>
}

function ApplicantHeading({plan,shop,setShop}:{plan?:HiringPlan;shop:boolean;setShop:(b:boolean)=>void}){
  const mix=plan&&(plan.average<.005?'less than 1¢':money(plan.average))
  return <div className="applicant-heading">
    <h3>Applicants</h3>
    {plan&&(Number.isFinite(plan.items)?
      <div className="quote-match">
        <span className="mg-copy">{shop?'Before hiring · ~'+itemCount(plan.items)+' to break even':
          'About '+mix+' per item after supplies'}</span>
        <div role="group" aria-label="Compare items needed" className="quote-switch">
          <button type="button" aria-pressed={!shop} onClick={()=>setShop(false)}>Wages only</button>
          <button type="button" aria-pressed={shop} onClick={()=>setShop(true)}>Whole café</button>
        </div>
      </div>:
      <span className="mg-copy mg-warn">{plan.available?'Current prices leave no margin for wages.':
        'No items available to cover wages.'}</span>)}
  </div>
}

function StaffCard({person, game, change, recruit, offers, shop=false}: Pick<PanelProps,'game'|'change'> & {person: Employee; recruit: Recruit; offers?: ShiftOffer[];shop?:boolean}) {
  const [confirm, setConfirm] = useState(false)
  const {startHour, endHour, role, hired, name, wage, id} = person
  const previous=game.history.at(-1)
  const trial=previous?.relief?.cover
  const trialHere=!hired&&trial?.trial&&trial.id===id&&!!previous?.hours?.[id]
  const cover = coverLocked(game,id)
  const locked = game.phase !== 'planning' || cover
  const full = game.staff.filter(s => s.hired).length >= MAX_STAFF
  const trained = person.speed === 100 && person.hospitality === 100
  const trainedToday = person.trainedDay === game.day
  const assign = (start: number, end: number, job = role) => change(() => schedule(game, id, start, end, job))
  const rush = hired && !locked ? rushShift(game,id) : null
  const first = game.openHour, last = Math.min(first+8,game.closeHour)
  const off=resting(game,person)
  const base=(endHour-startHour)*wage
  const bill=off?base:shiftWage(game,person)
  const premium=bill-base
  const job = roles.find(r=>r.id===role)!
  const requested = [person.speed,person.hospitality].map(value => Math.min(100-value,8))
  const target = hired ? extraItems(game,bill) : 0
  const trainingBudget = budgetLeft(game, TRAIN_COST)
  const overtime = hired && game.time >= endHour*60 && game.orders.some(o=>o.assigned===id&&o.status==='making')
  return <article className={'mg-staff-card '+(hired?'shift-slip':'applicant')} aria-label={name} data-person={id}>
    <img className="mg-monogram" src={import.meta.env.BASE_URL+'people/staff-portrait'+game.staff.indexOf(person)+'.webp'} alt=""/>
    <div className="person-id">
      <h3>{name}</h3>
      <div className="mg-copy">{cash(wage)}/h · {hired ? person.served + ' served' : job.name}</div>
      {hired && <p className="mg-copy">{person.bio}</p>}
    </div>
    {trialHere?<p className="mg-copy application-note">
      Yesterday’s trial · {previous.byEmployee?.[id]??0} served in {previous.hours![id]}h · {cash(previous.staffTips?.[id]??0)} tips
    </p>:!hired&&<Application person={person}/>}
    <div className="skills">
      {[['Speed',person.speed],['Hospitality',person.hospitality]].map(([stat,value]) =>
        <div key={stat}>
          <div className="mg-between mg-small"><span>{stat}</span><strong>{value}</strong></div>
          <Meter name={stat + ' score'} value={Number(value) / 100}/>
        </div>)}
    </div>
    {hired ? <>
      <div className="shift-total" role="status">
        {off?<div>Off today · <b>No wages due</b></div>:<div>{overtime ? 'Finishing a ticket' : onDuty(game,person) ? 'On duty' : (endHour-startHour)+'h shift'} · <b>{cash(bill)} wages</b></div>}
        {premium>0&&<small>Includes {cash(premium)} weekly overtime</small>}
        <small>{off?cash(bill)+' per shift':Number.isFinite(target) ? '~'+target+' items to cover' : 'No margin to cover wages'}</small>
      </div>
      {!off&&<RotaLabel game={game} person={person}/>}
      {!locked&&<WorkingWeek game={game} person={person} change={change}/>}
      {cover?<small>{job.name} · {job.description}</small>:<>
      <div className="shift-time">
        <HourPicker name="Start" min={game.openHour} max={game.closeHour - 1} value={startHour} disabled={locked}
          onChange={hour => assign(hour, Math.max(hour + 1, Math.min(endHour, hour + 10)))}/>
        <HourPicker name="Finish" min={startHour + 1} max={Math.min(startHour + 10, game.closeHour)} value={endHour}
          disabled={locked} onChange={hour => assign(startHour, hour)}/>
      </div>
      {rush && rush.end-rush.start < last-first && <div className="shift-options">
        <button type="button" aria-pressed={startHour===rush.start&&endHour===rush.end}
          onClick={()=>assign(rush.start,rush.end)} title="Busiest three hours per working person">
          Rush · {timeLabel(rush.start)}–{timeLabel(rush.end)}
        </button>
        <button type="button" aria-pressed={startHour===first&&endHour===last}
          onClick={()=>assign(first,last)}>Opening · {last-first}h</button>
      </div>}
      <div className="shift-role">
        <Picker name="Role" value={role} options={roles} disabled={locked} onChange={job => assign(startHour, endHour, job as Role)}/>
        <small>{job.description}</small>
      </div>
      </>}
      {game.phase==='planning'&&!trialShift(game,id)&&<>
        <Coaching game={game} person={person} change={change}/>
        {!off&&<button type="button" className="mg-button" data-purchase onClick={() => change(() => train(game, id))}
          disabled={trained || trainedToday || game.money < TRAIN_COST}>
          <GraduationCap size={17}/>{trained ? 'Fully trained' : trainedToday ? 'Trained today' : requested[0]===requested[1] ?
            `Train both skills +${requested[0]} · ${cash(TRAIN_COST)}` :
            `Train +${requested[0]} speed, +${requested[1]} hospitality · ${cash(TRAIN_COST)}`}
        </button>}
        {!off&&!trained && !trainedToday && trainingBudget!==null && trainingBudget<0 && game.money>=TRAIN_COST &&
          <small className="mg-warn">Training puts you {cash(-trainingBudget)} over budget.</small>}
        {!cover&&(confirm ? <div className="mg-between">
          <span className="mg-copy">Let {name.split(' ')[0]} go?</span>
          <div className="mg-row">
            <button type="button" className="mg-button" onClick={() => setConfirm(false)}>Cancel</button>
            <button type="button" className="mg-danger" data-purchase onClick={() => change(() => fire(game, id))}>Dismiss</button>
          </div>
        </div> : <button type="button" className="mg-link mg-warn" onClick={() => setConfirm(true)}>End employment</button>)}
      </>}
    </> : offers?<div className="hire-options">
      {offers.map(q=><ShiftChoice key={String(q.rush)} offer={q} person={person} recruit={recruit} shop={shop}/>)}
    </div>:<button type="button" className="mg-primary" disabled>{full?'Team full':'Tomorrow'}</button>}
  </article>
}

function OwnerPlan({game:g,change,go}:Pick<PanelProps,'game'|'change'|'go'>){
  const focus=g.ownerFocus??'shared'
  const special=g.products.some(p=>p.enabled&&p.special)
  const solo=g.phase==='open'&&!g.staff.some(person=>onDuty(g,person))
  const roles:[OwnerFocus,string][]=[['shared','Share all'],['specials','Specials'],['requests','Requests']]
  return <section className="owner-plan">
    <h3>My role</h3>
    <div className="shift-options" role="group" aria-label="My role">
      {roles.map(([key,label])=><button key={key} type="button" aria-pressed={focus===key}
        disabled={g.phase==='report'||g.phase==='closing'}
        onClick={()=>change(()=>setOwnerFocus(g,key))}>{label}</button>)}
    </div>
    <p className="mg-copy">{g.phase==='planning'&&!g.staff.some(p=>onRota(g,p))?'You’re solo today. Your preference applies on shared shifts.':solo?'You’re working solo. This choice applies when a teammate joins you.':
      focus==='shared'?'Take any order. A free teammate picks up the next ticket automatically.':
      focus==='specials'&&!special?'Feature a special to get first pick of its orders.':
      <>First pick of {focus==='specials'?'specials':'oat milk, decaf and other requests'}. Pass back or wait for a free teammate.</>}</p>
    {focus==='specials'&&!special&&<LinkButton onClick={()=>go('menu')}>Open menu</LinkButton>}
  </section>
}

type Forecast=ReturnType<typeof hoursForecast>
const names=(staff:Employee[])=>staff.map(p=>p.name.split(' ')[0]).join(' & ')

function handoffNote(plan:Forecast,showingFinish=false){
  const next=nextHandoff(plan)
  const current=plan.values[0].staff
  if(!next)return current.length ? names(current)+' until close.' : 'Solo until close.'
  const {leaving,joining,staff,hour}=next
  const at=' at '+(Number.isInteger(hour)?timeLabel(hour):formatTime(Math.round(hour*60)))+'.'
  if(!staff.length)return showingFinish?'Then you’re solo.':'You’ll be solo'+at
  if(!joining.length)return names(leaving)+' off'+at+' Then it’s you and '+names(staff)+'.'
  if(!leaving.length)return names(joining)+(joining.length>1?' join':' joins')+' you'+at
  return names(joining)+(joining.length>1?' take':' takes')+' over'+(showingFinish?'.':' for '+names(leaving)+at)
}

function Coverage({game,go}:{game:Game,go?:PanelProps['go']}){
  const now=game.phase==='open'
  const plan=hoursForecast(game,now)
  const {values,busiest}=plan
  const open=values.filter(v=>v.open)
  const solo=open.filter(v=>!v.staff.length).length
  const stretch=game.staff.filter(p=>onRota(game,p)&&p.endHour-p.startHour>5)
  return <div className="coverage">
    <div className="mg-between">
      <h3>Shift cover</h3>
      {now&&go?<LinkButton onClick={()=>go('hours')}>Busy hours</LinkButton>:
        <small>{solo?solo+'h solo':'All hours covered'}</small>}
    </div>
    <div className="cover-times" aria-hidden="true">
      {open.map(h=><span key={h.hour} data-peak={h.hour===(now?Math.floor(game.time/60):busiest.hour)||undefined}>
        {Array.from({length:MAX_STAFF},(_,i)=><i key={i} data-work={h.staff.length>=MAX_STAFF-i||undefined}/>)}
        <small>{now&&h===open[0]&&open.length<9?'Now':h.hour%12||12}</small>
      </span>)}
    </div>
    {now?<p className="mg-copy">{handoffNote(plan)}</p>:
    <p className="mg-copy">Peak at {timeLabel(busiest.hour)} · {busiest.staff.length?
      busiest.staff.map(p=>p.name.split(' ')[0]).join(', '):'You solo'}</p>
    }
    {!now&&!!stretch.length && <p className="mg-copy">Staff slow down after five hours, sooner after several long days.</p>}
  </div>
}

export function Staff({game, change, go}: PanelProps) {
  const hired = game.staff.filter(s => s.hired)
  const previous=game.history.at(-1)
  const coverYesterday=previous?.relief?.cover
  const trial=coverYesterday?.trial&&game.staff.find(p=>!p.hired&&p.id===coverYesterday.id)
  const applicants = game.staff.filter(s => !s.hired).sort((a,b)=>Number(b===trial)-Number(a===trial))
  const list = useRef<HTMLDivElement>(null)
  const [selected, select] = useState('')
  const [browse, showApplicants] = useState(false)
  const [shop,setShop]=useState(false)
  const candidates = useRef<HTMLDivElement>(null)
  const current = hired.find(p=>p.id===selected) ?? hired[0]
  const remaining = budgetLeft(game)
  const viewing = !current||browse
  const editing = current&&!browse
  const plan = viewing ? hiringPlan(game) : undefined
  const cover = !current&&plan&&Array.from(plan.offers.values()).some(shifts=>shifts.length>1)?plan.rush:undefined
  const pending = useRef<string | null>(null)
  const recruit:Recruit = offer => {
    change(() => {
      const error = hireForShift(game,offer)
      if (!error) {
        pending.current = offer.id
        showApplicants(false)
        select(offer.id)
      }
      return error
    })
  }
  useLayoutEffect(() => {
    if (!pending.current) return
    const newHire = list.current?.querySelector(`[data-person="${pending.current}"]`)
    pending.current = null
    const start = newHire?.querySelector('select')
    start?.focus({preventScroll:true})
    newHire?.closest('.crew-slip')?.scrollIntoView({block:'nearest'})
    start?.scrollIntoView({block:'nearest'})
  }, [hired.length])
  if(game.phase==='open'||game.phase==='closing')return <LiveCrew game={game} change={change} go={go}
    roles={game.phase==='open'&&<OwnerPlan game={game} change={change} go={go}/>}
    coverage={game.phase==='open'&&<Coverage game={game} go={go}/>}/>
  return <div className="team-book" ref={list}>
    <div className="staff-cost" role="status">
      <span>{game.today.relief?.cover?.trial?hired.length-1+' hired · 1 trial':hired.length+' of '+MAX_STAFF+' hired'}</span>
      <strong>{cash(projectedWages(game))} wages</strong>
      <LinkButton onClick={()=>go('hours')}>{timeLabel(game.openHour)} – {timeLabel(game.closeHour)}</LinkButton>
    </div>
    <p className="mg-copy">{game.phase==='planning' ? 'New hires work daily. Adjust days after hiring. Staff keep tips and earn time and a half after 40h each week.' :
      'Change shifts and hire before opening. Late tickets add paid minutes.'}</p>
    {remaining!==null && remaining<0 && <button type="button" className="mg-link mg-warn" onClick={()=>go('finance')}>
      {cash(-remaining)} over today’s budget · Review
    </button>}
    <ReliefNote game={game} change={change}/>
    <Introduction game={game} change={change}/>
    <div className={'crew'+(editing?' staffed':'')}>
      {editing && <OwnerPlan game={game} change={change} go={go}/>}
      {editing && <div className="crew-slip">
        {hired.length>1&&<div className="shift-switch" role="group" aria-label="Choose an employee">
          {hired.map(p=><button type="button" key={p.id} aria-pressed={p===current} onClick={()=>select(p.id)}>
            <b>{p.name.split(' ')[0]}</b>
            <span>{resting(game,p)?'Off today':timeLabel(p.startHour)+'–'+timeLabel(p.endHour)}</span>
          </button>)}
        </div>}
        <StaffCard key={current.id} game={game} change={change} person={current} recruit={recruit}/>
      </div>}
      <div className="applicants" ref={candidates}>
        {editing && <><Coverage game={game}/><ShiftNote game={game} person={current}/></>}
        {current ? <button type="button" className="mg-button" aria-expanded={browse}
          onClick={()=>{
            showApplicants(!browse)
            requestAnimationFrame(()=>(browse?list:candidates).current?.scrollIntoView({block:'start'}))
          }}>{browse?'Back to shift cover':trial?'Review '+trial.name.split(' ')[0]+'’s trial & applicants':'View applicants'}</button> : null}
        {viewing&&<ApplicantHeading plan={plan} shop={shop} setShop={setShop}/>}
        {viewing&&<div className="candidate-list">
          {applicants.map(person => <StaffCard key={person.id} game={game} change={change} person={person} recruit={recruit}
            offers={plan?.offers.get(person.id)} shop={shop}/>)}
          {cover && <aside className="shift-note">
            <span className="mg-eyebrow">Cover the rush</span>
            <strong>{timeLabel(cover.start)} – {timeLabel(cover.end)}</strong>
            <p>Book just the busiest three hours or adjust the shift after hiring.</p>
          </aside>}
        </div>}
      </div>
    </div>
  </div>
}

const presets=[
  ['Breakfast',6,12],['Daytime',7,15],['Afternoon',11,19],['Late',14,22],
] as const

function partyCount(n:number) {
  const count=Math.round(n)
  return !n ? 'No parties' : count===0 ? '<1 party' : count===1 ? '~1 party' : '~'+count+' parties'
}

function Traffic({plan,live=false}: {plan:Forecast,live?:boolean}) {
  const {values, peak, busiest, total} = plan
  const first=values[0].hour
  const last=values[values.length-1].hour
  const [hour, setHour] = useState<number | null>(null)
  const selected = values.find(v => v.hour === hour) ?? busiest
  const staff = names(selected.staff)
  const crew = !selected.open ? 'Closed' : staff ? 'With '+staff : 'You solo'
  const parties = live ? partyCount(selected.expected) : selected.expected.toFixed(1)+' parties'
  const label = live&&selected.hour===first ? 'By '+timeLabel(first+1) : timeLabel(selected.hour)
  const detail=live ? (selected===busiest?'Busiest · ':'')+crew : selected.open?'Open · '+crew:'If you opened · Currently closed'
  const move = (h:number) => setHour(Math.max(first,Math.min(last,h)))
  const scrub = (e:React.PointerEvent<HTMLDivElement>) => {
    const r=e.currentTarget.getBoundingClientRect()
    move(first+Math.floor(values.length*(e.clientX-r.x)/r.width))
  }
  return <section className="traffic">
    <div className="mg-between">
      <h3>{live?'Still to come':'Foot traffic'}</h3><span>{partyCount(total)}{live?'':' this shift'}</span>
    </div>
    <div className="mg-chart" role="slider" aria-label="Expected parties by hour" tabIndex={0}
      aria-valuemin={first} aria-valuemax={last} aria-valuenow={selected.hour}
      aria-valuetext={label+', '+parties+', '+detail}
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return
        e.currentTarget.setPointerCapture(e.pointerId)
        scrub(e)
      }}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))scrub(e)}}
      onKeyDown={e=>{
        const keys:Record<string,number>={
          ArrowLeft:selected.hour-1, ArrowDown:selected.hour-1, Home:first,
          ArrowRight:selected.hour+1, ArrowUp:selected.hour+1, End:last,
        }
        if(!Object.hasOwn(keys,e.key))return
        e.preventDefault()
        move(keys[e.key])
      }}>
      {values.map(v => <div key={v.hour} className={v.open?'mg-open-hour':''}
        data-active={v.hour===selected.hour || undefined} aria-hidden="true">
        <span style={{height:percent(.79 * v.expected / (peak.expected || 1))}}></span>
        <small>{live&&v.hour===first&&values.length<9?'Now':v.hour % 12 || 12}</small>
      </div>)}
    </div>
    <div className="traffic-hour">
      <button type="button" className="mg-button" aria-label="Previous hour"
        disabled={selected.hour===first} onClick={()=>move(selected.hour-1)}><ChevronLeft size={18}/></button>
      <output aria-live="polite">
        <b>{label}</b> · {parties}
        <small>{detail}</small>
      </output>
      <button type="button" className="mg-button" aria-label="Next hour"
        disabled={selected.hour===last} onClick={()=>move(selected.hour+1)}><ChevronRight size={18}/></button>
    </div>
  </section>
}

function LastOrders({game,go}:PanelProps){
  const shift=liveShift(game)
  const {assignments,working}=shift
  const overtime=assignments.filter(a=>a.overtime).map(a=>a.person)
  const crew=working.map(a=>a.person)
  const tickets=game.orders.length
  return <div className="hour-book live-hours">
    <section className="hours-now">
      <div className="live-counter">
        <div><h3>Closing up</h3>
          <span>{formatTime(game.time)} · {tickets} {tickets===1?'ticket':'tickets'}</span>
        </div>
        <CounterLink shift={shift} go={go}/>
      </div>
      {assignments.length?<button type="button" className="hours-staff" onClick={()=>go('staff')}>
        <span>
          <strong>{crew.length?'With '+names(crew):'No more shifts'}</strong>
          {overtime.length?names(overtime)+' in overtime.':'Review shifts'}
        </span><ChevronRight size={17}/>
      </button>:<p className="mg-copy">No more walk-ins. Finish the line to settle up.</p>}
    </section>
    <section className="last-call closing-list">
      <h3>Last orders</h3>
      {game.orders.map(o=>{
        const worker=game.staff.find(s=>s.id===o.assigned)
        const urgent=o.pickupAt===undefined&&o.paid===undefined&&o.checkoutAt===undefined&&o.arrivedAt+o.patience-game.time<3
        return <button type="button" key={o.id} onClick={()=>go('visit:ticket/'+o.id)}>
          <img alt="" loading="lazy" src={guestPhoto(o.portrait,o.customer)}/>
          <span>{o.customer}<small>{o.preorder?'Pickup':o.takeaway?'To go':'For here'}{o.party>1?' × '+o.party:''}</small></span>
          <b className={o.status==='waiting'&&urgent?'mg-warn':''}>
            {phoneStatus(game,o)??(o.status==='ready'?o.calledBackAt!==undefined?'On the way':o.missedCall?'Call again':o.concern&&!o.remedy?'Check drink':'Ready':o.status==='making'?worker?'With '+names([worker]):'In prep':o.checkoutAt!==undefined?'Checking out':o.paid!==undefined?'Paid · queued':urgent?'About to leave':'Waiting')}
          </b>
          <ChevronRight size={15}/>
        </button>
      })}
    </section>
    <div className="hours-summary mg-between">
      <span>{cash(game.today.sales)} sales · {cash(game.today.tips+teamTips(game.today))} total tips</span>
      <LinkButton onClick={()=>go('finance')}>Review bills</LinkButton>
    </div>
  </div>
}

function LiveHours({game,change,go}:PanelProps){
  const shift=liveShift(game)
  const {working,waiting,assignments}=shift
  const plan=hoursForecast(game,true)
  const next=nextHandoff(plan)
  const offers=working.filter(a=>a.quote)
  const offer=offers.length===1 ? offers[0] : undefined
  const overlap=offer&&plan.values.find(row=>row.hour===offer.person.endHour)
  const count=tradingTarget(game).remaining
  const close=timeLabel(game.closeHour)
  const hasCrew=!!assignments.length
  const today=working.map(a=>a.person)
  const focus=useRef<HTMLButtonElement>(null)
  const note=next?handoffNote(plan,today.length===1):
    hasCrew?'No more shift changes today.':'Hire before opening tomorrow.'
  const headline=!today.length?next?'Working solo':'Solo until close':
    today.length===1 ? names(today)+' until '+timeLabel(shiftEnd(game,today[0])/60) : 'With '+names(today)
  const person=today.length===1?today[0]:null
  const lastCall=hasCrew?'Scheduled wages are still due.':game.orders.length?'Finish the line before settling up.':'You can wrap up early.'
  return <div className="hour-book live-hours">
    <section className="hours-now">
      <div className="live-counter">
        <div>
          <h3>Open till {close}</h3>
          <span>{formatTime(game.time)} · {waiting.length?waiting.length+' waiting':'No line'}</span>
        </div>
        <CounterLink shift={shift} go={go}/>
      </div>
      {hasCrew?<button type="button" className="hours-staff" ref={focus} onClick={()=>go('staff')} aria-label={'Review shifts · '+headline+'. '+note}>
        {person&&<img alt="" src={import.meta.env.BASE_URL+'people/staff-portrait'+game.staff.indexOf(person)+'.webp'}/>}
        <span role="status"><strong>{headline}</strong>{note}</span><ChevronRight size={17}/>
      </button>:<div className="hours-staff"><span><strong>{headline}</strong>{note}</span></div>}
      {offers.length>1&&<button className="extra-hour" onClick={()=>go('staff')}>
        Compare extra hours <ChevronRight size={16}/>
      </button>}
      {offer&&overlap&&<Relief key={offer.person.id} assignment={offer} game={game}
        change={fn=>change(()=>{
          const error=fn()
          if(!error)requestAnimationFrame(()=>{
            focus.current?.focus({preventScroll:true})
            focus.current?.closest('.live-hours')?.scrollIntoView({block:'nearest'})
          })
          return error
        })}>
        <p>{timeLabel(overlap.hour)} · {partyCount(overlap.expected)} · {overlap.staff.length?
          names(overlap.staff)+' on shift':'You solo'}</p>
      </Relief>}
    </section>
    {plan.total>0?plan.values.length>1?<Traffic plan={plan} live/>:
      <section className="last-call"><h3>Last hour</h3><p>{partyCount(plan.total)} by {close}.</p></section>:
      <section className="last-call"><h3>No more walk-ins</h3>
        <p>{lastCall}</p>
        <LinkButton onClick={()=>go('visit:close')}>Close early</LinkButton>
      </section>}
    <div className="hours-summary">
      <div className="mg-between">
        <span>{hasCrew&&cash(projectedWages(game)+game.today.wages)+' wages · '}
          {!plan.total?cash(game.today.sales)+' sales':Number.isFinite(count)?count===0?'Break-even met':'~'+count+(count===1?' item':' items')+' to break even':'No margin'}</span>
        <LinkButton onClick={()=>go('finance')}>Review bills</LinkButton>
      </div>
      <OwnerHours game={game}/>
      <p className="mg-copy">{timeLabel(game.openHour)} – {close} · {game.weather}. Change hours before opening tomorrow.</p>
    </div>
  </div>
}

export function Hours(props:PanelProps){
  if(props.game.phase==='closing')return <LastOrders {...props}/>
  return props.game.phase==='open'?<LiveHours {...props}/>:<PlanHours {...props}/>
}

function OwnerHours({game:g}:{game:Game}){
  const slow=slowFrom(g),power=utilities(g)
  if(slow===undefined&&!power)return null
  const tired=carryHours(g)>0
  return <p className="mg-copy">
    {slow!==undefined&&<>{tired?'Short rest last night. ':''}{g.time>slow?'Prep is slower now.':'Your prep slows after '+formatTime(slow)+'.'} </>}
    {!!power&&<>{money(power)} extra utilities · {money(utilityRate)}/h after eight hours.</>}
  </p>
}

function PlanHours({game, change, go}: PanelProps) {
  const {openHour, closeHour} = game
  const cover = !!game.today.relief&&!game.today.relief.keep&&game.phase==='planning'
  const locked = game.phase !== 'planning'||cover
  const [prior, remember] = useState<{open:number;close:number;staff:Employee[]}|null>(null)
  const set = (start: number, end: number) => {
    if (start===openHour && end===closeHour) return
    const staff=game.staff.map(p=>({...p}))
    change(() => {
      const error = setHours(game,start,end)
      if (!error) remember({open:openHour,close:closeHour,staff})
      return error
    })
  }
  const changed=prior?.staff.filter(old=>old.hired&&game.staff.some(p=>p.id===old.id&&
    (p.startHour!==old.startHour||p.endHour!==old.endHour))) ?? []
  const restore = () => {
    if(!prior)return
    change(()=>{
      const error=setHours(game,prior.open,prior.close)
      if(error)return error
      // A former employee may have a custom offer. setHours also adjusts
      // applicants, for whom schedule() rightly rejects a shift assignment.
      for(const p of prior.staff) {
        const person=game.staff.find(e=>e.id===p.id)!
        person.startHour=p.startHour
        person.endHour=p.endHour
      }
      remember(null)
    })
  }
  const target = tradingTarget(game)
  const count = locked ? target.remaining : target.items
  return <div className="hour-book">
    <div className="mg-between">
      <div className="mg-stack mg-tight">
        <h3>{weekday(game.day)} · {game.weather}</h3>
        <p className="mg-copy">{cover ? <LinkButton onClick={()=>go('staff')}>Undo cover in Team to edit hours</LinkButton> : locked ? 'Adjust hours tomorrow before opening.' : 'Repeats daily until you change it.'}</p>
      </div>
      <div className="mg-row mg-hours">
        <HourPicker name="Open" min={MIN_HOUR} max={MAX_HOUR - 1} value={openHour} disabled={locked}
          onChange={start => set(start, Math.max(start + 1, closeHour))}/>
        <HourPicker name="Close" min={openHour + 1} max={MAX_HOUR} value={closeHour} disabled={locked}
          onChange={end => set(openHour, end)}/>
      </div>
    </div>
    {!locked && <div className="mg-row mg-wrap mg-presets">
      {presets.map(([label,start,end]) =>
        <button type="button" key={label} aria-pressed={openHour === start && closeHour === end} onClick={() => set(start,end)}>
          {label}<span>{timeLabel(start)}–{timeLabel(end)}</span>
        </button>)}
    </div>}
    {!!changed.length && <div role="status" className="mg-between hours-change">
      <span>Shift changed for {changed.map(p=>p.name.split(' ')[0]).join(', ')}.</span>
      <button type="button" className="mg-link" onClick={restore}><Undo2 size={15}/>Undo hours</button>
    </div>}
    <OwnerHours game={game}/>
    <Traffic key={openHour+'-'+closeHour} plan={hoursForecast(game)}/>
    <div className="hours-bill">
      <Metric name="Open">{closeHour - openHour}h</Metric>
      <Metric name="Wages">{cash(projectedWages(game))}</Metric>
      <Metric name={locked?'To break even':'Break-even'}>{Number.isFinite(count) ? count===0?'Met':`~${count} items` : 'No margin'}</Metric>
      <LinkButton onClick={() => go('staff')}>Review shifts</LinkButton>
    </div>
  </div>
}

const message:Record<string,string>={
  flyers:'Introduce your café to people on the block.',
  social:'Put today’s specials in local feeds.',
  loyalty:'Invite happy regulars back for another visit.',
  office:'Bring in team orders, especially at morning and lunch rushes.',
}

function AdProof({game, id}: {game:Game;id:string}) {
  const ready=id==='social'?game.products.filter(p=>p.enabled&&listedPortions(game,p)>0):[]
  const promoted=ready.find(p=>p.rotation)??ready.find(p=>p.special)??ready.find(p=>p.temp)??ready[0]
  const hours=timeLabel(game.openHour)+' – '+timeLabel(game.closeHour)
  if(promoted?.rotation){
    const line=money(promoted.price)+' · '+hours
    return <div className="proof-print social seasonal-print" role="img" aria-label={game.brand.name+' · '+promoted.name+' · '+line}>
      <ProductArt product={promoted} brand={game.brand} size={84}/>
      <div>
        <b>{game.brand.name}</b>
        <span>{promoted.name}</span>
        <small>{line}</small>
      </div>
    </div>
  }
  const paper=({office:'#344454',loyalty:'#25413b',social:'#ead0c7'} as Record<string,string>)[id]??'#f1ddae'
  const heading=id==='loyalty'?'Come again':id==='social'?promoted?.name:id==='office'?'Coffee run':'Now brewing'
  return <div className={'proof-print '+id} aria-hidden="true">
    <Logo brand={game.brand} size={58} paper={paper}/>
    <div>
      <b>{game.brand.name}</b>
      <span>{heading??'Join us for coffee'}</span>
      {id==='loyalty'?<i>{Array.from({length:6},(_,n)=><em key={n}/>)}</i>:
       <small>{hours}</small>}
    </div>
  </div>
}

export function Marketing({game, change, go}: PanelProps) {
  const [selected, select]=useState('')
  const featured=campaigns.find(c=>c.id===selected)??campaigns.find(c=>!game.campaigns.some(p=>p.id===c.id))??campaigns[0]
  const estimates=campaigns.map(c=>campaignEstimate(game,c))
  const shortage=stockAdvice(game).find(offer=>offer.hits>0)
  const {active,extra,items,untilDay,remaining}=estimates[campaigns.indexOf(featured)]
  const locked=game.phase==='closing'||game.phase==='report'
  const budget=budgetLeft(game)
  const preview=useRef<HTMLDivElement>(null)
  const open=(id:string)=>{
    select(id)
    requestAnimationFrame(()=>preview.current?.querySelector('.ad-action')?.scrollIntoView({block:'nearest'}))
  }
  const launch=()=>change(()=>{
    const error=launchCampaign(game,featured.id)
    if(!error)select(featured.id)
    return error
  })
  return <div className="campaigns">
    <div className="ad-index">
      <div className="mg-between">
        <h3>Local campaigns</h3>
        <LinkButton onClick={()=>go('finance')}>Budget</LinkButton>
      </div>
      <div className="ad-list" role="group" aria-label="Select a campaign">
        {campaigns.map((c,index)=>
          <button type="button" key={c.id} aria-pressed={featured.id===c.id} onClick={()=>open(c.id)}>
            <strong>{c.name}</strong>
            {estimates[index].active?
              <span><Check size={14}/>Through day {estimates[index].untilDay}</span>:
              <span>{cash(c.cost)} · {c.days} days</span>}
          </button>)}
      </div>
      {budget!==null && <p className={'mg-copy'+(budget<0?' mg-warn':'')}>
        {cash(Math.abs(budget))} {budget<0?'over':'left in'} today’s budget
      </p>}
    </div>
    <div className="ad-proof" ref={preview} aria-live="polite" aria-atomic="true">
      <AdProof game={game} id={featured.id}/>
      <h3>{featured.name}</h3>
      <p>{message[featured.id]}</p>
      <div className="ad-estimate">
        <div><strong>{extra>0&&extra<1?'<1':extra===0?'0':'~'+Math.max(1,Math.round(extra))}</strong>
          <span>{game.phase==='planning'?'extra parties today':'extra parties by close'}</span>
        </div>
        <div><strong>{Number.isFinite(items)?'~'+items:'—'}</strong>
          <span>{Number.isFinite(items)?'extra items to cover '+cash(featured.cost):'No margin to cover the cost'}</span>
        </div>
      </div>
      <div className="ad-action">
        {shortage&&<div className="ad-stock">
          <span>{shortage.item.name} ran out · {shortage.hits} missed orders in {shortage.days} shifts</span>
          <LinkButton onClick={()=>go('stock')}>Review stock</LinkButton>
        </div>}
        {active?<p role="status"><Check size={18}/>Paid {cash(featured.cost)} · Through day {untilDay}</p>:<>
          <button type="button" className="mg-primary" data-purchase
            aria-label={'Launch '+featured.name.toLowerCase()} disabled={locked||game.money<featured.cost} onClick={launch}>
            {locked?'Available tomorrow':game.money<featured.cost?'Need '+cash(Math.round((featured.cost-game.money)*100)/100)+' more':'Launch · '+cash(featured.cost)}
          </button>
          {!locked&&<small className={remaining!==null&&remaining<0?'mg-warn':''}>
            {remaining!==null&&remaining<0?'Over budget by '+cash(-remaining)+' · ':''}
            Pay once · Today through day {untilDay}
          </small>}
        </>}
      </div>
    </div>
  </div>
}
