import {
  Check, ChevronLeft, ChevronRight, Undo2, GraduationCap, UserPlus,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  campaigns, fire, hire, launchCampaign, MAX_HOUR, MAX_STAFF, MIN_HOUR, onDuty,
  projectedWages, schedule, setHours, setOwnerFocus, train, TRAIN_COST, weekday, type Employee, type Game, type OwnerFocus, type Role,
} from '../sim'
import { cash, LinkButton, Meter, Metric, percent, Picker, timeLabel, type PanelProps } from './common'
import {tradingTarget} from '../sim/business'
import {Logo} from '../Art'
import {budgetLeft, campaignEstimate, extraItems, hoursForecast, rushShift} from './shiftPlan'
import {LiveCrew} from './LiveCrew'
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

function StaffCard({person, game, change, recruit}: Pick<PanelProps,'game'|'change'> & {person: Employee; recruit: (p: Employee) => void}) {
  const [confirm, setConfirm] = useState(false)
  const {startHour, endHour, role, hired, name, wage, id} = person
  const locked = game.phase !== 'planning'
  const full = game.staff.filter(s => s.hired).length >= MAX_STAFF
  const trained = person.speed === 100 && person.hospitality === 100
  const trainedToday = person.trainedDay === game.day
  const assign = (start: number, end: number, job = role) => change(() => schedule(game, id, start, end, job))
  const rush = hired && !locked ? rushShift(game,id) : null
  const first = game.openHour, last = Math.min(first+8,game.closeHour)
  const bill = (endHour-startHour)*wage
  const job = roles.find(r=>r.id===role)!
  const requested = [person.speed,person.hospitality].map(value => Math.min(100-value,8))
  const target = hired ? extraItems(game,bill) : 0
  const trainingBudget = budgetLeft(game, TRAIN_COST)
  const overtime = hired && game.time >= endHour*60 && game.orders.some(o=>o.assigned===id)
  return <article className={'mg-staff-card '+(hired?'shift-slip':'applicant')} aria-label={name} data-person={id}>
    <img className="mg-monogram" src={import.meta.env.BASE_URL+'people/staff-portrait'+game.staff.indexOf(person)+'.webp'} alt=""/>
    <div className="person-id">
      <h3>{name}</h3>
      <div className="mg-copy">{cash(wage)}/h · {hired ? person.served + ' served' : job.name}</div>
      {hired && <p className="mg-copy">{person.bio}</p>}
    </div>
    <div className="skills">
      {[['Speed',person.speed],['Hospitality',person.hospitality]].map(([stat,value]) =>
        <div key={stat}>
          <div className="mg-between mg-small"><span>{stat}</span><strong>{value}</strong></div>
          <Meter name={stat + ' score'} value={Number(value) / 100}/>
        </div>)}
    </div>
    {hired ? <>
      <div className="shift-total" role="status">
        <div>{overtime ? 'Finishing a ticket' : onDuty(game,person) ? 'On duty' : (endHour-startHour)+'h shift'} · <b>{cash(bill)} wages</b></div>
        <small>{Number.isFinite(target) ? '~'+target+' items to cover' : 'No margin to cover wages'}</small>
      </div>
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
      {!locked && <>
        <button type="button" className="mg-button" data-purchase onClick={() => change(() => train(game, id))}
          disabled={trained || trainedToday || game.money < TRAIN_COST}>
          <GraduationCap size={17}/>{trained ? 'Fully trained' : trainedToday ? 'Trained today' : requested[0]===requested[1] ?
            `Train both skills +${requested[0]} · ${cash(TRAIN_COST)}` :
            `Train +${requested[0]} speed, +${requested[1]} hospitality · ${cash(TRAIN_COST)}`}
        </button>
        {!trained && !trainedToday && trainingBudget!==null && trainingBudget<0 && game.money>=TRAIN_COST &&
          <small className="mg-warn">Training puts you {cash(-trainingBudget)} over budget.</small>}
        {confirm ? <div className="mg-between">
          <span className="mg-copy">Let {name.split(' ')[0]} go?</span>
          <div className="mg-row">
            <button type="button" className="mg-button" onClick={() => setConfirm(false)}>Cancel</button>
            <button type="button" className="mg-danger" data-purchase onClick={() => change(() => fire(game, id))}>Dismiss</button>
          </div>
        </div> : <button type="button" className="mg-link mg-warn" onClick={() => setConfirm(true)}>End employment</button>}
      </>}
    </> : <button type="button" className="mg-primary" data-purchase disabled={locked || full} onClick={() => recruit(person)}>
      <UserPlus size={16}/>{full ? 'Team full' : locked ? 'Tomorrow' :
        <span>Hire <span>{cash(bill)} · {endHour - startHour}h</span></span>}
    </button>}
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
    <p className="mg-copy">{solo?'You’re working solo. This choice applies when a teammate joins you.':
      focus==='shared'?'Take any order. A free teammate picks up the next ticket automatically.':
      focus==='specials'&&!special?'Feature a special to get first pick of its orders.':
      <>First pick of {focus==='specials'?'specials':'oat milk, decaf and other requests'}. Pass back or wait for a free teammate.</>}</p>
    {focus==='specials'&&!special&&<LinkButton onClick={()=>go('menu')}>Open menu</LinkButton>}
  </section>
}

function Coverage({game}:{game:Game}){
  const {values,busiest}=hoursForecast(game)
  const open=values.filter(v=>v.open)
  const now=game.phase==='open'||game.phase==='closing'
  const later=open.find(h=>h.hour>game.time/60&&!h.staff.length)
  const soon=open.find(h=>h.hour>game.time/60&&h.staff.some(p=>p.startHour===h.hour))
  const solo=open.filter(v=>!v.staff.length).length
  const stretch=game.staff.filter(p=>p.hired&&p.endHour-p.startHour>5)
  return <div className="coverage">
    <div className="mg-between">
      <h3>Shift cover</h3>
      <small>{now?later?'Solo at '+timeLabel(later.hour):'To '+timeLabel(game.closeHour):solo?solo+'h solo':'All hours covered'}</small>
    </div>
    <div className="cover-times" aria-hidden="true">
      {open.map(h=><span key={h.hour} data-peak={h.hour===(now?Math.floor(game.time/60):busiest.hour)||undefined}>
        {Array.from({length:MAX_STAFF},(_,i)=><i key={i} data-work={h.staff.length>=MAX_STAFF-i||undefined}/>)}
        <small>{h.hour%12||12}</small>
      </span>)}
    </div>
    {now?<p className="mg-copy">{soon?soon.staff.filter(p=>p.startHour===soon.hour).map(p=>p.name.split(' ')[0]).join(' & ')+' in at '+timeLabel(soon.hour)+'.':'No more shifts starting today.'}</p>:
    <p className="mg-copy">Peak at {timeLabel(busiest.hour)} · {busiest.staff.length?
      busiest.staff.map(p=>p.name.split(' ')[0]).join(', '):'You solo'}</p>
    }
    {!now&&!!stretch.length && <p className="mg-copy">Staff slow down after five hours on shift.</p>}
  </div>
}

export function Staff({game, change, go}: PanelProps) {
  const hired = game.staff.filter(s => s.hired)
  const applicants = game.staff.filter(s => !s.hired)
  const list = useRef<HTMLDivElement>(null)
  const [selected, select] = useState('')
  const [browse, showApplicants] = useState(false)
  const candidates = useRef<HTMLDivElement>(null)
  const current = hired.find(p=>p.id===selected) ?? hired[0]
  const remaining = budgetLeft(game)
  const cover = !current ? rushShift(game,'') : undefined
  const pending = useRef<string | null>(null)
  const recruit = (person: Employee) => {
    change(() => {
      const error = hire(game, person.id)
      if (!error) {
        pending.current = person.id
        showApplicants(false)
        select(person.id)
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
    coverage={game.phase==='open'&&<Coverage game={game}/>}/>
  return <div className="team-book" ref={list}>
    <div className="staff-cost" role="status">
      <span>{hired.length} of {MAX_STAFF} hired</span>
      <strong>{cash(projectedWages(game))} wages</strong>
      <LinkButton onClick={()=>go('hours')}>{timeLabel(game.openHour)} – {timeLabel(game.closeHour)}</LinkButton>
    </div>
    <p className="mg-copy">{game.phase==='planning' ? 'Shifts run up to 10h, paid at close.' :
      'Change shifts and hire before opening. Staff earn overtime to finish tickets.'}</p>
    {remaining!==null && remaining<0 && <button type="button" className="mg-link mg-warn" onClick={()=>go('finance')}>
      {cash(-remaining)} over today’s budget · Review
    </button>}
    <div className={'crew'+(current?' staffed':'')}>
      {current && <OwnerPlan game={game} change={change} go={go}/>}
      {current && <div className="crew-slip">
        {hired.length>1&&<div className="shift-switch" role="group" aria-label="Choose an employee">
          {hired.map(p=><button type="button" key={p.id} aria-pressed={p===current} onClick={()=>select(p.id)}>
            <b>{p.name.split(' ')[0]}</b>
            <span>{timeLabel(p.startHour)}–{timeLabel(p.endHour)}</span>
          </button>)}
        </div>}
        <StaffCard key={current.id} game={game} change={change} person={current} recruit={recruit}/>
      </div>}
      <div className="applicants" ref={candidates}>
        {current && !browse && <Coverage game={game}/>}
        {current ? <button type="button" className="mg-button" aria-expanded={browse}
          onClick={()=>{
            showApplicants(!browse)
            requestAnimationFrame(()=>candidates.current?.scrollIntoView({block:'nearest'}))
          }}>{browse?'Back to shift cover':'View applicants'}</button> : <h3>Applicants</h3>}
        {(!current||browse)&&<div className="candidate-list">
          {applicants.map(person => <StaffCard key={person.id} game={game} change={change} person={person} recruit={recruit}/>)}
          {cover && <aside className="shift-note">
            <span className="mg-eyebrow">Cover the rush</span>
            <strong>{timeLabel(cover.start)} – {timeLabel(cover.end)}</strong>
            <p>Give your first hire a shorter shift to help at peak hours.</p>
          </aside>}
        </div>}
      </div>
    </div>
  </div>
}

const presets=[
  ['Breakfast',6,12],['Daytime',7,15],['Afternoon',11,19],['Late',14,22],
] as const

function Traffic({game}: {game:Game}) {
  const {values, peak, busiest, total} = hoursForecast(game)
  const [hour, setHour] = useState<number | null>(null)
  const selected = values.find(v => v.hour === hour) ?? busiest
  const staff = selected.staff.map(p=>p.name.split(' ')[0]).join(', ')
  const crew = !selected.open ? 'Closed' : staff ? 'With '+staff : 'You solo'
  const parties = selected.expected.toFixed(1)+' parties'
  const move = (h:number) => setHour(Math.max(MIN_HOUR,Math.min(MAX_HOUR-1,h)))
  const scrub = (e:React.PointerEvent<HTMLDivElement>) => {
    const r=e.currentTarget.getBoundingClientRect()
    move(MIN_HOUR+Math.floor(values.length*(e.clientX-r.x)/r.width))
  }
  return <section className="traffic">
    <div className="mg-between">
      <h3>Foot traffic</h3><span>~{Math.round(total)} parties this shift</span>
    </div>
    <div className="mg-chart" role="slider" aria-label="Expected parties by hour" tabIndex={0}
      aria-valuemin={MIN_HOUR} aria-valuemax={MAX_HOUR-1} aria-valuenow={selected.hour}
      aria-valuetext={timeLabel(selected.hour)+', '+parties+', '+crew}
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return
        e.currentTarget.setPointerCapture(e.pointerId)
        scrub(e)
      }}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))scrub(e)}}
      onKeyDown={e=>{
        const keys:Record<string,number>={
          ArrowLeft:selected.hour-1, ArrowDown:selected.hour-1, Home:MIN_HOUR,
          ArrowRight:selected.hour+1, ArrowUp:selected.hour+1, End:MAX_HOUR-1,
        }
        if(!Object.hasOwn(keys,e.key))return
        e.preventDefault()
        move(keys[e.key])
      }}>
      {values.map(v => <div key={v.hour} className={v.open?'mg-open-hour':''}
        data-active={v.hour===selected.hour || undefined} aria-hidden="true">
        <span style={{height:percent(.79 * v.expected / (peak.expected || 1))}}></span>
        <small>{v.hour % 12 || 12}</small>
      </div>)}
    </div>
    <div className="traffic-hour">
      <button type="button" className="mg-button" aria-label="Previous hour"
        disabled={selected.hour===MIN_HOUR} onClick={()=>move(selected.hour-1)}><ChevronLeft size={18}/></button>
      <output aria-live="polite">
        <b>{timeLabel(selected.hour)}</b> · {parties}
        <small>{selected.open?'Open · '+crew:'If you opened · Currently closed'}</small>
      </output>
      <button type="button" className="mg-button" aria-label="Next hour"
        disabled={selected.hour===MAX_HOUR-1} onClick={()=>move(selected.hour+1)}><ChevronRight size={18}/></button>
    </div>
  </section>
}

export function Hours({game, change, go}: PanelProps) {
  const {openHour, closeHour} = game
  const locked = game.phase !== 'planning'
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
        <p className="mg-copy">{locked ? 'Adjust hours tomorrow before opening.' : 'Repeats daily until you change it.'}</p>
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
    <Traffic key={openHour+'-'+closeHour} game={game}/>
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
  const promoted=game.products.find(p=>p.enabled&&p.special)??game.products.find(p=>p.enabled)
  const paper=({office:'#344454',loyalty:'#25413b',social:'#ead0c7'} as Record<string,string>)[id]??'#f1ddae'
  const heading=id==='loyalty'?'Come again':id==='social'?promoted?.name:id==='office'?'Coffee run':'Now brewing'
  return <div className={'proof-print '+id} aria-hidden="true">
    <Logo brand={game.brand} size={58} paper={paper}/>
    <div>
      <b>{game.brand.name}</b>
      <span>{heading??'Join us for coffee'}</span>
      {id==='loyalty'?<i>{Array.from({length:6},(_,n)=><em key={n}/>)}</i>:
       <small>{timeLabel(game.openHour)} – {timeLabel(game.closeHour)}</small>}
    </div>
  </div>
}

export function Marketing({game, change, go}: PanelProps) {
  const [selected, select]=useState('')
  const featured=campaigns.find(c=>c.id===selected)??campaigns.find(c=>!game.campaigns.some(p=>p.id===c.id))??campaigns[0]
  const estimates=campaigns.map(c=>campaignEstimate(game,c))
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
