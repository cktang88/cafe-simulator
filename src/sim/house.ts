import {onTheWay} from './phone'
import {clearReady,leaveDishes} from './clearing'
import {departing} from './party'
import { floorNotes, focusSpot } from './tables'
export {preferenceRoll} from './common'
import {adjustReputation,clamp,log,preferenceRoll} from './common'
import type {Activity, Game, Guest, House, Result} from './types'

export const defaultHouse: Readonly<Required<House>> = Object.freeze({
  service:'both',laptops:'always',tables:0,calls:'inside',sound:'social',music:'soft',sharing:'shared',complaints:'remake',clearing:'team',
})
const options: {[K in keyof House]-?: Required<House>[K][]} = {
  service:['both','here','takeaway'],laptops:['always','offPeak','never'],
  tables:[0,45,90],calls:['inside','outside'],sound:['social','quiet'],sharing:['private','shared','open'],
  complaints:['remake','credit'],clearing:['team','return'],music:['off','soft','lively'],
}
export const activities:Activity[]=['laptop','phone','call','chat','read','break']
export function validHouse(h:House):boolean{
  return !!h && typeof h==='object' && Object.getPrototypeOf(h)===Object.prototype &&
    Object.keys(h).every(key=>Object.hasOwn(options,key)) &&
    (Object.keys(options) as (keyof House)[]).every(k=>
      ((k==='sharing'||k==='complaints'||k==='clearing'||k==='music')&&!Object.hasOwn(h,k))||Object.hasOwn(h,k)&&(options[k] as unknown[]).includes(h[k]))
}
export function setHouse(g:Game,patch:Partial<House>):Result{
  if(g.event||g.phase==='closing'||g.phase==='report')return 'Update your house rules between orders or before opening.'
  const next={...defaultHouse,...g.house,...patch}
  if(!validHouse(next))return 'Choose one of the posted house rules.'
  const before=g.phase==='open'?atmosphere(g).noise:1
  g.house=next
  // Ending a call is permanent. A later change to the sign cannot
  // reconnect the same caller in the middle of a conversation.
  if(next.calls==='outside'){
    for(const q of [...g.guests,...g.orders])if(q.activity==='call')q.activity='phone'
  }
  if(g.phase==='open'&&(before!==atmosphere(g).noise||g.guests.some(q=>q.noiseAt!==undefined)))respondToNoise(g)
  return null
}

export function allowsLaptops(g:Game,minutes=g.time):boolean{
  const rule=g.house?.laptops??'always'
  return rule==='always'||(rule==='offPeak'&&(minutes<480||minutes>=600&&minutes<720||minutes>=840))
}

export function activityNow(g:Game,guest:Guest):Activity{
  if(guest.shortened)return 'break'
  const activity=guest.activity??(guest.party>1?'chat':'break')
  if((activity==='laptop'||activity==='read')&&guest.until-g.time<3)return 'break'
  if(activity==='call'&&(g.house?.calls==='outside'||g.time>=(guest.since??g.time)+6+guest.portrait%5))return 'phone'
  return activity
}

export function atmosphere(g:Game){
  const quiet=g.house?.sound==='quiet'
  let conversations=0,calls=0,laptops=0,seated=0
  for(const guest of g.guests){
    const action=activityNow(g,guest)
    seated+=guest.party
    if(action==='chat')conversations+=Math.max(1,guest.party-1)*(guest.lowVoices?.27:1)
    if(action==='call')calls++
    if(action==='laptop')laptops++
  }
  const queue=g.orders.reduce((n,o)=>n+Number(!onTheWay(g,o)),0)
  const prep=g.orders.filter(o=>o.status==='making').length
  const reflect=floorNotes(g.decor).reflect
  const voices=((conversations+.32*queue)*(quiet?.51:1)+calls*1.22)*reflect
  // Soft music retains the original room balance. Keep the player's
  // personal listening preferences entirely separate from guest comfort.
  const music=g.house?.music==='lively'?.105:g.house?.music==='off'?-.035:0
  const level=(.16*seated+.44*queue+1.5*voices+1.34*prep*reflect+.23*laptops)/9+music*reflect
  const noise=clamp(level,0,1)
  const label=noise<.18?'Quiet':noise<.4?'Low hum':noise<.71?'Lively':'Loud'
  return {seated,queue,voices,conversations,laptops,calls,prep,level,noise,label}
}

export function intention(g:Game,name:string,persona:string,party:number):Activity{
  if(party>1)return 'chat'
  const r=preferenceRoll(name,g.day*191)
  if(persona==='Freelancer'&&r<.84||persona==='Student'&&r<.61)return 'laptop'
  if(persona==='Student'&&r<.89)return 'read'
  if(r<.135||persona==='Freelancer'&&r>.91)return 'call'
  if(r<.45)return 'phone'
  return r<.68?'read':'break'
}

// Guests who came to work care most about conversation volume. Friends
// usually stay longer than the same people dropping in for a quick cup.
export function seatingTime(persona:string,activity:Activity,variation:number,tableLimit=0,comfort=1){
  const base=activity==='laptop'?(persona==='Freelancer'?98:78):
    activity==='chat'?41:activity==='read'?48:activity==='phone'?23:
    persona==='Commuter'||persona==='Shift worker'?14:31
  const stay=base*(.65+variation*.75)*comfort
  // The visit starts at collection. Even a quick break needs time to
  // carry the tray across a full room, pull out a chair and drink.
  // Use the same minimum in live play and simulations through closing.
  return Math.min(Math.max(15,stay),tableLimit||180)
}

// Allow someone handed a ceramic cup a few minutes to finish it. Otherwise
// people plan their own departures before the doors close. Key this to
// the customer so neither a forecast nor a reload changes their plan.
export function seatUntil(g:Game,customer:string,stay:number){
  const doors=g.today.lastCall??g.closeHour*60
  const finish=g.time+8+5*preferenceRoll(customer,58)
  const leaveBy=doors-1-7*preferenceRoll(customer,59)
  return Math.min(g.time+stay,Math.max(finish,leaveBy))
}

function cutShort(g:Game,guest:Guest,reason:string){
  const i=guest.ratingIndex
  if(i===undefined)return
  const rating=g.today.ratings[i]
  const revised=Math.max(1,rating-1)
  g.today.ratings[i]=revised
  g.visits[guest.customer].rating=revised
  adjustReputation(g,(revised-rating)*.024)
  if(guest.feedback)guest.feedback=reason
}

// With an unannounced early close the people already seated had counted
// on the published hours. Let them finish while final tickets are made.
export function lastCall(g:Game){
  g.today.lastCall=g.time
  for(const guest of g.guests){
    delete guest.noiseAt
    const until=seatUntil(g,guest.customer,guest.until-g.time)
    if(!guest.shortened&&guest.until>until+12){
      const working=guest.activity==='laptop'
      cutShort(g,guest,working?'Had to pack up my work. They closed earlier than posted.':
        'We were just settling in when they called time early.')
      log(g,guest.customer+(working?' starts saving their work. “I thought I had more time.”':
        ' checks the posted hours. “Oh, you’re closing early?”'))
    }
    guest.until=until
  }
}

function distracted(g:Game,guest:Guest,noise:number){
  return noise>=.51&&focusSpot(g,guest,noise).noise>=.66+.26*preferenceRoll(guest.customer,52)
}

// Give a table time to recover after grinding or a loud call. A change
// in house rules during this interval can still save the visit.
export function respondToNoise(g:Game){
  if(!g.guests.length)return
  const {noise}=atmosphere(g)
  for(const guest of g.guests){
    const activity=activityNow(g,guest)
    const working=activity==='laptop'||activity==='read'
    if(!working&&guest.noiseAt===undefined)continue
    if(!working||g.today.lastCall!==undefined||!distracted(g,guest,noise)){
      // They can hear a change made elsewhere, even after a check-in.
      // Keep the action (e.g. glasses to clear) and update the reply.
      if(working&&guest.noiseAt!==undefined&&guest.attention&&g.today.lastCall===undefined){
        guest.attention.line=activity==='laptop'?'It’s quieter now. I can get back to work.':
          'It’s settled down. I can get back to my book.'
      }
      delete guest.noiseAt
      continue
    }
    const at=guest.noiseAt??g.time+4.5+3*preferenceRoll(guest.customer,53)
    const packUp=Math.max((guest.since??0)+15,at+8+9*preferenceRoll(guest.customer,54))
    if(guest.until<packUp+4){
      delete guest.noiseAt
      continue
    }
    if(g.time<at){
      if(guest.noiseAt===undefined&&guest.attention){
        guest.attention.line=activity==='laptop'?'I’m finding it hard to work with all the noise.':
          'I’ve read this line three times now. It’s getting loud.'
      }
      guest.noiseAt=at
      continue
    }
    delete guest.noiseAt
    guest.until=packUp
    guest.shortened=true
    if(guest.attention)guest.attention.line=activity==='laptop'?'I’ll finish up at home. It’s too loud to work.':
      'It’s hard to read in here. I’m going to head out.'
    cutShort(g,guest,activity==='laptop'?
      'I had to find a quieter spot to work.':'The room filled up. I couldn’t hear myself think.')
    log(g,guest.customer+(activity==='laptop'?' starts packing up. “I need a quieter place to work.”':' closes their book. “It’s hard to read in here.”'))
  }
}

// A check-in can change the posted rules, just as the sound controls do.
// Preview only the affected part of the room mix. Moving calls outside
// goes through activityNow, so a preview never hangs up a real call.
const quieter=[
  {id:'soft',rule:{music:'soft'},label:'Soft music',offer:'I’ll turn the café speakers down.'},
  {id:'quiet',rule:{sound:'quiet'},label:'Quiet voices',offer:'I’ll ask everyone to keep it down.'},
  {id:'off',rule:{music:'off'},label:'Music off',offer:'I’ll switch the speakers off.'},
  {id:'outside',rule:{calls:'outside'},label:'Calls outside',offer:'I’ll ask people to take calls outside.'},
] as const
type QuietChoice=typeof quieter[number]

export function quieterRoom(g:Game,guest:Guest):QuietChoice|undefined{
  if(guest.noiseAt===undefined||g.event||g.phase!=='open'||!g.guests.includes(guest))return
  const house={...defaultHouse,...g.house}
  // Compare levels before clipping to the meter. During a rush it
  // can take more than one change to bring a table back into range.
  const current=atmosphere(g).level
  let best:QuietChoice|undefined,lowest=current
  for(const choice of quieter){
    if(choice.id==='soft'&&house.music!=='lively')continue
    const preview={...g,house:{...house,...choice.rule}}
    const {noise,level}=atmosphere(preview)
    if(level>=current)continue
    // Prefer the first small change that works. When the room is
    // still busy, offer the largest single improvement honestly.
    if(!distracted(preview,guest,noise))return choice
    if(level<lowest){best=choice;lowest=level}
  }
  return best
}

// Process departures once, including guests still in their seats when a
// shift closes. Payment, tips and inventory were settled at the counter.
export function leaveTables(g:Game,close=false){
  if(close){
    delete g.clearing
    // The owner can clean up while guests finish. Roll these last few
    // minutes into the receipt in departure order, without extra clicks.
    // Older saves can still have guests expecting another hour here.
    g.guests.sort((a,b)=>a.until-b.until)
  }else clearReady(g)
  const end=Math.min(g.time+13,g.closeHour*60+100)
  g.guests=g.guests.filter(q=>{
    if(!close&&q.until>g.time)return true
    if(close)g.time=Math.max(g.time,Math.min(q.until,end))
    else {departing(g,q);leaveDishes(g,q)}
    if(q.feedback&&q.ratingIndex!==undefined){
      log(g,q.customer+' · '+g.today.ratings[q.ratingIndex]+'★ “'+q.feedback+'”','review')
    }
    return false
  })
  if(close)delete g.departures
}
