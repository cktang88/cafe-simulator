import {scheduled,shiftStart} from './callOut'
import {trialShift} from './relief'
import {log,planningOnly} from './common'
import {drinkStation} from './equipment'
import type {Employee,Game,Order,Result} from './types'

export const skills=['coffee','drinks','counter'] as const
export type Skill=typeof skills[number]
export const skillNames={coffee:'Espresso',drinks:'Tea & cold bar',counter:'Register'}
export const signOff=12,practiceLimit=4,demoLimit=2

export interface WorkLesson {
  skill:Skill
  served:number
  demonstrations:number
  teacher?:string // last source, employee ID or player
  observed?:true // bonus pending the student's own clean handoff
  finished?:true
}

export const specialties:Record<string,readonly Skill[]>={jo:['coffee'],mei:['counter'],theo:[],ria:[...skills],sam:['drinks']}
export const trained=(e:Employee,skill:Skill)=>e.practice?.[skill]===signOff
export const canTeach=(e:Employee,skill:Skill)=>specialties[e.id].includes(skill)||trained(e,skill)

export function coach(g:Game,id:string,skill?:Skill):Result{
  const phase=planningOnly(g)
  if(phase)return phase
  const e=g.staff.find(p=>p.hired&&p.id===id)
  if(!e)return 'Hire a teammate first.'
  if(trialShift(g,id))return 'Hire this teammate after the trial to start coaching.'
  if(skill===undefined){delete e.learning;return null}
  if(!skills.includes(skill))return 'Choose a station to practice.'
  if(trained(e,skill))return 'Already signed off at this station.'
  e.learning=skill
  return null
}

export function workStation(g:Game,o:Order){
  const product=g.products.find(p=>p.id===o.items[0].productId)
  return !product?.temp?undefined:drinkStation(product)==='espresso'?'coffee':'drinks'
}

export function practicing(g:Game,o:Order,e:Employee){
  const skill=e.learning
  if(o.preorder||o.patience===48||!skill||(g.today.lessons?.[e.id]?.served??0)>=practiceLimit)return
  return skill==='counter'||skill===workStation(g,o)?skill:undefined
}

const attendance=(g:Game,e:Employee,o:Order)=>scheduled(g,e)&&shiftStart(g,e)<=o.startedAt
const first=(name:string)=>name.split(' ')[0]
export function teacherName(g:Game,id:string){
  return id==='player'?'you':first(g.staff.find(p=>p.id===id)!.name)
}
export function lessonCredit(e:Employee,row:WorkLesson){
  return row.served+row.demonstrations+(e.id==='theo'&&row.served?1:0)
}

// Teaching happens on paid, successful orders. A teammate must be present
// and free to watch. Only their own next successful handoff earns credit.
// Time spent observing cannot fill a skill without doing the work.
export function handoffLesson(g:Game,o:Order,rating:number,worker?:Employee){
  if(o.concern||rating<4||o.preorder||o.patience===48)return
  const studying=worker&&practicing(g,o,worker)
  if(studying&&worker){
    const lessons=g.today.lessons??={}
    const row=lessons[worker.id]??={skill:studying,served:0,demonstrations:0}
    const before=lessonCredit(worker,row)
    row.served++
    if(row.observed){
      delete row.observed
      row.demonstrations++
    }
    const practice=worker.practice??={}
    const points=Math.min(signOff,(practice[studying]??0)+lessonCredit(worker,row)-before)
    practice[studying]=points
    if(points===signOff){
      delete worker.learning
      row.finished=true
      log(g,worker.name+' completed house training at the '+skillNames[studying].toLowerCase()+' station.')
    }
    return
  }
  // Quick prep advances the clock but has no owner technique to show.
  if(!worker&&(o.precision??0)<.8)return
  if(worker&&!attendance(g,worker,o))return
  for(const e of g.staff){
    if(e===worker||!attendance(g,e,o)||!e.learning)continue
    if(worker&&!canTeach(worker,e.learning))continue
    if(g.orders.some(q=>q.assigned===e.id&&q.status==='making'||q.till?.id===e.id&&q.checkoutAt!==undefined)||!practicing(g,o,e))continue
    const lessons=g.today.lessons??={}
    const row=lessons[e.id]??={skill:e.learning,served:0,demonstrations:0}
    if(row.demonstrations>=demoLimit||row.observed)continue
    row.teacher=worker?.id??'player'
    row.observed=true
  }
}
