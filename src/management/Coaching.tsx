import {onRota,resting} from '../sim/week'
import {useLayoutEffect,useRef,useState} from 'react'
import {BadgeCheck,ChevronDown,Coffee,ReceiptText,GlassWater} from 'lucide-react'
import {coach,type Game,type Employee,type Skill} from '../sim'
import {canTeach,practiceLimit,signOff,skillNames,skills,teacherName,trained} from '../sim/coaching'
import {drinkStation} from '../sim/equipment'
import {customerPortrait} from '../sim/customers'
import {guestPhoto} from '../guestPhoto'
import type {PanelProps} from './common'
import './coaching.css'

const pitch:Record<string,string>={
  jo:'I love an early rush. I can teach the coffee bar.',
  mei:'I remember names and orders. Let me teach the till.',
  theo:'I’m new here. I learn fastest on my first order.',
  ria:'I ran a shift at my last place. I can teach any station.',
  sam:'I can show the team how to whisk matcha and prep cold drinks.',
}
export function Application({person:p}:{person:Employee}){
  const signed=skills.filter(s=>trained(p,s))
  return <p className="mg-copy application-note">{signed.length?
    'Trained here · '+signed.map(s=>skillNames[s]).join(', '):
    '“'+(pitch[p.id]??p.bio)+'”'}</p>
}

const tasks={
  coffee:{icon:Coffee,items:'Coffee except cold brew',result:'12% faster prep, fewer remakes'},
  drinks:{icon:GlassWater,items:'Matcha, teas, cold brew & other drinks',result:'12% faster prep, fewer remakes'},
  counter:{icon:ReceiptText,items:'Every walk-in',result:'24% faster checkout, warmer service'},
}
type Props={game:Game;person:Employee}
function partner(g:Game,e:Employee,skill:Skill){
  const station=skill==='coffee'?'espresso':'prep'
  if(skill!=='counter'&&!g.products.some(p=>p.enabled&&p.temp&&drinkStation(p)===station))
    return 'List a matching drink to get started.'
  if(resting(g,e))return 'Practice resumes on the next working day.'
  const mentors=g.staff.filter(c=>onRota(g,c)&&c!==e&&canTeach(c,skill)&&c.learning!==skill)
  const here=mentors.find(c=>c.startHour<e.endHour&&c.endHour>e.startHour)
  if(here)return teacherName(g,here.id)+' can demonstrate for a bonus stamp.'
  if(mentors.length)return 'Overlap shifts with '+teacherName(g,mentors[0].id)+' for demonstrations.'
  return 'Hand prep at 80% or better can earn a bonus stamp.'
}

export function ShiftNote({game:g,person:p}:Props){
  const prior=g.phase==='planning'
  const day=prior?g.history.at(-1):g.today
  const note=day?.welcomes?.[p.id]
  if(!note)return null
  const action=note.kind==='usual'?'Remembered':note.kind==='switch'?'New order for':'Checked back with'
  return <div className="crew-note">
    <img src={guestPhoto(customerPortrait(note.customer)!,note.customer)} alt=""/>
    <div>
      <small>{prior?'Yesterday':'Today'} · {note.count} familiar {note.count===1?'face':'faces'}</small>
      <p>{action} {note.customer} · {note.drink}{note.modifier?', '+note.modifier.toLowerCase():''}</p>
    </div>
  </div>
}

function Progress({person:p,skill}:{person:Employee,skill:Skill}){
  const value=p.practice?.[skill]??0
  return <div className="practice-stamps" role="meter" aria-label={skillNames[skill]+' practice'}
    aria-valuemin={0} aria-valuemax={signOff} aria-valuenow={value}>
    {Array.from({length:signOff},(_,i)=><i aria-hidden key={i} data-filled={i<value||undefined}/>)}
    <b>{value} / {signOff}</b>
  </div>
}

export function LivePractice({game:g,person:p}:Props){
  const row=g.today.lessons?.[p.id]
  const skill=p.learning??row?.skill
  if(!skill)return null
  const caption=row?.finished?'Signed off':row?.observed?'Watched '+teacherName(g,row.teacher!)+' · up next':
    row?.served===practiceLimit?'Practice complete today':row?.teacher?'Learned from '+teacherName(g,row.teacher):'Practicing'
  return <div className="crew-live-lesson">
    <small>{skillNames[skill]} · {caption}</small>
    <Progress person={p} skill={skill}/>
  </div>
}

export function Coaching({game:g,person:p,change}:Props&Pick<PanelProps,'change'>){
  const [open,toggle]=useState(false)
  const area=useRef<HTMLDivElement>(null)
  const before=g.history.at(-1)?.lessons?.[p.id]
  const completed=skills.filter(s=>trained(p,s))
  const all=completed.length===skills.length
  const active=p.learning
  const focus=active??before?.skill??skills.find(s=>!trained(p,s))??'coffee'
  const heading=all?'All stations signed off':active?skillNames[active]+' practice':
    before?.finished?skillNames[before.skill]+' signed off':'Coach on shift'
  const tag=active?(p.practice?.[active]??0)+' / '+signOff:all?'Can teach all':before?.finished?'Can teach':'No fee'
  useLayoutEffect(()=>{
    if(open)area.current?.scrollIntoView({block:'nearest'})
  },[open,active])
  return <div className="crew-lesson" ref={area}>
    <button type="button" className="crew-lesson-open" aria-expanded={open} onClick={()=>toggle(!open)}>
      <strong>{heading}</strong><small>{tag}</small><ChevronDown size={15}/>
    </button>
    {open&&<div className="crew-practice">
      <div className="crew-subjects" role="group" aria-label="Choose a practice station">
        {skills.map(k=>{
          const done=trained(p,k)
          const Icon=done?BadgeCheck:tasks[k].icon
          return <button key={k} type="button" aria-pressed={active===k} disabled={done}
            title={done?'Signed off at '+skillNames[k]:tasks[k].items}
            onClick={()=>change(()=>coach(g,p.id,k))}>
            <Icon size={17} aria-hidden/>{skillNames[k]}{done&&<small>Signed off</small>}
          </button>
        })}
      </div>
      <div aria-live="polite">
        {(active||before?.finished)&&<>
          <Progress person={p} skill={focus}/>
          <p className="crew-target">{tasks[focus].items} · {tasks[focus].result}</p>
        </>}
        {!all&&<p className="mg-copy">{active?
          'Allow about 30 seconds extra. Up to four clean 4★ or better orders earn stamps each shift.':
          'Pick a station to practice on real tickets. It takes a little longer now. Twelve stamps unlock a skill for good.'}</p>}
        {active&&<p className="mg-copy">{partner(g,p,active)}</p>}
        {before?.teacher&&before.demonstrations>0&&<p className="mg-copy">
          Yesterday · {before.demonstrations} bonus {before.demonstrations===1?'stamp':'stamps'} with {teacherName(g,before.teacher)}.
        </p>}
      </div>
      {active&&<button type="button" className="mg-link" onClick={()=>change(()=>coach(g,p.id))}>Pause practice · keep stamps</button>}
    </div>}
  </div>
}
