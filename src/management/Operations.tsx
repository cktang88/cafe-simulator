import {
  BriefcaseBusiness, Check, GraduationCap, Heart, MessagesSquare, Newspaper, UserPlus,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  breakEven, campaigns, fire, forecast, hire, launchCampaign, MAX_HOUR, MAX_STAFF, MIN_HOUR, onDuty,
  projectedWages, schedule, setHours, train, TRAIN_COST, weekday, type Employee, type Game, type Role,
} from '../sim'
import { cash, LinkButton, Meter, Metric, percent, Picker, timeLabel, type PanelProps } from './common'
import {budgetLeft, extraItems, rushShift} from './shiftPlan'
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

export function Staff({game, change, go}: PanelProps) {
  const hired = game.staff.filter(s => s.hired)
  const applicants = game.staff.filter(s => !s.hired)
  const list = useRef<HTMLDivElement>(null)
  const [selected, select] = useState('')
  const current = hired.find(p=>p.id===selected) ?? hired[0]
  const remaining = budgetLeft(game)
  const cover = !current ? rushShift(game,'') : undefined
  const pending = useRef<string | null>(null)
  const recruit = (person: Employee) => {
    change(() => {
      const error = hire(game, person.id)
      if (!error) {
        pending.current = person.id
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
  return <div className="team-book" ref={list}>
    <div className="staff-cost" role="status">
      <span>{hired.length} of {MAX_STAFF} hired</span>
      <strong>{cash(projectedWages(game))} wages</strong>
      <LinkButton onClick={()=>go('hours')}>{timeLabel(game.openHour)} – {timeLabel(game.closeHour)}</LinkButton>
    </div>
    <p className="mg-copy">{game.phase==='planning' ? 'Staff serve automatically. Shifts run up to 10h, paid at close.' :
      'Change shifts and hire before opening. Staff earn overtime to finish tickets.'}</p>
    {remaining!==null && remaining<0 && <button type="button" className="mg-link mg-warn" onClick={()=>go('finance')}>
      {cash(-remaining)} over today’s budget · Review
    </button>}
    <div className={'crew'+(current?' staffed':'')}>
      {current && <div className="crew-slip">
        {hired.length>1&&<div className="shift-switch" role="group" aria-label="Choose an employee">
          {hired.map(p=><button type="button" key={p.id} aria-pressed={p===current} onClick={()=>select(p.id)}>
            <b>{p.name.split(' ')[0]}</b>
            <span>{timeLabel(p.startHour)}–{timeLabel(p.endHour)}</span>
          </button>)}
        </div>}
        <StaffCard key={current.id} game={game} change={change} person={current} recruit={recruit}/>
      </div>}
      <div className="applicants">
        <h3>Applicants</h3>
        <div className="candidate-list">
          {applicants.map(person => <StaffCard key={person.id} game={game} change={change} person={person} recruit={recruit}/>)}
          {cover && <aside className="shift-note">
            <span className="mg-eyebrow">Cover the rush</span>
            <strong>{timeLabel(cover.start)} – {timeLabel(cover.end)}</strong>
            <p>Give your first hire a shorter shift to help at peak hours.</p>
          </aside>}
        </div>
      </div>
    </div>
  </div>
}

function hoursForecast(game: Game) {
  const values = Array.from({length: MAX_HOUR - MIN_HOUR}, (_, index) => {
    const hour = MIN_HOUR + index
    return {
      hour, expected: forecast(game, hour),
      open: game.openHour <= hour && game.closeHour > hour,
      staff: game.staff.filter(e => e.hired && e.startHour <= hour && hour < e.endHour).length,
    }
  })
  const total = values.reduce((sum, value) => value.open ? sum + value.expected : sum, 0)
  return {values, total}
}

export function Hours({game, change, go}: PanelProps) {
  const {openHour, closeHour} = game
  const {values, total} = hoursForecast(game)
  const peak = values.reduce((a,b) => a.expected > b.expected ? a : b)
  const [hour, setHour] = useState<number | null>(null)
  const selected = values.find(v => v.hour === hour) ?? peak
  const locked = game.phase !== 'planning'
  const set = (start: number, end: number) => change(() => setHours(game, start, end))
  const target = breakEven(game)
  return <div className="mg-stack mg-space">
    <div className="mg-between">
      <div className="mg-stack mg-tight">
        <h3>{weekday(game.day)} · {game.weather}</h3>
        <p className="mg-copy">{locked ? 'Adjust your schedule before opening tomorrow.' : 'This schedule repeats until you change it.'}</p>
      </div>
      <div className="mg-row mg-hours">
        <HourPicker name="Open" min={MIN_HOUR} max={MAX_HOUR - 1} value={openHour} disabled={locked}
          onChange={start => set(start, Math.max(start + 1, closeHour))}/>
        <HourPicker name="Close" min={openHour + 1} max={MAX_HOUR} value={closeHour} disabled={locked}
          onChange={end => set(openHour, end)}/>
      </div>
    </div>
    {!locked && <div className="mg-row mg-wrap mg-presets">
      {[['Breakfast',6,12],['Daytime',7,15],['Afternoon',11,19],['Late',14,22]].map(([label,start,end]) =>
        <button type="button" className="mg-button" key={label} aria-pressed={openHour === start && closeHour === end}
          onClick={() => set(Number(start), Number(end))}>
          {label} · {timeLabel(Number(start))}–{timeLabel(Number(end))}
        </button>)}
    </div>}
    <div className="mg-card mg-stack">
      <div className="mg-between">
        <h3>Foot traffic</h3><span className="mg-badge">Peak around {timeLabel(peak.hour)}</span>
      </div>
      <div className="mg-chart" role="group" aria-label="Expected parties by hour">
        {values.map(v => <button type="button" key={v.hour} className={v.open ? 'mg-open-hour' : ''}
          aria-pressed={v.hour === selected.hour} onClick={() => setHour(v.hour)}
          aria-label={`${timeLabel(v.hour)}, ${v.expected.toFixed(1)} parties, ${v.open ? v.staff + ' staff' : 'closed'}`}>
          <span style={{height:percent(.8 * v.expected / (peak.expected || 1))}}></span>
          <small>{v.hour % 12 || 12}</small>
        </button>)}
      </div>
      <div className="mg-between mg-copy">
        <span>{timeLabel(selected.hour)} · {selected.expected.toFixed(1)} parties expected · {selected.open ? selected.staff + ' staff' : 'Closed'}</span>
        <span>Green bars show open hours</span>
      </div>
    </div>
    <div className="mg-metrics">
      <Metric name="Open">{closeHour - openHour}h</Metric>
      <Metric name="Expected parties">~{Math.round(total)}</Metric>
      <Metric name="Wages">{cash(projectedWages(game))}</Metric>
      <Metric name="Break-even">{Number.isFinite(target) ? `${target} items` : '—'}</Metric>
    </div>
    <div className="mg-between">
      <p className="mg-copy">Changing hours can shorten or move staff shifts. Review coverage after a change.</p>
      <LinkButton onClick={() => go('staff')}>Review shifts</LinkButton>
    </div>
  </div>
}

const channels = {flyers: Newspaper, social: MessagesSquare, loyalty: Heart, office: BriefcaseBusiness}
export function Marketing({game, change, go}: PanelProps) {
  const {total} = hoursForecast(game)
  return <div className="mg-stack mg-space">
    <div className="mg-between">
      <div className="mg-stack mg-tight">
        <h3>Local campaigns</h3>
        <p className="mg-copy">About {Math.round(total)} parties expected across today’s hours. Promotions start immediately.</p>
      </div>
      <LinkButton onClick={() => go('finance')}>Budget</LinkButton>
    </div>
    <div className="mg-grid">
      {campaigns.map(c => {
        const active = game.campaigns.find(p => p.id === c.id)
        const Icon = channels[c.id as keyof typeof channels] ?? Newspaper
        return <article key={c.id} className="mg-card mg-stack mg-campaign">
          <div className="mg-between">
            <div className="mg-row">
              <span className={'mg-monogram mg-campaign-' + c.id}><Icon size={20}/></span>
              <h3>{c.name}</h3>
            </div>
            <span className="mg-badge">+{percent(c.reach)} traffic</span>
          </div>
          <p className="mg-copy">{c.description}</p>
          <div className="mg-between">
            <span>{c.days} days · {cash(c.cost)}</span>
            {active ? <span className="mg-badge"><Check size={14}/> Through day {active.untilDay}</span>
              : <button type="button" className="mg-primary" data-purchase disabled={game.money < c.cost || game.phase === 'closing'}
                  onClick={() => change(() => launchCampaign(game, c.id))}>
                  {game.phase === 'closing' ? 'Available tomorrow' : 'Launch ' + c.name.toLowerCase()}
                </button>}
          </div>
        </article>
      })}
    </div>
    <p className="mg-small">Costs come out of cash once, on launch. Today counts as the first day even if your doors are already open.</p>
  </div>
}
