import {
  BriefcaseBusiness, Check, GraduationCap, Heart, MessagesSquare, Newspaper, UserPlus,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  breakEven, campaigns, fire, forecast, hire, launchCampaign, MAX_HOUR, MAX_STAFF, MIN_HOUR, onDuty,
  projectedWages, schedule, setHours, train, TRAIN_COST, weekday, type Employee, type Game, type Role,
} from '../sim'
import { cash, LinkButton, Meter, Metric, percent, Picker, timeLabel, type PanelProps } from './common'
import './operations.css'

const roles: {id: Role; name: string; description: string}[] = [
  {id:'barista', name:'Barista', description:'30% faster on drinks.'},
  {id:'cashier', name:'Cashier', description:'40% faster on other orders and helps upsell.'},
  {id:'all-rounder', name:'All-rounder', description:'12% faster on every kind of order.'},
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
  return <article className="mg-card mg-stack mg-staff-card" aria-label={name} data-person={id}>
    <div className="mg-row">
      <img className="mg-monogram" src={import.meta.env.BASE_URL+'people/staff-portrait'+game.staff.indexOf(person)+'.webp'} alt=""/>
      <div className="mg-grow">
        <h3>{name}</h3>
        <div className="mg-copy">{cash(wage)}/h · {hired ? person.served + ' served' : roles.find(r => r.id === role)?.name}</div>
      </div>
      {onDuty(game, person) && <span className="mg-badge">On duty</span>}
    </div>
    <p className="mg-copy">{person.bio}</p>
    <div className="mg-grid mg-pair">
      {[['Speed',person.speed],['Hospitality',person.hospitality]].map(([stat,value]) =>
        <div className="mg-stack mg-tight" key={stat}>
          <div className="mg-between mg-small"><span>{stat}</span><strong>{value}</strong></div>
          <Meter name={stat + ' score'} value={Number(value) / 100}/>
        </div>)}
    </div>
    {hired ? <>
      <hr className="mg-rule"/>
      <div className="mg-stack mg-tight">
        <Picker name="Role" value={role} options={roles} disabled={locked} onChange={job => assign(startHour, endHour, job as Role)}/>
        <small>{roles.find(r => r.id === role)?.description}</small>
      </div>
      <div className="mg-grid mg-pair">
        <HourPicker name="Start" min={game.openHour} max={game.closeHour - 1} value={startHour} disabled={locked}
          onChange={hour => assign(hour, Math.max(hour + 1, Math.min(endHour, hour + 10)))}/>
        <HourPicker name="Finish" min={startHour + 1} max={Math.min(startHour + 10, game.closeHour)} value={endHour}
          disabled={locked} onChange={hour => assign(startHour, hour)}/>
      </div>
      <div className="mg-between">
        <small>{endHour - startHour}h shift</small>
        <strong>{cash((endHour - startHour) * wage)} wages</strong>
      </div>
      {!locked && <>
        <button type="button" className="mg-button" data-purchase onClick={() => change(() => train(game, id))}
          disabled={trained || trainedToday || game.money < TRAIN_COST}>
          <GraduationCap size={17}/>{trained ? 'Fully trained' : trainedToday ? 'Trained today' : `Train both skills +8 · ${cash(TRAIN_COST)}`}
        </button>
        {confirm ? <div className="mg-between">
          <span className="mg-copy">Let {name.split(' ')[0]} go?</span>
          <div className="mg-row">
            <button type="button" className="mg-button" onClick={() => setConfirm(false)}>Cancel</button>
            <button type="button" className="mg-danger" data-purchase onClick={() => change(() => fire(game, id))}>Dismiss</button>
          </div>
        </div> : <button type="button" className="mg-link mg-warn" onClick={() => setConfirm(true)}>End employment</button>}
      </>}
    </> : <button type="button" className="mg-primary" data-purchase disabled={locked || full} onClick={() => recruit(person)}>
      <UserPlus size={16}/>{full ? 'Team full' : locked ? 'Hire before opening' : `Hire · ${cash((endHour - startHour) * wage)} for ${endHour - startHour}h`}
    </button>}
  </article>
}

export function Staff({game, change, go}: PanelProps) {
  const hired = game.staff.filter(s => s.hired)
  const applicants = game.staff.filter(s => !s.hired)
  const list = useRef<HTMLDivElement>(null)
  const pending = useRef<string | null>(null)
  const recruit = (person: Employee) => {
    change(() => {
      const error = hire(game, person.id)
      if (!error) pending.current = person.id
      return error
    })
  }
  useLayoutEffect(() => {
    if (!pending.current) return
    const newHire = list.current?.querySelector(`[data-person="${pending.current}"]`)
    pending.current = null
    const role = newHire?.querySelector('select')
    role?.focus({preventScroll: true})
    newHire?.scrollIntoView({block: 'nearest'})
    role?.scrollIntoView({block: 'nearest'})
  }, [hired.length])
  return <div className="mg-stack mg-space" ref={list}>
    <div className="mg-between">
      <div className="mg-metrics mg-grow">
        <Metric name="Team">{hired.length} / {MAX_STAFF}</Metric>
        <Metric name="Shift wages">{cash(projectedWages(game))}</Metric>
        <Metric name="Hours">{timeLabel(game.openHour)} – {timeLabel(game.closeHour)}</Metric>
      </div>
      <LinkButton onClick={() => go('hours')}>Store hours</LinkButton>
    </div>
    <p className="mg-callout">Staff automatically make and serve orders on shift. {game.phase === 'planning' ?
      'Set shifts of up to 10 hours. Wages are paid at close.' : 'Hire, train and adjust shifts before opening.'}</p>
    {hired.length > 0 && <div className="mg-grid">
      {hired.map(person => <StaffCard key={person.id} game={game} change={change} person={person} recruit={recruit}/>)}
    </div>}
    <h3>Applicants</h3>
    <div className="mg-grid">
      {applicants.map(person => <StaffCard key={person.id} game={game} change={change} person={person} recruit={recruit}/>)}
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
