import {onRota,resting} from './week'
import {calledIn} from './callOut'
import {workedHours,shiftWage} from './payroll'
import {MAX_STAFF} from './catalog'
import {cents,planningOnly,log} from './common'
import type {Employee,Game,Result} from './types'

// Wages cover all booked hours even after an early close. For fatigue,
// record time actually spent on shift in quarter hours, including approved
// extensions. A ticket carried past clock-out is paid separately.
export function recordAttendance(g:Game){
  for(const e of g.staff){
    if(!onRota(g,e)&&!calledIn(g,e))continue
    const worked=workedHours(g,e,g.time)
    if(worked>0)(g.today.hours??={})[e.id]=worked
  }
}

export function longShifts(g:Game,e:Employee){
  let streak=0
  for(let i=g.history.length-1;i>=0&&streak<6;i--){
    const day=g.history[i]
    if(day.day===g.day)continue
    if((day.hours?.[e.id]??0)<7.5)break
    streak++
  }
  return streak
}

// Repeated long shifts move the usual late-shift slowdown up, by at
// most one hour. Even one lighter day resets it. Older saves start fresh.
export function steadyHours(g:Game,e:Employee){
  const today=g.today.relief
  if(today?.id===e.id&&!today.keep)return 5
  const prior=g.history.at(-1)
  if(prior?.relief?.id===e.id&&!prior.relief.keep&&prior.hours?.[e.id])return 6
  const streak=longShifts(g,e)
  return streak>=6?4:streak>=4?4.5:5
}

interface Cover {id:string;start:number;end:number;trial?:true}
export interface Request {
  id:string
  start:number // hours away from an edge of the shift
  end:number
  story:number
  late:boolean // starts later, otherwise leaves early
  keep?:true // stayed with original rota
  cover?:Cover // unadjusted hours of the substitute
}

// Keep each life consistent. Whether the shop opens at dawn or after
// lunch, the request works against the person's actual shift.
const notes:Record<string,readonly [boolean,string][]>={
  jo:[
    [false,'I’m helping mark the course for our club run. Could I leave early?'],
    [true,'My running group’s doing the hill route. Could I start a bit later?'],
    [false,'We’re sorting race numbers at the track. Could I finish early?'],
  ],
  mei:[
    [true,'I’m taking Dad to the station. Could I come in later?'],
    [false,'Could I head out early? I’m cooking for Dad and his friends.'],
    [true,'Dad needs a hand with his balcony garden. Could I start later?'],
  ],
  theo:[
    [true,'My bike’s in the shop and I’ll need two buses. Could I start later?'],
    [false,'Could I finish early? I’ve got a spot in the bike repair class.'],
    [false,'It’s my turn to help at the bike co-op. Could I clock out early?'],
  ],
  ria:[
    [false,'Could I leave a little early? My sister needs help setting up her stall.'],
    [true,'Could I help my sister unload at the market before I come in?'],
    [true,'My sister’s on her own at the flower stall. Could I start later?'],
  ],
  sam:[
    [true,'I’m glazing the last of my bowls at the studio. Could I come in later?'],
    [false,'Our kiln’s finally cool enough to unload. Could I head out early?'],
    [false,'The studio’s holding a mug sale. Could I finish early to set up?'],
  ],
}

export function reliefRequest(g:Game){
  if(g.phase!=='planning'||g.today.relief||g.today.referral||g.day<5)return
  // One note per shop every four days at most. Rotate between people who
  // qualify. Declining or just opening is always fine.
  const recent=g.history.slice(-24).reverse()
  if(recent.slice(0,3).some(day=>day.relief))return
  const since=(e:Employee)=>{
    const i=recent.findIndex(day=>day.relief?.id===e.id)
    return i<0?25:i
  }
  const person=g.staff.filter(e=>onRota(g,e)&&e.endHour-e.startHour>=8&&longShifts(g,e)>=4)
    .sort((a,b)=>since(b)-since(a)||longShifts(g,b)-longShifts(g,a))[0]
  if(!person)return
  const {id,startHour:a,endHour:b}=person
  const last=recent.find(day=>day.relief?.id===id)?.relief
  const variants=notes[id]
  const story=last?(last.story+1)%variants.length:0
  const [late,line]=variants[story]
  const hours=b-a===10?3:2 // still a shorter day on a ten-hour run
  const request:Request={id,start:late?a:b-hours,end:late?a+hours:b,late,story}
  const room=g.staff.filter(e=>e.hired).length<MAX_STAFF
  const choices=g.staff.flatMap(other=>{
    if(other===person||resting(g,other))return []
    const {start,end}=request
    const trial=!other.hired
    if(trial&&!room)return []
    const from=trial?start:Math.min(other.startHour,start)
    const to=trial?end:Math.max(other.endHour,end)
    const extra=to-from-(trial?0:other.endHour-other.startHour)
    // Never extend through a gap, past ten hours, or when already covered.
    if(to-from>10||extra<1||extra>hours)return []
    const cost=cents(shiftWage(g,other,to-from)-(trial?0:shiftWage(g,other)))
    return [{person:other,trial,from,to,extra,cost}]
  }).sort((a,b)=>Number(a.trial)-Number(b.trial)||a.cost-b.cost)
  const savings=cents(shiftWage(g,person)-shiftWage(g,person,b-a-hours))
  const confirm=JSON.stringify([g.day,request,choices.map(q=>[q.person.id,q.from,q.to,q.trial,q.cost])])
  return {person,request,line,hours,choices,savings,confirm}
}

export function coverLocked(g:Game,id:string){
  const r=g.today.relief
  return !!r&&!r.keep&&g.phase!=='report'&&(r.id===id||r.cover?.id===id)
}

export function trialShift(g:Game,id:string){
  const cover=g.today.relief?.cover
  return !!cover?.trial&&cover.id===id&&g.phase!=='report'
}

export function arrangeCover(g:Game,id:string,confirm:string):Result{
  const offer=reliefRequest(g)
  if(!offer||confirm!==offer.confirm)return 'Shifts changed. Check the request again.'
  const {person,request,choices}=offer
  if(id==='keep'){
    g.today.relief={...request,keep:true}
    return null
  }
  if(id!=='owner'){
    const choice=choices.find(c=>c.person.id===id)
    if(!choice)return 'Choose an available teammate.'
    const {person:sub,trial,from,to}=choice
    request.cover={id,start:sub.startHour,end:sub.endHour,...(trial?{trial:true}:{})}
    sub.hired=true
    sub.startHour=from
    sub.endHour=to
  }
  if(request.late)person.startHour=request.end
  else person.endHour=request.start
  g.today.relief=request
  return null
}

// No modal or penalty for skipping the note. Save the original rota for
// the cooldown just as if the player had chosen to keep today's shift.
export function openRota(g:Game){
  const offer=reliefRequest(g)
  if(offer)g.today.relief={...offer.request,keep:true}
}

export function restoreRota(g:Game){
  const request=g.today.relief
  if(!request||request.keep)return
  const person=g.staff.find(e=>e.id===request.id)!
  if(request.late)person.startHour=request.start
  else person.endHour=request.end
  const cover=request.cover
  if(cover){
    const sub=g.staff.find(e=>e.id===cover.id)!
    sub.hired=!cover.trial
    sub.startHour=cover.start
    sub.endHour=cover.end
  }
  if(g.phase!=='planning')log(g,person.name+' is back on the regular shift tomorrow.')
}

export function undoCover(g:Game):Result{
  const error=planningOnly(g)
  if(error)return error
  if(!g.today.relief)return 'There is no cover to undo.'
  restoreRota(g)
  delete g.today.relief
  return null
}
