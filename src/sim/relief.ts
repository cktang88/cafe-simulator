import type {Employee,Game} from './types'

// Wages cover all booked hours even after an early close. For fatigue,
// record time actually spent on shift in quarter hours, including approved
// extensions. A ticket carried past clock-out is paid separately.
export function recordAttendance(g:Game){
  for(const e of g.staff){
    if(!e.hired)continue
    const worked=Math.floor((Math.min(g.time/60,e.endHour)-e.startHour)*4)/4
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
  const streak=longShifts(g,e)
  return streak>=6?4:streak>=4?4.5:5
}
