import {inLine,registerLine,waitPressure} from '../sim/checkout'
import {onRota} from '../sim/week'
import {collectAt,stepToPickup} from './collection'
import {parting} from './goodbye'
import {pickupStand} from './pickup'
import {paymentReader,tapTime} from './contactless'
import {facingPass,passEyeX,pickupMark} from './orderView'
import {carryOrder,type Parcel} from './carryOrder'
import {dressGuest} from './wardrobe'
import {resolveDesign} from '../sim/design'
import * as T from 'three'
import {onDuty,type Game,type Order,type Activity,type Reply} from '../sim'
import {minutesPerSecond} from '../sim/hourClock'
import {activityNow,preferenceRoll} from '../sim/house'
import {character,counterLine} from '../sim/dialogue'
import {cupProblem} from '../sim/cupCheck'
import {atTable,partnerAngle,speaker} from './guestMotion'
import {dispose as clearSetting} from './build'
import {footContact} from './footContact'
import {loading} from './readiness'
import {castClock} from './castClock'
import {automaticDoor} from './doorMotion'
import {approaches,approachingPickup,walkSeconds} from './entrances'
import {crewJobs,beginDuty,equipDuty,type CrewJob} from './crew'
import {staffStep} from './activeCup'
import {dirtyTables} from './usedDishes'
import {placeSetting} from './placeSetting'
import {mealStage} from './snack'
import {finishDrink} from './tableware'
import {makePerson,type Person} from './people'
import type {RoomDaylight} from './windowLight'
import {FloorRoutes,distance,entry,exit,lane} from './castPath'
import {local,type Point,type Pose,type Seat} from './seating'
import type {Lens} from './lens'

type Stage='entering'|'moving'|'waiting'|'lowering'|'seated'|'rising'|'outside'|'finished'
type Goal={kind:'line'|'pickup'|'seat'|'leave'|'work'|'off';at:Pose;seat?:Seat}
type Actor=Pose & {
  key:string; name:string; portrait:number; member:number; staff:boolean; person?:Person; shadow?:ReturnType<typeof footContact>; setting?:T.Group
  service?:ReturnType<typeof placeSetting>; atTable?:number
  order?:Order; priorVisit?:Game['visits'][string]; parcel?:Parcel
  job?:CrewJob;held?:T.Group;holdUntil?:number
  stage:Stage; goal:Goal; route:Point[]; chair?:Seat; elapsed:number
  appear:number; blocked:number; steps:number; stride:number; moving:boolean; seated:number
  pastime?:Activity; clockOffset:number; turningUntil?:number
  reply?:Reply; remedy?:Order['remedy']; issue?:boolean; engaged?:boolean; replyAge:number; replyLength:number
  patience:number; ready:boolean; served:boolean; pickup:boolean; main:boolean; incoming?:boolean
}
type StageView=Pick<Lens,'actors'|'camera'|'quality'|'software'>
// Guests meet the exit lane *inside* the café, so the final steps through
// the door are always forward. Crossing in front of someone entering traps
// both if a large party is already lined up behind them.
const departure:Goal={kind:'leave',at:{x:.357,z:-7.17,yaw:Math.PI}}
const pickup:Goal={kind:'pickup',at:pickupMark}
const kitchen:Goal={kind:'off',at:{x:-4.11,z:2.69,yaw:-Math.PI/2}}
const exitTurn=(p:Point)=>p.z< -6.924&&p.x>-.148&&p.x<.81
const smooth=T.MathUtils.smoothstep
const nearTill=(camera:T.Vector3)=>camera.z>.61&&camera.z<1.64&&Math.abs(camera.x)<.49
const clockedIn=(g:Game)=>g.staff.filter(e=>(g.phase==='planning' && onRota(g,e)) || onDuty(g,e) || g.orders.some(o=>o.assigned===e.id&&o.status==='making'))
const turned=(a:number,b:number,dt:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*(1-Math.exp(-11*dt))

function chooseSeats(pool:Seat[],count:number,g:Game,activity?:Activity):Seat[] {
  let lowest=Infinity,best:Seat[]=[]
  for(const lead of pool) {
    // Keep a party together if possible. A full shared table is a better
    // choice than taking the last chair at each of several small tables.
    const cost=(s:Seat)=>distance(s,lead)+(s.slot===lead.slot?0:8)+
      (s===lead?0:.48*Math.abs(partnerAngle(lead,s)))
    const group=pool.slice().sort((a,b)=>cost(a)-cost(b)).slice(0,count)
    const preferDesk=activity==='laptop'||activity==='read'
    const lap=preferDesk&&!atTable(g.decor.layout[lead.slot]!)?6:0
    const total=group.reduce((sum,s)=>sum+cost(s),lap)+Math.abs(lead.z)*.15+Math.abs(lead.x)*.21
    if(total<lowest){lowest=total;best=group}
  }
  return best
}

function nextStage(a:Actor,stage:Stage) {
  a.stage=stage
  a.elapsed=0
  a.blocked=0
}

// Actor lifetimes span the ticket, visit and walk back out. Simulation
// identity and sales stay in the game. This module owns only visual state.
export function createCast(l:StageView,g:Game,seats:Seat[],load=makePerson,field?:RoomDaylight) {
  const design=resolveDesign(g.decor.theme,g.decor.design)
  const floor=new FloorRoutes(g.decor.layout,g.decor.pieces,design.foliage)
  const people=new Map<string,Actor>(), tables=new Map<string,Seat[]>()
  const leaves=['arrivals','departures'].map((name,i)=>automaticDoor(l.actors.getObjectByName(name),i?1:-1))
  const direction=new T.Vector3(),lastLens=new T.Vector3()
  const stand=pickupStand(l.actors,g)
  const resets=dirtyTables(l.actors,g,seats)
  const elapsed=castClock()
  const forecast=approaches()
  let now=0,nextEntrance=0,nextShift=0,retryAt=Infinity,alive=true,dirty=true,initial=true,signature=''
  let reducedClock=0,lastMinute=g.time
  const terminal=paymentReader(l.actors)
  let atTill:Order|undefined, paying:Actor|undefined, tap=0
  let previousLine:Order[]=[], receipted:Order[]=[], lastTicket:Order|undefined
  let registerQueue:string[]=[]

  function startPath(a:Actor) {
    nextStage(a,'moving')
    const {goal}=a
    const at=goal.seat?floor.beside(goal.seat):goal.at
    if(a.staff) {
      // Carry on along the clear side of the bench. Only swing into
      // the aisle if a colleague is working across the intended walk.
      const behind=(p:Point)=>Math.abs(p.z-at.z)<.62&&
        p.x>Math.min(at.x,a.x)-.15&&p.x<Math.max(at.x,a.x)+.15
      const pass=Math.abs(a.x-at.x)>.99&&Math.abs(a.z-at.z)<.68&&
        [...people.values()].some(b=>b!==a&&b.staff&&b.appear<=now&&(behind(b)||behind(b.goal.at)))
      a.route=pass?[{x:(a.x+at.x)/2,z:2.04},at]:[at]
    } else if(goal.kind==='leave' && a.x<.09 && a.z> -1.25) {
      const yieldToLine={x:.38,z:-1.08}
      a.route=[yieldToLine,...floor.route(yieldToLine,at)]
    } else if(goal.seat && a.z< -7.05 && a.x<.13 && at.x>0){
      // A companion joining a table by the front window must clear the
      // sill before turning across the stream of departing guests.
      const throughDoor={x:-.31,z:-6.69}
      a.route=[throughDoor,...floor.route(throughDoor,at)]
    } else {
      a.route=floor.route(a,at)
    }
  }

  function assign(a:Actor,goal:Goal) {
    if(a.goal.kind===goal.kind && distance(a.goal.at,goal.at)<.01 && a.goal.seat===goal.seat)return
    a.goal=goal
    if(a.stage==='seated' || a.stage==='lowering'){
      nextStage(a,'rising')
    } else if(a.stage!=='entering' && a.stage!=='rising' && a.stage!=='outside'){
      startPath(a)
    }
    dirty=true
  }

  function rejoin(a:Actor){
    nextStage(a,'entering')
    a.route=[{x:.1,z:-9.7},{x:-.334,z:-9.01},entry]
  }

  function ensure(key:string,name:string,member:number,id:number,goal:Goal,immediate:boolean,legacy?:Set<number>,nearTill=false) {
    const existing=people.get(key)
    if(existing) {
      if(existing.stage==='outside'||existing.goal.kind==='leave'){
        existing.appear=now
        existing.pickup=existing.served=false
        if(existing.stage==='outside'){
          // An anticipated guest can decide to enter after walking past
          // the first time. Finish clearing the exit before turning back.
          if(existing.z> -9.29){
            existing.route=[{x:.334,z:-9.34}]
          }else rejoin(existing)
        }
      }
      assign(existing,goal)
      return existing
    }
    const staff=goal.kind==='work'
    let portrait=id
    if(legacy){
      const used=new Set([...people.values()].filter(a=>!a.staff).map(a=>a.portrait))
      const free=Array.from({length:16},(_,j)=>(id+j)%16).filter(j=>!used.has(j))
      portrait=free.find(j=>(member===0 && j===id)||!legacy.has(j))??free[0]??id
    }
    const at=immediate?goal.at:staff?kitchen.at:
      nearTill?{x:-1.87,z:-.973,yaw:Math.PI*.5}:{x:-1.76,z:-10.28,yaw:Math.PI*.5}
    const appear=immediate||nearTill?now:Math.max(now,staff?nextShift:nextEntrance)
    if(!immediate && staff)nextShift=appear+.6
    if(!immediate && !staff && !nearTill)nextEntrance=appear+.61
    const a:Actor={
      ...at,key,name,member,portrait,staff,goal,clockOffset:18*preferenceRoll(name,55),replyAge:0,replyLength:0,stage:immediate?'waiting':'entering',
      elapsed:0,appear,blocked:0,steps:0,stride:1,moving:false,seated:0,
      route:[{x:-.36,z:-10.04},{x:-.334,z:-9.01},entry],
      ready:false,patience:1,served:false,pickup:false,main:false,
    }
    if(immediate && goal.seat){
      a.chair=goal.seat
      a.seated=1
      nextStage(a,'seated')
    }
    if(!immediate && (staff||nearTill))startPath(a)
    people.set(key,a)
    const arrival=load(a.portrait,staff?'staff':'guest').then(person=>{
      if(!alive||people.get(key)!==a){person.dispose();return}
      a.person=person
      a.shadow=footContact(person.root)
      person.root.userData.customer=name
      person.root.userData.member=member
      person.root.userData.portrait=portrait
      // The very first camera is chosen before the first animation step.
      // Expose the actual position of a restored guest at pickup now.
      person.root.position.set(a.x,0,a.z)
      person.root.userData.activity=a.stage
      person.root.userData.ready=a.ready&&(!a.order?.missedCall||a.order.calledBackAt!==undefined)
      if(!staff)dressGuest(person.root,portrait,name,member)
      field?.apply(person.root)
      person.root.visible=false
      l.actors.add(person.root)
      dirty=true
    }).catch(err=>console.warn('Cast member unavailable',name,err))
    // Joining the room's bounded texture wait prevents an empty first
    // frame on restored tickets. New walk-ins never block a room visit.
    if(initial&&goal.kind==='line')loading(arrival)
    return a
  }

  function carrying(a:Actor) {
    return a.order&&a.served&&a.pickup&&!a.member&&(
      a.order.takeaway?a.goal.kind==='leave':a.goal.kind==='seat'&&a.stage==='moving')
  }

  function sync(ticket?:Order) {
    lastTicket=ticket
    if(resets.sync())dirty=true
    const staff=clockedIn(g)
    const selected=ticket && g.orders.find(o=>o.id===ticket.id)
    // The printed ticket can reach the bar before its caller gets
    // here. Start their actual walk from the street near collection.
    const line=g.orders.some(o=>o.pickupAt!==undefined)?g.orders.filter(o=>approachingPickup(g,o)):g.orders
    const coming=forecast(g)
    // A skip crosses minutes while the display clock is stationary. A
    // reload can also open partway through an approach. Reconstruct only
    // that walk, never a second order or a second simulation tick.
    const rate=minutesPerSecond(g)
    const jump=(g.time-lastMinute)/rate
    lastMinute=g.time
    const resume=initial||jump>2.4
    const concern=(o:Order)=>o.status==='ready'&&!!cupProblem(g,o,character(o)==='particular')
    for(const o of line){
      const a=people.get(o.customer)
      if(a){
        a.patience=Math.max(0,1-waitPressure(g,o))
        // Ice and heat can change while the ticket itself stays ready.
        if(a.issue!==concern(o))signature=''
      }
    }
    const current=[g.day,g.phase,selected?.id,...g.orders.map(o=>o.id+o.status+Number(approachingPickup(g,o))+o.paid+o.checkoutAt+o.calledBackAt+o.assigned+(o.reply??'')+(o.remedy??'')+staffStep(o,g.time)),
      ...coming.map(o=>'next:'+o.customer),
      ...g.guests.map(q=>q.customer+activityNow(g,q)+(q.shortened?'!':'')),...staff.map(e=>e.id+e.role)].join('|')
    if(!resume && current===signature && now<retryAt)return
    retryAt=Infinity
    signature=current
    const wanted=new Set<string>()
    const reserved=new Set([...line,...g.guests,...coming].map(q=>q.portrait))
    const party=[...g.guests,...line.filter(o=>!o.takeaway)]
    for(const q of party)for(const id of q.companions??[])reserved.add(id)
    const occupied=new Set([...people.values()].map(a=>a.chair?.id))
    for(const reset of g.clearing??[])for(const id of reset.chairs)occupied.add(id)
    for(const name of tables.keys())if(!party.some(s=>s.customer===name))tables.delete(name)
    for(const seats of tables.values())for(const s of seats)occupied.add(s.id)
    // A party that paid just as a previous guest stood up can walk to
    // the booked chair and wait for it. Legacy bookings must never take
    // that chair as an alternative while the previous guest is rising.
    for(const q of party)for(const id of q.chairs??[])occupied.add(id)
    for(const q of party) {
      if(tables.has(q.customer))continue
      const booked=(q.chairs??[]).map(id=>seats.find(s=>s.id===id)).filter((s):s is Seat=>!!s)
      const group=booked.length===q.party?booked:chooseSeats(seats.filter(s=>!occupied.has(s.id)),q.party,g,q.activity)
      if(group.length!==q.party)continue
      for(const s of group)occupied.add(s.id)
      tables.set(q.customer,group)
    }

    // Paid guests step over to pickup even before the next guest arrives.
    // Picking a ticket changes attention, never queue order.
    const waiting=registerLine(g)
    const priority=(o:Order)=>o.status==='ready'?0:o.status==='making'?1:2
    const preparing=line.filter(o=>!inLine(o)).sort((a,b)=>priority(a)-priority(b))
    // The ledger and the moving queue use separate clocks. At 4×
    // a receipt can already be in today's journal while the person in front
    // still has a hand on the reader. Carry the item and its guest forward
    // through that last gesture. Never charge, replay, or create an order.
    const waitingForTap:Order[]=[]
    const settled:Order[]=[]
    for(const prior of [...receipted,...previousLine]){
      if(prior.preorder||prior.pickupAt!==undefined)continue
      const o=line.find(o=>o.id===prior.id)
      if(o){
        if(o.paidAt!==undefined&&!inLine(o))waitingForTap.push(o)
        continue
      }
      const actor=people.get(prior.customer)
      const visit=g.visits[prior.customer]
      if(!actor||actor.order?.id!==prior.id||actor.parcel||resume||
        !visit||visit.day!==g.day||visit===actor.priorVisit||
        line.some(q=>q.customer===prior.customer))continue
      // Older direct handoffs with no receipt already at the counter
      // have nothing to queue. A live ticket matched by identity still
      // remembers its own payment even when it leaves the current list.
      if(prior.paidAt===undefined)continue
      waitingForTap.push(prior)
      settled.push(prior)
    }
    previousLine=waiting
    receipted=waitingForTap
    atTill=receipted[0]??waiting[0]
    if(paying&&paying.order!==atTill)paying=undefined
    const counter=[...receipted,...waiting]
    registerQueue=counter.map(o=>o.customer)
    for(const o of settled){
      const a=people.get(o.customer)!
      assign(a,{kind:'line',at:lane(counter.indexOf(o))})
      a.main=false
      a.ready=false
      a.pickup=false
      wanted.add(a.key)
    }
    // The ticket leaves the bar as soon as its name is called. Keep
    // the first pickup place for that name until the guest gets there.
    // Otherwise the next *unfinished* order can step into their place.
    const collecting=preparing.length>0&&[...people.values()].some(a=>a.order&&!a.member&&!a.pickup&&
      !a.parcel&&a.goal.kind!=='seat'&&!line.includes(a.order)&&!settled.includes(a.order)&&
      g.visits[a.name]?.day===g.day&&g.visits[a.name]!==a.priorVisit)
    let back=counter.length
    for(const [i,o] of line.entries()){
      const paid=preparing.indexOf(o)
      const slot=counter.indexOf(o)
      const place=slot>=0?lane(slot):floor.atPass(paid+Number(collecting))
      const goal:Goal={kind:'line',at:place}
      const first=!i && !g.today.served && !g.today.lost
      // A call-ahead, a last-second change of menu or an event can produce
      // a new ordering guest without a scheduled walk from the pavement.
      const a=ensure(o.customer,o.customer,0,o.portrait,goal,initial||first&&o.pickupAt===undefined,undefined,!i&&o.pickupAt===undefined)
      if(!a)continue
      wanted.add(a.key)
      if(a.incoming)a.elapsed=0
      a.incoming=o.pickupAt!==undefined&&g.time<o.pickupAt&&a.stage==='entering'
      if(a.order!==o){
        a.order=o
        a.atTable=undefined
        a.priorVisit=g.visits[a.name]
        a.served=false
      }
      a.issue=concern(o)
      const reply=a.issue?undefined:o.remedy==='remake'?'confirm':o.remedy==='credit'?'quick':o.reply
      if(a.reply!==reply||a.remedy!==o.remedy){
        a.reply=reply
        a.remedy=o.remedy
        a.engaged=o.remedy?false:o.engaged
        a.replyAge=0
        a.replyLength=reply?T.MathUtils.clamp(counterLine(g,o).length*.046+.45,1.2,3.9):0
      }
      a.ready=o.status==='ready'
      a.main=o===(selected??line[0])
      a.pastime=undefined
      a.pickup=distance(a,lane(0))<.58||distance(a,pickup.at)<.38
    }
    let previousWalk=Infinity
    for(const q of coming){
      if(back>=8)break
      const started=people.has(q.customer)
      const walked=resume?Math.min(previousWalk-.61,walkSeconds-(q.arrivedAt-g.time)/rate):0
      previousWalk=walked
      if(!started&&walked>0)nextEntrance=Math.min(nextEntrance,now)
      // Stagger groups at the door. They keep their place while the
      // previous customer steps through.
      if(!started&&now<nextEntrance){
        retryAt=nextEntrance
        continue
      }
      registerQueue.push(q.customer)
      const goal:Goal={kind:'line',at:lane(back++)}
      const a=ensure(q.customer,q.customer,0,q.portrait,goal,false)
      if(!a)continue
      a.incoming=true
      a.main=false
      if(walked>0){
        if(!started)nextEntrance-=walked
        const missed=started?Math.min(jump,walked):walked
        for(let t=0;t<missed&&a.stage!=='waiting';t+=.05)tick(a,Math.min(.05,missed-t))
        // The visual clock just skipped part of this walk. Reconstruct
        // its sensor too, before showing the first paused frame.
        if(a.z< -7.51&&a.z> -10.02&&a.x<0){
          const openFor=Math.min(missed,Math.max(.05,(a.z+10.02)/1.25))
          leaves[0].advance(openFor,true,false)
        }
      }
      wanted.add(a.key)
    }
    for(const q of party) {
      const pending='items' in q
      const group=tables.get(q.customer)??[]
      for(let j=pending?1:0;j<group.length;j++){
        const key=j?q.customer+'#'+j:q.customer
        const prior=people.get(key)
        if(!j&&settled.some(o=>o.customer===key))continue
        const chair=group[j]
        const stopAtCounter=prior&&!j&&!prior.pickup&&prior.goal.kind!=='seat'
        const goal:Goal=stopAtCounter?pickup:{kind:'seat',at:chair,seat:chair}
        const face=j?q.companions?.[j-1]:q.portrait
        const legacy=face===undefined||(!j&&!q.chairs&&!q.companions)
        const a=ensure(key,q.customer,j,face??(q.portrait+j*5)%16,goal,initial,legacy?reserved:undefined)
        if(!a)continue
        wanted.add(key)
        a.main=false
        a.served=!pending
        a.pastime=pending?undefined:q.shortened?'break':activityNow(g,q)
        a.pickup=goal.kind==='seat'
        a.ready=true
      }
    }

    // Finish a short gesture after a sale even if the clock ran faster
    // than the walk across the aisle. New assignments always take priority.
    const recent=new Map<string,CrewJob>()
    for(const {id} of staff){
      const a=people.get('staff:'+id)
      if(!a?.job?.ticket||a.job.work==='idle'||g.phase!=='open')continue
      if(g.orders.some(o=>o.id===a.job!.ticket))continue
      a.holdUntil??=now+Math.min(2.5,.89+distance(a,a.goal.at)/1.22)
      if(a.holdUntil>now)recent.set(id,a.job)
    }
    const jobs=crewJobs(g,staff,recent,id=>people.get('staff:'+id))
    for(const e of staff){
      const id=g.staff.indexOf(e),key='staff:'+e.id
      const job=jobs.get(e.id)!
      const a=ensure(key,e.name,0,id,{kind:'work',at:job.at},initial||g.phase==='planning')!
      if(job!==recent.get(e.id))a.holdUntil=undefined
      if(a.job?.work!==job.work&&a.stage==='waiting')a.elapsed=0
      a.job=job
      wanted.add(key)
    }
    for(const a of people.values()) {
      if(wanted.has(a.key) || a.stage==='outside')continue
      a.main=false
      if(a.staff){a.job=undefined;a.holdUntil=undefined;assign(a,kitchen);continue}
      // Someone who changes their mind at the window carries on down
      // the street instead of walking in just to turn around and leave.
      if(a.incoming&&a.stage==='entering'&&a.z< -9.28){
        a.goal=departure
        nextStage(a,'outside')
        a.route=[{x:5.96,z:-10.22}]
        continue
      }
      a.served ||= g.visits[a.name]?.day===g.day&&g.visits[a.name]!==a.priorVisit
      const collect=a.served && !a.member && !a.pickup && a.goal.kind!=='seat'
      assign(a,collect?pickup:departure)
    }
    const paid:Order[]=settled.slice()
    for(const a of people.values()){
      if(!a.order||a.parcel||!a.served||a.member)continue
      if(a.goal.kind==='pickup'){paid.push(a.order);continue}
      if(!a.person||!carrying(a))continue
      const near=a.stage==='moving'&&a.z>=-1&&a.z<=-.679&&Math.abs(a.x-.31)<.56
      const item=stand.take(a.order,near?(a.x>.333?1:0):undefined)
      if(item){
        collectAt(a,item)
        a.parcel=a.person.root.userData.carry=item
        a.person.root.add(item)
      }
    }
    stand.sync(selected,preparing[0],paid)
    initial=false
    dirty=true
  }

  function reached(a:Actor) {
    if(a.stage==='entering')startPath(a)
    else if(a.stage==='outside'&&a.goal.kind!=='leave')rejoin(a)
    else if(a.stage==='outside' || a.goal.kind==='off')nextStage(a,'finished')
    else if(a.goal.kind==='leave'){
      nextStage(a,'outside')
      a.route=[exit,{x:.334,z:-9.33},{x:.548,z:-9.87},{x:5.96,z:-9.62}]
    } else if(a.goal.seat){
      for(const b of people.values())if(b!==a&&b.chair===a.goal.seat)return
      a.chair=a.goal.seat
      nextStage(a,'lowering')
    } else {
      nextStage(a,'waiting')
      if(a.goal.kind==='line')a.pickup=distance(a,lane(0))<.58||distance(a,pickup.at)<.38
    }
  }

  function sit(a:Actor,dt:number) {
    const chair=a.chair!
    const side=floor.beside(chair)
    const down=a.stage==='lowering'
    const fraction=T.MathUtils.clamp(a.seated+(down?dt:-dt)/.81,0,1)
    const t=smooth(fraction,.02,.94)
    const near=local(chair,0,.07*Math.sin(t*Math.PI))
    const p={x:side.x+(near.x-side.x)*t,z:side.z+(near.z-side.z)*t}
    // Give passing traffic priority before swinging into the aisle.
    if(a.elapsed<2.3)for(const b of people.values()){
      if(b!==a && b.stage==='moving' && distance(p,b)<Math.min(.45,distance(a,b)))return
    }
    a.x=p.x
    a.z=p.z
    a.yaw=turned(a.yaw,chair.yaw,dt)
    a.seated=fraction
    if(down && fraction>=1)nextStage(a,'seated')
    if(!down && !fraction){
      a.chair=undefined
      startPath(a)
      signature=''
    }
  }

  function walk(a:Actor,dt:number) {
    const next=a.route[0]
    if(!next){reached(a);return}
    const d=distance(a,next)
    if(a.stage==='outside' && a.goal.kind!=='leave'&&a.z< -9.29){rejoin(a);return}
    if(a.stage==='outside' && a.x>2.61){reached(a);return}
    // The doorway is a crossing, not a point everyone must stand on.
    // Once across, keep moving forward to leave room for the next person.
    if(a.stage==='entering'&&a.z>=entry.z-.02){reached(a);return}
    // The exit is an aperture, not a point. Parties can approach the
    // threshold abreast, then file through without each blocking the center.
    if(a.stage==='moving' && a.goal.kind==='leave'&&a.z< -6.87&&a.x>.131&&a.x<.69){
      reached(a)
      return
    }
    if(a.stage==='outside' && a.z<next.z && a.route.length>1){
      // Once past a waypoint in the exit lane, keep moving forward even
      // if a sidestep missed the turn. Backtracking jams the doorway.
      a.route.shift()
      return
    }
    if((a.stage==='entering' || a.stage==='outside') && a.route.length>1 && d<.24) {
      a.route.shift()
      return
    }
    // The pickup shelf spans the counter. Several finished tickets can
    // collect at once even when a player completes a rush at high speed.
    // A second person collecting at the far end can block the usual
    // mark. Once the nearer customer is alongside the counter they can
    // reach across from there instead of pinning the line behind them.
    const withinReach=a.elapsed>.77&&a.x>.345&&a.z> -1
    const roomAtRegister=atTill&&a.order!==atTill&&a.x<.49&&!withinReach
    if(a.stage==='moving' && a.goal.kind==='pickup' && !roomAtRegister&&a.z> -1.16 && Math.abs(a.x-.4)<.68){
      reached(a)
      return
    }
    if(d<.02){
      a.x=next.x
      a.z=next.z
      a.route.shift()
      if(!a.route.length)reached(a)
      return
    }
    const desired=Math.atan2(next.x-a.x,next.z-a.z)
    const speed=(a.person?.root.userData.rig==='f'?1.29:1.4)
    a.stride=a.main||a.order===atTill&&!!atTill?1.26:a.staff?1:a.incoming?1.10:.963+(a.portrait%5)*.03
    const step=Math.min(d,dt*speed*a.stride)
    const inside=!a.staff && a.stage==='moving'
    // Leave space for the customer ahead even if that guest slowed down
    // to pass a departing group. A faster walker can otherwise occupy the
    // next mark first, wedging a slower guest between two waiting bodies.
    const place=inside&&a.goal.kind==='line'?registerQueue.indexOf(a.key):-1
    const ahead=place>0?people.get(registerQueue[place-1]):undefined
    const limit=ahead&&ahead.stage==='moving'&&ahead.z> -7.62&&a.z<ahead.z?
      ahead.z-.567:Infinity
    if(a.z>=limit)return
    const neighbors=[...people.values()].filter(b=>b!==a && b.appear<=now && distance(a,b)<.91)
    const crossing=a.stage==='entering'&&a.z> -9.14||a.stage==='outside'&&a.z> -9.36
    const gap=a.staff?.50:crossing?.435:inside&&a.z< -6.38?.461:.50
    // A visitor facing the bar can take a step back when someone with
    // a tray has no path out. Sidesteps alone do not resolve a tight pack.
    const pass=inside&&a.z> -2.18&&a.x>-.64&&a.x<1.66
    const clearing=pass&&!!a.parcel
    const giveWay=pass&&!clearing&&a.x>.27&&a.z< -1.05&&a.goal.kind!=='seat'&&
      neighbors.some(b=>b.parcel&&b.z>a.z-.08&&b.blocked>.19)
    // Keep left on entry and right on exit. If a neighbor slows down, try
    // progressively wider sidesteps, bearing away from them before reversing.
    // A route to a table on the left can aim through the live queue.
    // If the gap closes behind the tray, back out toward the open side
    // of the aisle and pick up the route there.
    const boxed=clearing&&a.blocked>.16&&a.x<.18&&a.z> -1.94
    const straight=a.stage==='entering' ? -desired : Math.PI-desired
    for(const angle of crossing?[0,straight,straight-.23,straight+.23,straight-.64,straight+.64,straight-1.27,straight+1.27,straight-Math.PI/2,straight+Math.PI/2]:boxed?[1.57-desired,1.92-desired,1.25-desired,2.21-desired,0,-.79,.79]:giveWay?[2.84,-2.84,-2.31,2.31,-1.82,1.82]:
      [0,-.41,.41,-.84,.84,-1.27,1.27,-1.65,1.65]){
      const heading=desired+angle
      const p={x:a.x+step*Math.sin(heading),z:a.z+step*Math.cos(heading)}
      // The register queue is single file. If someone crosses it
      // with a tray, wait or step into the aisle. A sidestep past
      // the left edge can wedge the head of the line between a
      // chair and the people behind them as that chair fills.
      if(place>=0&&p.x<-.44&&p.x<a.x&&p.z> -6.6)continue
      if(p.z>limit||inside && !floor.clear(p,.18))continue
      // Protect the short apron at each side of the sill. People coming
      // in from the front window tables meet the exit from behind it.
      if(inside&&p.z< -7.06&&p.z<a.z&&Math.abs(p.x)<.94&&p.x<.13)continue
      // Keep an arriving guest out of the exit turn, even if their
      // ticket changes to pickup while they are crossing the threshold.
      // Otherwise two people walking abreast can block the doorway.
      if(inside&&a.goal.kind!=='leave'&&exitTurn(p)&&!exitTurn(a))continue
      // A side-step through the middle can clip the other leaf when
      // only one door is open. Funnel toward the lane center before the
      // sill, then give room to fan out after the handle has passed.
      if(crossing){
        const side=a.stage==='entering'?-1:1
        const depth=(p.z+8)*side
        const offset=p.x*side
        if(offset<.25&&Math.hypot(offset,Math.max(0,Math.abs(depth)-.058))<.242)continue
        if(p.z< -7.68&&p.z> -9.16&&offset>.528&&offset>=a.x*side)continue
      }
      if(a.stage==='entering' && p.z> -9.17 && Math.abs(p.x-entry.x)>Math.max(.13,Math.abs(a.x-entry.x)))continue
      if(a.stage==='outside' && p.z> -9.17 && Math.abs(p.x-exit.x)>Math.max(.14,Math.abs(a.x-exit.x)))continue
      if(a.staff && (p.x< -4.17||p.x>1.97||p.z<.825||p.z>3.226))continue
      if(neighbors.some(b=>{
        // Two friends abreast can reach the narrowing at the same time.
        // Let the one slightly ahead turn a shoulder and file through.
        const paired=crossing&&b.stage===a.stage&&Math.abs(p.x-b.x)>.29&&
          (a.stage==='entering'?a.z>=b.z:a.z<=b.z)
        const separation=crossing&&b.stage!==a.stage?
          Math.max(.33,gap-Math.min(1,a.blocked*2)*.11):paired?.367:clearing&&a.blocked>.12?.438:gap
        return distance(p,b)<Math.min(separation,distance(a,b)-.0001)
      }))continue
      const reachingTill=a.order&&a.order===atTill&&d<.44&&a.goal.kind==='line'
      a.yaw=turned(a.yaw,reachingTill?0:crossing?heading:giveWay||boxed?desired:desired+.51*angle,dt)
      a.x=p.x
      a.z=p.z
      a.moving=true
      a.blocked=angle===0?0:a.blocked+dt
      break
    }
    if(!a.moving)a.blocked+=dt
    if(inside && a.blocked>.49) {
      const end=a.route.at(-1)!
      const blocks=neighbors.filter(b=>distance(b,end)>.55)
      const route=floor.route(a,end,blocks)
      if(route.length)a.route=route
      a.blocked=0
    }
  }

  function tick(a:Actor,dt:number) {
    if(a.holdUntil!==undefined&&now>=a.holdUntil)signature=''
    a.elapsed+=dt
    a.moving=false
    if(a.parcel?.userData.collect&&stepToPickup(a,a.parcel,dt))return
    if(a.stage==='seated')return
    if(a.stage==='lowering' || a.stage==='rising'){sit(a,dt);return}
    if(!paying&&atTill&&a.order===atTill&&!a.member&&
       distance(a,lane(0))<.025&&Math.cos(a.yaw)>.93){
      // A guest can raise a card while the cashier rings the sale.
      // Do not ask them to hold it out while the owner finishes a pour.
      const due=atTill.checkoutAt
      if(receipted[0]===atTill||due!==undefined&&due-g.time<=tapTime.arrive*minutesPerSecond(g)){
        paying=a
        tap=0
        dirty=true
      }
    }
    if(a.stage==='waiting'){
      a.yaw=turned(a.yaw,a.goal.at.yaw,dt)
      if(a.goal.kind==='pickup' && a.elapsed>.31 && !a.pickup){
        a.pickup=true
        signature=''
      }
      return
    }
    walk(a,dt)
  }

  // Conversation pauses the simulated clock and the queue, but the person
  // speaking can still look up, blink and answer at normal speed.
  let dialogue='',spoken='',dialogueAge=0,utterance=0
  function interruptedAtTable(a:Actor){
    if(!a.member||a.name!==dialogue||a.stage!=='seated')return false
    const lead=people.get(a.name)
    return lead?.stage==='seated'&&lead.chair?.slot===a.chair?.slot
  }

  function noiseAngle(a:Actor){
    // Notice a nearby conversation first. A quieter or distant table
    // draws less attention than the line and grinder by the till.
    let source:Point=lane(0),distanceTo=distance(a,source)*1.23
    for(const other of people.values()){
      if(other.stage!=='seated'||a.name===other.name||
        (other.pastime!=='chat'&&other.pastime!=='call'))continue
      const d=distance(a,other)*(other.person?.root.userData.quiet?2:1)
      if(d>=distanceTo)continue
      source=other
      distanceTo=d
    }
    const angle=Math.atan2(source.x-a.x,source.z-a.z)-a.yaw
    return T.MathUtils.clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-1.24,1.24)
  }

  function display(a:Actor,dt:number,playing:boolean,refocus:boolean,interrupted:boolean,sample:number) {
    const person=a.person
    if(!person || a.appear>now)return false
    // A companion can sit down before the lead has picked up the tray.
    // Keep the place clear until the drinks actually reach the table.
    const lead=a.member?people.get(a.name):undefined
    const arriving=lead?.order&&lead.stage!=='seated'&&lead.stage!=='lowering'
    const guest=a.stage==='seated'&&a.served&&!arriving&&a.chair&&g.guests.find(q=>q.customer===a.name)
    if(guest&&a.chair){
      // In a live handoff the drink is still full when the tray reaches
      // the chair. A restored table has no preceding walk on this clock.
      if(a.order||lead?.order)a.atTable??=g.time
      const plate=a.member<(guest.portions??0)?guest.pastry:undefined
      const water=guest.attention?.kind==='water'
      if(!a.setting||a.setting.userData.pastry!==plate||a.setting.userData.water!==water){
        if(a.setting)clearSetting(a.setting)
        const action=guest.shortened?guest.activity:a.pastime
        const setting=placeSetting(g,a.chair,guest,a.member,action,()=>{dirty=true})
        a.service=setting
        a.setting=setting.root
        a.setting.userData.pastry=plate
        a.setting.userData.water=water
        person.root.userData.drink=setting.drink
        l.actors.add(a.setting)
        dirty=true
      }
    }else if(a.setting){
      clearSetting(a.setting)
      a.service=a.setting=undefined
      delete person.root.userData.drink
      dirty=true
    }
    const root=person.root
    const camera=l.camera.position
    const dx=a.x-camera.x,dz=a.z-camera.z
    const d=Math.hypot(dx,dz)
    const visible=d>(a.staff?.69:.39) && dx*direction.x+dz*direction.z>-.52
    const changed=root.visible!==visible
    root.visible=visible
    const pose=smooth(a.seated,.08,1)
    const sidewalk=-.015*(1-smooth(a.z,-8.28,-8.04))
    const rise=person.root.userData.rig==='f'?.018:.007
    root.position.set(a.x,sidewalk+(rise+(a.chair?.height??.48)-.48)*pose,a.z)
    root.rotation.y=a.yaw
    const data=root.userData
    const held=carrying(a)
    if(held&&!a.parcel){
      const parcel=carryOrder(g,a.order!)
      if(parcel){
        a.parcel=data.carry=parcel
        root.add(parcel)
        dirty=true
      }
    }else if(!held&&a.parcel){
      clearSetting(a.parcel)
      a.parcel=undefined
      delete data.carry
      dirty=true
    }
    if(held&&a.order&&!data.parting){
      const visit=g.visits[a.name]
      if(visit?.day===g.day&&visit!==a.priorVisit)data.parting=parting(a.order,visit.rating)
    }else if(!held)data.parting=undefined
    data.snack=a.service?.snack
    data.activity=a.stage
    data.task=a.goal.kind
    data.seat=a.chair?.id
    data.patience=a.patience
    const distracted=a.order?.missedCall&&a.order.calledBackAt===undefined
    data.paymentTime=a===paying?tap:undefined
    data.waitingPhone=!!(a!==paying&&a.order&&!a.served&&!a.member&&a.stage==='waiting'&&a.order.paid!==undefined&&
      a.name!==dialogue&&(!a.ready||distracted)&&(a.order.activity==='phone'||a.order.activity==='call'))
    data.ready=a.ready&&!distracted
    data.stride=a.stride
    data.seated=pose
    data.main=a.main
    const talkingTo=!a.staff&&!a.member&&a.name===dialogue&&(a.stage==='seated'||a.stage==='waiting')
    data.checking=talkingTo
    // Let a companion notice a table visit without addressing someone
    // across the room or turning through the back of their chair.
    data.interrupted=interrupted
    data.attentionToOwner=0
    // Briefly look down as the guest mentions the cup, then meet the
    // owner's eyes. A discount settles the bill, but leaves the drink.
    data.cupConcern=a.stage!=='waiting'?0:a.issue?1:a.remedy==='credit'?.54:a.remedy==='remake'&&!a.ready?.21:0
    data.cupGlance=talkingTo&&a.issue?smooth(dialogueAge,.1,.31)*(1-smooth(dialogueAge,.51,.87)):0
    // The normal ticket view is also off axis. A guest at the front of
    // the queue follows the cashier until they turn to another task.
    const collecting=!!a.parcel?.userData.collect&&!!data.parting
    const selected=a.main&&a.stage==='waiting'&&!a.staff&&a.goal.kind==='line'
    data.atPass=selected&&data.ready&&a.z<=-1.3&&facingPass(camera)&&Math.abs(passEyeX(a)-camera.x)<.01
    data.atTill=data.atPass||(selected&&a.z> -1.3||collecting)&&nearTill(camera)
    if(talkingTo||data.atTill||interrupted){
      // Lens position relative to the pelvis in the actor's space. A guest
      // leaning over a book and a standing customer have different eye lines.
      const aim=data.ownerPoint??=new T.Vector3()
      const c=Math.cos(a.yaw),s=Math.sin(a.yaw)
      aim.set(-dx*c+dz*s,camera.y-root.position.y,-dz*c-dx*s)
      if(interrupted){
        const glance=l.quality?smooth(dialogueAge-.08*a.member,.07,.5):1
        data.attentionToOwner=glance*smooth(aim.z/Math.max(.01,d),.32,.64)
      }
    }
    if(guest&&guest.since!==undefined){
      const span=Math.max(3,guest.until-guest.since)
      const walked=(a.atTable??guest.since)-guest.since
      const grace=Math.min(span-.1,Math.max(walked,Math.min(7,span*.24)))
      const pace=1+.132*(preferenceRoll(a.name,62+a.member)-.5)
      data.visitProgress=T.MathUtils.clamp((g.time-guest.since-grace)/(span-grace)*pace,0,1)
      data.visitRate=minutesPerSecond(g)*pace/(span-grace)
    }else data.visitRate=data.visitProgress=undefined
    const leaving=a.goal.kind==='leave'&&!held
    const work=guest?guest.activity:leaving?data.packing?.prop??a.pastime:undefined
    const left=guest?(guest.until-g.time)/minutesPerSecond(g):0
    if((work==='read'||work==='laptop')&&(leaving||guest&&(guest.shortened||left<4.75))){
      // Stop typing with time for a last sip, then fold the cover and
      // gather it before standing. Interrupted guests do this earlier.
      if(!data.packing){
        data.packing={prop:work,angle:noiseAngle(a),routine:!(guest&&guest.shortened),
          immediate:!l.quality||!visible||data.pastime!==work||left<1.4}
        dirty=true
      }
      data.packing.leaving=leaving
      data.packing.collect=leaving?1:1-smooth(left,0,1.31)
      if(data.packing.collect>0&&!l.quality)data.packing.collect=1
    }else data.packing=undefined
    data.pastime=a.stage==='seated'?a.pastime:undefined
    data.quiet=g.house?.sound==='quiet'||!!(a.chair&&g.guests.find(q=>q.customer===a.name)?.lowVoices)
    data.furniture=a.chair?g.decor.layout[a.chair.slot]:undefined
    data.oval=!!a.chair&&data.furniture==='bistro'&&(g.decor.pieces?.[a.chair.slot]?.table??design.table)==='oval'
    data.company=false
    data.lookStep=undefined
    data.turn=undefined
    const group=tables.get(a.name)
    if(a.stage==='seated'&&a.chair&&group&&group.length>1){
      data.tableTime=now+a.clockOffset
      data.partySize=group.length
      const turn=data.turn=speaker(data.tableTime,group.length)
      const answer=turn.member===a.member||(turn.anticipating&&a.member!==turn.next)
      const other=interrupted?0:answer?turn.next:turn.member
      const partner=people.get(other?a.name+'#'+other:a.name)
      if(partner?.stage==='seated'&&partner.chair?.slot===a.chair.slot){
        data.company=true
        // A new speaker was not there during the accumulated idle
        // frames. Start this turn now, even on a lower-frequency rig.
        if(group.length>2&&data.listeningTo!==undefined&&data.listeningTo!==other){
          a.turningUntil=now+.91
          data.lookStep=dt
        }
        data.listeningTo=other
        data.partner=partnerAngle(a.chair,partner.chair)
        // The mocap can place a face up to 25 cm ahead of its seat, or
        // behind it when someone leans back. Reuse the previous eye line
        // while the current poses are solved, without traversing either rig.
        const otherRoot=partner.person?.root
        const eyes=otherRoot?.userData.eyeLine as T.Vector3|undefined
        const s=Math.sin(a.yaw),c=Math.cos(a.yaw),u=Math.sin(partner.yaw),v=Math.cos(partner.yaw)
        const x=partner.x-a.x+(eyes?eyes.x*v+eyes.z*u:0)
        const z=partner.z-a.z+(eyes?eyes.z*v-eyes.x*u:0)
        const y=eyes&&otherRoot?eyes.y+otherRoot.position.y-root.position.y:
          otherRoot?.userData.rig==='m'?1.33:1.27
        const target=data.partnerEyes??=new T.Vector3()
        target.set(x*c-z*s,y,z*c+x*s)
      }
    }
    if(!data.company)data.partnerEyes=data.listeningTo=undefined
    // Resume a table already in use, including after reloading or a
    // reduced-motion visit. Resolve only the current stage, never replay
    // a dozen gestures on the first frame after turning around.
    if(a.service&&data.visitProgress!==undefined){
      const far=!visible||!l.quality||!atTable(data.furniture)
      if(far||data.pastime==='call'||(data.pastime==='phone'&&data.drink)){
        const snack=a.service.snack
        if(snack&&!snack.piece.visible&&snack.advance(mealStage(data.visitProgress)))dirty=true
      }
      if(far&&data.drink&&finishDrink(data.drink,data.visitProgress))dirty=true
    }
    data.seatHeight=a.chair?.height??.48
    if(a.staff)beginDuty(root,a.stage==='waiting'?a.job:undefined,g.time,sample)
    if(!visible)return changed
    // A response can also play after closing the slip quickly.
    const answering=!!a.reply&&a.main&&a.stage==='waiting'&&a.replyAge<a.replyLength
    const recovering=!!a.reply&&a.replyAge>=a.replyLength&&a.replyAge<a.replyLength+.65
    if((answering||recovering)&&playing)a.replyAge+=dt
    data.reply=answering?a.reply:undefined
    data.replyAge=a.replyAge
    data.engaged=a.engaged
    data.replyStrength=answering?smooth(a.replyAge,0,.23)*(1-smooth(a.replyAge,a.replyLength-.28,a.replyLength)):0
    // A second tool can start without walking or changing 'tend'.
    // Keep the reduced-power hand samples in step with a moving prop.
    const settling=a===paying||!!data.packing?.collect||!!a.parcel?.userData.collect||a.stage==='lowering'||a.stage==='rising'||a.elapsed<.76||
      !!data.handTask&&g.time<data.handTask.to
    const interval=!l.quality?.12:a.main||a===paying?0:data.handTask&&settling&&d<3?.015:(a.turningUntil??0)>now?.035:d>6?.14:d>3?.075:.035
    a.steps+=dt
    const looking=refocus&&(data.atTill||talkingTo||interrupted)
    // One zero-time update on the way into pause replaces a fleeting
    // blink or syllable with a listening pose. Do not advance walking,
    // move the parcel or redraw the counter again while it is held.
    const settleFace=!playing&&data.holdPose===false&&a.main&&a.stage==='waiting'&&
      !a.staff&&!data.carry&&!interrupted
    if(!dirty && !changed && !looking && !settleFace && (!playing || a.steps<interval || (!l.quality&&!a.moving&&!settling&&!answering&&!recovering)))return false
    const greeting=a!==paying && l.quality && (a.main||data.work==='cash') && a.stage==='waiting' && a.elapsed<2.68 && !a.ready
    const talk=talkingTo?dialogueAge<utterance&&dialogueAge>.1:
      answering?playing&&data.replyStrength>.15:greeting&&!a.reply
    // A still update can be held for an entire exchange on low power.
    data.holdPose=!l.quality||!playing||interrupted
    person.update(playing?Math.min(.51,a.steps):0,a.moving,playing&&talk)
    if(a.staff)a.held=equipDuty(root,a.job,a.held)
    a.shadow?.(sidewalk,pose)
    a.steps=0
    return true
  }

  function animate(dt:number,playing=true,speed?:number,visitor?:string,sample=g.time) {
    if(!alive)return false
    const faceTime=l.quality&&visitor?dt:0
    if(visitor){
      const o=g.orders.find(o=>o.customer===visitor)
      const table=g.guests.find(q=>q.customer===visitor)
      const line=o?counterLine(g,o):table?.attention?.line??''
      if(visitor!==dialogue||line!==spoken){
        dialogue=visitor
        spoken=line
        dialogueAge=0
        utterance=T.MathUtils.clamp((line.length||39)*.052+.42,1.22,4.19)
        dirty=true
      }else dialogueAge+=faceTime
    }else if(dialogue){
      dialogue=spoken=''
      dirty=true
    }
    dt=elapsed(g.time,dt,playing,speed,minutesPerSecond(g))
    // A saved order can load before its customer. When the view then
    // moves to pickup, aim the held pose once without advancing the clock.
    const refocus=!lastLens.equals(l.camera.position)&&(!!visitor||nearTill(l.camera.position)||facingPass(l.camera.position))
    if(!playing)reducedClock=0
    if(!l.quality){
      reducedClock+=dt
      if(reducedClock<.116 && !dirty && (playing||!refocus))return false
      dt=reducedClock
      reducedClock=0
    }
    let changed=dirty
    lastLens.copy(l.camera.position)
    l.camera.getWorldDirection(direction)
    const steps=Math.max(1,Math.ceil(dt/.05))
    for(let i=0;i<steps;i++){
      const step=dt/steps
      now+=step
      if(paying&&step>0){
        // Step aside once the card is clear if someone else is queued.
        // Do this on a walk substep so a slow frame does not add an
        // extra half-second of dead time to each person in a batch.
        const next=previousLine.length+receipted.length>1
        tap+=step*(receipted.length>1?1.34:1)
        // A card at the reader is still waiting for the actual charge.
        // Neither the approval light nor the next guest can go early.
        if(!receipted.length)tap=Math.min(tap,tapTime.arrive)
        else if(tap>=(next?tapTime.release:tapTime.end)){
          receipted.shift()
          paying.pickup=false
          paying=undefined
          signature=''
          sync(lastTicket)
          changed=true
        }
      }
      for(const a of people.values()){
        if(a.appear>now || !dt)continue
        tick(a,dt/steps)
        if(a.stage==='finished'){
          a.person?.dispose()
          people.delete(a.key)
          signature=''
          changed=true
        }
      }
      // Run both sensors on the same substeps as the walk. At fast forward
      // a guest can enter and clear a sensor during a single rendered frame.
      for(const door of leaves){
        if(!door.leaf||!dt)continue
        let approach=false,occupied=false
        for(const a of people.values()){
          if(a.staff||a.appear>now||Math.abs(a.x)>1.18)continue
          const depth=(a.z+8)*door.side
          const crossing=door.side<0 ? a.stage==='entering' : a.goal.kind==='leave'||a.stage==='outside'
          // A returning guest can approach diagonally from the exit lane.
          if(crossing&&depth>-.4&&depth<2.42&&(a.x*door.side>0||door.side<0))approach=true
          if(a.x*door.side>0&&a.z>=-9.29&&a.z<=-7.68)occupied=true
        }
        if(door.advance(dt/steps,approach,occupied))changed=true
      }
    }
    if(terminal?.sync(atTill,paying?tap:undefined))changed=true
    for(const a of people.values()){
      const visiting=faceTime>0&&a.name===dialogue&&!a.staff
      const answering=visiting&&!a.member&&(a.stage==='seated'||a.stage==='waiting')
      // A friend can put down a cup during the interruption. Stop
      // updating their pose once the reaction has finished.
      const interrupted=interruptedAtTable(a)
      const reacting=visiting&&interrupted&&(dialogueAge<1.19||!!a.person?.root.userData.drinking)
      const active=answering||reacting
      if(display(a,active?faceTime:dt,playing||active,refocus,interrupted,sample))changed=true
    }
    dirty=false
    return changed
  }

  function dispose() {
    alive=false
    for(const a of people.values()){
      if(a.setting)clearSetting(a.setting)
      a.person?.dispose()
    }
    people.clear()
    resets.dispose()
    stand.dispose()
    terminal?.dispose()
  }
  // The operator camera hides a nearby staff member. In that view
  // the station supplies its own whisk instead of losing the bowl too.
  function stirring(ticket:string){
    for(const a of people.values()){
      if(a.job?.ticket===ticket&&a.job.work==='mix'&&a.held&&a.person?.root.visible)return true
    }
    return false
  }
  // Use the same assignment as the rig, even while a worker is
  // walking to the next station or their model is still loading.
  function duty(o:Order){
    const job=people.get('staff:'+(o.assigned??o.till?.id))?.job
    if(job?.ticket===o.id){
      const colleague=job.assistant&&people.get('staff:'+job.assistant)?.job
      return colleague&&colleague.ticket===o.id?colleague:job
    }
  }
  return {sync,animate,dispose,stirring,duty}
}
