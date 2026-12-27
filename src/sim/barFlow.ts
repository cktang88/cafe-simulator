import {capacity,equipmentCatalog} from './equipment'
import {scheduled} from './callOut'
import {merge,shortage} from './inventory'
import {lineRequest} from './round'
import type {Game,Order,Product,Result} from './types'

// One person can have up to three live checks on the bar. Physical work
// still needs free hands and a free tool. A finished tray frees both.
export const barLimit=3
export function espressoHeads(g:Game){return capacity.groups(g.equipment.espresso.level)}
export function barBlocker(g:Game,o:Order):Order|null{
  const live=g.orders.filter(q=>q!==o&&q.assigned==='player'&&q.status==='making')
  return live.length<barLimit?null:live.reduce((a,b)=>a.readyAt<=b.readyAt?a:b)
}
export function stockIssue(g:Game,o:Order):Result{
  for(const item of o.items){
    const p=g.products.find(p=>p.id===item.productId)
    if(!p||(!p.temp&&p.stock<item.qty))return item.name+' is out of stock.'
  }
  return shortage(g,o.ingredients,false)
}

// Preview and execution use the same list. A voluntary pass stays with
// the crew. No tapping a batch to silently dismiss an unavailable order.
export function barBatch(g:Game,o:Order):Order[]{
  const room=barLimit-g.orders.filter(q=>q.assigned==='player'&&q.status==='making'||q.batchAt!==undefined).length
  return takeLine(g,o).slice(0,Math.max(0,room))
}

// The register is independent of the number of free machines and hands.
// Only promise what the kitchen can actually supply, including shared bins.
export function takeLine(g:Game,o:Order):Order[]{
  if(o.pickupAt!==undefined||o.checkoutAt!==undefined||o.paid!==undefined||o.status!=='waiting'||stockIssue(g,o))return []
  const tray:Order[]=[],needs:Order['ingredients']={},shelf:Record<string,number>={}
  for(const q of g.orders){
    if(q.passed&&q!==o)continue
    if(q.pickupAt!==undefined||q.checkoutAt!==undefined||q.paid!==undefined||q.status!=='waiting'||stockIssue(g,q))continue
    const combined=merge({...needs},q.ingredients)
    if(shortage(g,combined,false))continue
    const pieces=q.items.filter(i=>!g.products.find(p=>p.id===i.productId)!.temp)
    if(pieces.some(i=>(shelf[i.productId]??0)+i.qty>g.products.find(p=>p.id===i.productId)!.stock))continue
    for(const item of pieces)shelf[item.productId]=(shelf[item.productId]??0)+item.qty
    merge(needs,q.ingredients)
    tray.push(q)
  }
  return tray
}

type Tool='stage'|'grind'|'group'|'steam'|'filter'|'tea'|'whisk'|'blend'|'assemble'|'pack'|'finish'
export type BarJob={tool:Tool;lane:number;from:number;to:number;cup:number}
type Step={tool:Tool;minutes:number;cup:number}
const hands=(tool:Tool|'register')=>tool!=='group'&&tool!=='tea'&&tool!=='filter'&&tool!=='blend'
function lanes(g:Game,tool:Tool){
  switch(tool){
    case 'group':return espressoHeads(g)
    case 'steam':return capacity.wands(g.equipment.espresso.level)
    case 'tea':return capacity.infusions(g.equipment.prep.level)
    case 'whisk':case 'assemble':return capacity.mixing(g.equipment.prep.level)
    case 'stage':case 'pack':case 'finish':return 4
    default:return 1
  }
}
function tasks(g:Game,o:Order,replacement:boolean,legacyFilter=false,legacyDose=false,legacyWrap=false){
  // Faster grinding and tamping leaves the shot itself untouched.
  // An 18 g dose takes a few seconds in a commercial grinder. The
  // remaining time includes distribution, tamping and locking in.
  const mill=equipmentCatalog.find(s=>s.id==='espresso')!.levels[g.equipment.espresso.level]
  const dose=legacyDose?.21:.21*(1-mill.speed)
  const steps:Step[]=[]
  let cup=0
  const add=(tool:Tool,minutes:number)=>steps.push({tool,minutes,cup})
  function drink(p:Product,modifier:string){
    if(!p.temp){
      const mixed=o.items.some(l=>g.products.find(product=>product.id===l.productId)?.temp)
      add('pack',legacyWrap?.32:mixed?.41:.68)
      return
    }
    const a=p.ingredients
    if(p.base==='filter'){
      // Bloom, slow circular pour, then draw down the entire cone. A red
      // eye gets a separate, finely ground 9 g single through a group.
      add('grind',.17);add('filter',legacyFilter?.65:2.4)
      if(!legacyFilter&&modifier==='Extra shot'){
        add('grind',dose)
        add('group',28/60)
      }
    }else if(a.beans||a.decaf){
      // The menu uses an 18g double. A second check gets a new basket,
      // even on a split-spout portafilter. Extra shot is a separate single.
      for(let j=0;j<(modifier==='Extra shot'?2:1);j++){
        add('grind',dose)
        add('group',28/60)
      }
    }else if(a.tea){
      add('assemble',.19)
      add('tea',p.base==='green-tea'?2:p.base==='black-tea'?3.5:5)
    }else if(a.matcha||a.cocoa)add('whisk',.42)
    else add('assemble',.31)
    if(p.base==='frappe'||p.base==='smoothie')add('blend',.45)
    else if((a.milk||a.oat)&&p.temp==='hot')add('steam',modifier==='Extra hot'?.61:.5)
    else if(p.temp==='iced')add('assemble',.19)
    // A short black includes knocking out and wiping the basket,
    // fitting the spoon or lid and returning a clean handle.
    add('finish',!legacyWrap&&p.base==='espresso'?.24:.15)
  }
  for(const [i,item] of o.items.entries()){
    const p=g.products.find(p=>p.id===item.productId)!
    for(let n=0;n<item.qty;n++){
      drink(p,lineRequest(o,i))
      if(replacement)return steps
      cup++
    }
  }
  return steps
}

// Group purge time is reserved after the pump stops. It never extends
// the visible stream. Half-open intervals let a job start on the exact
// frame another one ends. Each booking is stable across save/reload.
const purge=.14
type Booking=Pick<BarJob,'from'|'to'|'lane'>&{tool:Tool|'register'}
const reset=(job:Booking)=>job.tool==='group'?purge:0
type Held={job:Booking;person:string}

// The guest can tap their own card while the pump runs. Reserve the
// owner's hands for entering and confirming the sale, including changes
// and extra lines. A cashier running the till has their own schedule.
export const registerMinutes=(o:Order)=>.1+.035*(o.items.length-1)+(o.modifier?.025:0)
export function ownerPayment(g:Game,o:Order,earliest:number){
  const length=registerMinutes(o)
  const handsOn=g.orders.flatMap(q=>q.assigned==='player'&&q.status==='making'&&q.bar?
    q.bar.filter(j=>hands(j.tool)&&j.to>earliest-length):[]).sort((a,b)=>a.from-b.from)
  let at=earliest
  for(const j of handsOn){
    if(at<j.from)break
    // Free at the counter already, or enough time to step back into
    // place between the previous task and the scheduled payment.
    if(j.to<=at-length)continue
    at=j.to+length
  }
  return at
}
function heldBy(g:Game,except?:Order){
  const held:Held[]=[]
  for(const q of g.orders){
    if(q===except)continue
    if(q.status==='making'&&q.bar){
      for(const job of q.bar)held.push({job,person:q.assigned!})
    }else if(!q.till&&q.checkoutAt!==undefined){
      const to=q.checkoutAt
      held.push({job:{tool:'register',lane:0,from:to-registerMinutes(q),to},person:'player'})
    }
  }
  return held
}
function conflicts(held:Held,tool:Tool,lane:number,person:string){
  return (held.job.tool===tool&&held.job.lane===lane)||(person===held.person&&hands(held.job.tool)&&hands(tool))
}
function slot(list:Held[],step:Step,person:string,lane:number,earliest:number){
  const clean=step.tool==='group'?purge:0
  let at=earliest
  for(const held of list){
    const j=held.job
    if(j.from>=at+step.minutes+clean)break
    if(conflicts(held,step.tool,lane,person))at=Math.max(at,j.to+reset(j))
  }
  return at
}
function firstSlot(g:Game,held:Held[],step:Step,person:string,earliest:number){
  let lane=0,from=slot(held,step,person,0,earliest)
  for(let i=1;i<lanes(g,step.tool);i++){
    const t=slot(held,step,person,i,earliest)
    if(t<from){lane=i;from=t}
  }
  return {lane,from}
}

// A dose is only useful when a head is about to be free. If the group
// still has a whole shot to pull, wait and check the grinder again nearer
// the time. The next basket can be ready during the brief rinse. Every
// retry moves beyond a booked extraction, never shifting another ticket.
function doseSlot(g:Game,held:Held[],dose:Step,shot:Step,person:string,earliest:number){
  let start=earliest
  while(true){
    const grind=firstSlot(g,held,dose,person,start)
    const end=grind.from+dose.minutes
    const group=firstSlot(g,held,shot,person,end)
    if(group.from-end<=purge+1e-8)return grind
    start=group.from-purge-dose.minutes
  }
}

// A shop’s quoted time includes measuring, setting out cups, fetching
// chilled ingredients, plating and labelling. Do this work before starting
// the drink. Never stretch the pump, steep or blender to fill the quote.
function prepare(recipe:Step[],minutes:number){
  const groups:Step[][]=[]
  for(const step of recipe)(groups[step.cup]??=[]).push(step)
  // A straight espresso goes directly from the grinder to the group.
  // Leave room to stage the next dose while this one runs.
  const staging=groups.map(cup=>cup.at(-1)?.tool==='finish'&&
    cup.some(j=>j.tool==='steam'||j.tool==='whisk'||j.tool==='assemble'||j.tool==='blend'))
  const base=recipe.reduce((sum,j)=>sum+j.minutes,0)
  const count=staging.filter(Boolean).length
  const handoff=count?Math.max(.1,Math.min(.22,minutes-base)):.22
  const steps:Step[]=[]
  const quote=(minutes-base-handoff)/Math.max(1,count)
  // A novice may need a longer readback, but even with worn tools,
  // fatigue and a lesson, measuring one serving can't take forever.
  // A soft limit preserves differences between skill levels.
  const margin=quote>1.14 ? 1.14+.8*(quote-1.14)/(.8+quote-1.14) : Math.max(.09,quote)
  for(const [cup,jobs] of groups.entries()){
    if(staging[cup])steps.push({tool:'stage',cup,minutes:margin})
    steps.push(...jobs)
  }
  return {steps,handoff}
}

// Set out a round of cups, ingredients and labels together. Start long
// infusions early so the pour-over can draw down during that setup.
// The line on the receipt still identifies every cup after scheduling.
function roundSteps(steps:Step[],prepack:boolean,owner:boolean){
  const drinks=steps.filter(step=>step.tool==='finish')
  if(drinks.length<2&&!prepack)return steps
  const brews=new Set(steps.filter(j=>j.tool==='filter'||j.tool==='tea').map(j=>j.cup))
  const first=prepack||owner
  function rank(j:Step){
    if(j.tool==='pack')return first?0:4
    if(brews.has(j.cup))return 1
    return j.tool==='stage'?2:3
  }
  return [...steps].sort((a,b)=>rank(a)-rank(b))
}

export function barPlan(g:Game,o:Order,person:string,minutes:number,replacement=false){
  const jobs:BarJob[]=[],held=heldBy(g,o)
  const recipe=tasks(g,o,replacement)
  const {steps,handoff}=prepare(recipe,minutes)
  const ends:number[]=[]
  // A lone employee bags the pastries before starting the drinks.
  // When a colleague is free they can collect cakes during extraction.
  const mixed=steps.some(j=>j.tool==='pack')&&steps.some(j=>j.tool!=='pack')
  const prepack=mixed&&person!=='player'&&!g.staff.some(e=>e.id!==person&&scheduled(g,e)&&
    !g.orders.some(q=>q.status==='making'&&q.assigned===e.id||q.till?.id===e.id&&q.checkoutAt!==undefined))
  const queue=roundSteps(steps,prepack,person==='player')
  let counter=g.time
  let end=g.time
  // Work on the next cup while this basket draws down or tea steeps.
  // Different people can use different tools at the very same instant.
  for(const [index,step] of queue.entries()){
    const earliest=ends[step.cup]??(step.tool==='pack'?g.time:counter)
    held.sort((a,b)=>a.job.from-b.job.from)
    const next=queue[index+1]
    const {from,lane}=step.tool==='grind'&&next?.tool==='group'&&step.cup===next.cup?
      doseSlot(g,held,step,next,person,earliest):firstSlot(g,held,step,person,earliest)
    const to=from+step.minutes
    const job={tool:step.tool,cup:step.cup,lane,from,to}
    if(prepack&&step.tool==='pack')counter=to+.85
    jobs.push(job)
    held.push({job,person})
    ends[step.cup]=to
    end=Math.max(end,to)
  }
  // Keep the receipt's cup numbers and ingredient order stable, even
  // if a side item was ready before the first drink.
  if(queue!==steps)jobs.sort((a,b)=>a.cup-b.cup)
  // Nothing else waits behind the final drink except the call at the pass.
  const duration=Math.round((end-g.time+handoff)*1e8)/1e8
  return {bar:jobs,duration}
}

export function pouring(g:Game):(Order|null)[]{
  const result=Array<Order|null>(espressoHeads(g)).fill(null)
  for(const o of g.orders)if(o.status==='making'&&o.bar){
    for(const j of o.bar)if(j.tool==='group'&&g.time>=j.from&&g.time<j.to)result[j.lane]=o
  }
  return result
}
const labels:Record<Tool,string>={
  stage:'Setting up',grind:'Grinding',group:'Pulling',steam:'Steaming',filter:'Brewing',tea:'Steeping',
  whisk:'Whisking',blend:'Blending',assemble:'Mixing',pack:'Packing',finish:'Finishing',
}
export function barStage(g:Game,o:Order){
  if(o.status!=='making')return o.status==='waiting'?'Waiting':'Ready'
  if(!o.bar)return 'In prep'
  const active=o.bar.filter(j=>j.from<=g.time&&j.to>g.time)
  const group=active.find(j=>j.tool==='group')
  if(group)return 'Group '+(group.lane+1)
  if(active.length)return labels[active[0].tool]
  // Jobs are stored in receipt order. After a round is staged the next
  // action can belong to a later cup or a different station.
  let next:BarJob|undefined
  for(const j of o.bar)if(j.from>g.time&&(!next||next.from>j.from))next=j
  return !next?'Calling out':next.tool==='group'?'Next on '+(next.lane+1):'In prep'
}

export function validBar(g:Game){
  // A legacy shift has no operation records. Old versions only allowed one
  // owner ticket at a time. Keep those jobs on their original timers.
  const making=g.orders.filter(o=>o.status==='making')
  const owner=making.filter(o=>o.assigned==='player')
  if(owner.length>barLimit||owner.filter(o=>!o.bar).length>1)return false
  const busy:Held[]=[]
  for(const o of g.orders){
    if(o.bar===undefined)continue
    if(o.status!=='making'||!Array.isArray(o.bar))return false
    // Do not invalidate a shift saved while a shorter legacy brew was running.
    const oldFilter=o.bar.some(j=>j?.tool==='filter'&&j.to===j.from+.65)
    const oldDose=o.bar.some(j=>j?.tool==='grind'&&j.to===j.from+.21)
    const oldWrap=o.bar.some(j=>j?.tool==='pack'&&j.to===j.from+.32)
    const recipe=tasks(g,o,o.remedy==='remake',oldFilter,oldDose,oldWrap)
    // Existing checks predating staging retain their published times.
    const stage=o.bar.find(j=>j?.tool==='stage')
    const steps=stage?prepare(recipe,0).steps:recipe
    if(steps.length!==o.bar.length)return false
    const ends:number[]=[]
    for(const [i,j] of o.bar.entries()){
      const s=steps[i]
      const oldFinish=s.tool==='finish'&&s.minutes===.24&&j?.to===j?.from+.15
      if(!j||j.tool!==s.tool||s.cup!==j.cup||!Number.isInteger(j.lane)||j.lane<0||j.lane>=lanes(g,j.tool)||
        !Number.isFinite(j.from)||j.from<(ends[j.cup]??o.startedAt)||!Number.isFinite(j.to)||j.to>o.readyAt||
        (s.tool==='stage'?j.to-j.from<.089999||j.to-j.from>1.940001:!oldFinish&&j.to!==j.from+s.minutes))return false
      if(busy.some(b=>conflicts(b,j.tool,j.lane,o.assigned!)&&
        b.job.to+reset(b.job)>j.from&&b.job.from<j.to+reset(j)))return false
      ends[j.cup]=j.to
      busy.push({job:j,person:o.assigned!})
    }
  }
  return true
}
