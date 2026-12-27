import {useLayoutEffect,useRef,useState} from 'react'
import {ChevronDown} from 'lucide-react'
import {setDaysOff,weekday,type Employee} from '../sim'
import {weeklyWage} from '../sim/payroll'
import {resting,shiftsPerWeek,weekdays} from '../sim/week'
import {cash,type PanelProps} from './common'
import './workingWeek.css'

export function WorkingWeek({game:g,person:p,change}:Pick<PanelProps,'game'|'change'>&{person:Employee}){
  const [open,toggle]=useState(false)
  const card=useRef<HTMLDivElement>(null)
  const off=p.daysOff??[]
  const today=(g.day-1)%7
  const shifts=shiftsPerWeek(p)
  const refresh=(days:number[])=>change(()=>setDaysOff(g,p.id,days))
  const next=weekdays.map(day=>day+1).find(day=>!off.includes((today+day)%7))
  const pattern=shifts===7?'Every day':!shifts?'No shifts':
    shifts===5&&off[0]===5?'Weekdays':shifts===2&&off[4]===4?'Weekends':shifts+' days a week'
  const hours=shifts*(p.endHour-p.startHour)
  const wage=weeklyWage(p.wage,hours)
  const back=resting(g,p)&&next?'Back '+weekday(g.day+next):''
  useLayoutEffect(()=>{
    if(open)card.current?.scrollIntoView({block:'nearest'})
  },[open])
  return <div ref={card} className="working-week">
    <button type="button" aria-expanded={open} className="rota-toggle" onClick={()=>toggle(!open)}>
      <span>{pattern}</span>
      <small>{hours}h · {cash(wage)}/week</small>
      <ChevronDown size={15} aria-hidden/>
    </button>
    {open&&<div className="working-days">
      <div role="group" aria-label={p.name+' working days'} className="week-keys">
        {weekdays.map(day=>{
          const selected=!off.includes(day)
          const name=weekday(day+1)
          return <button type="button" key={day} aria-label={name} aria-pressed={selected}
            aria-current={day===today?'date':undefined}
            onClick={()=>refresh(selected?[...off,day]:off.filter(n=>n!==day))}>
            {name.slice(0,2)}
          </button>
        })}
      </div>
      <p aria-live="polite">{shifts?<>Shaded days repeat weekly. {back||weekday(g.day)+' today.'}</>:
        <>All days off. Tap a workday to bring {p.name.split(' ')[0]} back.</>}</p>
      {hours>40&&<p>{hours-40}h at time and a half · {cash(wage-hours*p.wage)} extra in a full week.</p>}
      <div role="group" aria-label="Schedule presets" className="shift-options">
        <button type="button" aria-pressed={!off.length} onClick={()=>refresh([])}>Daily</button>
        <button type="button" aria-pressed={pattern==='Weekdays'} onClick={()=>refresh([5,6])}>Mon–Fri</button>
        <button type="button" aria-pressed={pattern==='Weekends'} onClick={()=>refresh([0,1,2,3,4])}>Sat–Sun</button>
      </div>
    </div>}
  </div>
}
