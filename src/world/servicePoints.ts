import type {Brand,Game,Order,Product} from '../sim'
import type {BarJob} from '../sim/barFlow'
import {counterPlan} from './counterPlan'
import {planDisplay,trayOrder} from './retailPlan'
import {registerPosition} from './places'
import {cupRecipe,cupRequest} from './activeCup'
import {milkDose,steamDose,type MilkDose} from './milkLevel'
import {drinkBlend,hex} from './drinkLiquid'

// Installation coordinates in metres. The espresso station faces +Z,
// while the rear prep bench and its moving parts face -Z.
export const barX=-1.57,barY=registerPosition[1],teaX=.14,teaY=.94,teaZ=3.85

export function usesBlender(p:Product){
  return p.base==='frappe'||p.base==='smoothie'
}

// Chai, matcha and drinking chocolate with hot milk need the wand
// immediately after measuring or whisking. Work on the clear strip
// between the drip tray and the counter edge.
export function needsWand(p:Product){
  return p.temp==='hot'&&!!(p.ingredients.milk||p.ingredients.oat)
}
export function assembleAtBar(o:Order,cup:number,p:Product){
  return !!o.assigned&&p.base!=='filter'&&!usesBlender(p)
    &&o.bar?.some(k=>k.cup===cup&&(k.tool==='group'||k.tool==='steam'))
}

// A booked assembly lane has one physical vessel. Use the same point
// for the measured drink and the hands that steady it. Avoid crossing
// the aisle to add ice after a shot, or walking a smoothie to the motor.
export function assemblyPoint(o:Order,j:BarJob,p:Product){
  if(assembleAtBar(o,j.cup,p))return {x:barX+.126-.105*j.lane,y:barY,z:.42}
  if(o.assigned&&usesBlender(p))return {x:teaX-.736+.105*j.lane,y:teaY,z:teaZ-.272}
  return {x:teaX+.197-.105*j.lane,y:teaY,z:teaZ-.092}
}

// A second assembly step finishes the drink over ice. Only the first
// simultaneous booking at each metered outlet draws from that tap.
export function doseStage(g:Game,o:Order,j:BarJob,p:Product,hot=false,cold=false){
  const server=g.equipment.prep.level===2
  const tea=!!p.ingredients.tea&&o.bar?.some(k=>k.cup===j.cup&&k.tool==='tea'&&k.from>=j.to)
  const finish=o.bar?.some(k=>k.cup===j.cup&&(k.tool==='assemble'||k.tool==='tea')&&k.from<j.from)
  const measure=o.bar?.some(k=>k.cup===j.cup&&k.tool==='assemble'&&k.from>j.from)
  const stage=tea?'hot water':finish?'finish':measure?'measure':'combine'
  const water=!finish&&(p.base==='lemonade'||p.base==='cold-brew'||p.base==='americano')
  const tap=server&&tea&&!hot?'hot':server&&water&&!cold&&p.temp==='iced'&&!assembleAtBar(o,j.cup,p)?'cold':'jug'
  return {stage,tap} as const
}

// The first two machines have the whisk bowl only 48 mm from the
// usual milk mark. Move a lone pitcher one place to the left so the
// bowl and its handle stay clear. The triple has room on either side.
export function ownerMark(g:Game,o:Order,cup:number,milk:boolean){
  const whisk=g.equipment.espresso.level<2&&o.bar?.some(j=>j.cup===cup&&j.tool==='whisk')
  const x=milk?whisk?-.15:-.04:-.116
  return {x:barX+x,y:barY,z:milk?.395:.406}
}

export function bakeSlot(g:Game,p:Product){
  // The case consolidates duplicate trays after filling the domes.
  // Prefer the stocked tray at eye level. If this was the last
  // portion, collect it from the near end of that shelf.
  const {trays}=counterPlan(planDisplay(g,'none'))
  return trayOrder.find(i=>trays[i]?.product===p)??3
}

export interface ToolTask{
  tool:BarJob['tool']|'till'
  from:number
  to:number
  level:number
  lane:number
  cup?:{x:number;y:number;z:number}
  setup?:{order:Order;milk:number;oat:boolean;target?:ToolTask['cup']}
  pack?:{brand:Brand;toGo:boolean;base:string;slot:number}
  steam?:MilkDose
  tap?:'hot'|'cold'
  ice?:number
  water?:boolean
  color?:number
}

export function toolTask(g:Game,o:Order,j:BarJob,p?:Product):ToolTask|undefined{
  const {tool,from,to,lane}=j
  if(tool==='filter'||tool==='whisk'||tool==='tea'||tool==='finish')return
  const task:ToolTask={tool,from,to,lane,level:g.equipment.espresso.level}
  if(tool==='steam'&&p)task.steam=steamDose(p,cupRequest(o,j.cup))
  if(tool==='stage'){
    if(!p?.temp)return
    const milk=needsWand(p)?milkDose(p):0
    const oat=p.milk==='oat'||cupRequest(o,j.cup)==='Oat milk'
    // Set the transfer glass exactly where the next dose starts if it
    // is a free-standing beaker. Only the booked step can run the tap.
    const next=o.bar?.find(k=>k.cup===j.cup&&k.from>=to)
    const target=!milk&&next?.tool==='assemble'&&doseStage(g,o,next,p).tap==='jug'?
      assemblyPoint(o,next,p):o.assigned==='player'&&assembleAtBar(o,j.cup,p)?ownerMark(g,o,j.cup,!!milk):undefined
    task.setup={order:o,milk,oat,target}
  }
  if(tool==='assemble'&&p){
    let hot=false,cold=false
    // Walk the same booking order as the running bench when a second
    // server measures a cup while the first is under the metered tap.
    if(g.equipment.prep.level===2)for(const other of g.orders){
      if(other===o)break
      if(other.status!=='making')continue
      for(const step of other.bar??[]){
        if(step.tool!=='assemble'||step.from>g.time||step.to<=g.time)continue
        const product=cupRecipe(g,other,step.cup)
        if(!product)continue
        const tap=doseStage(g,other,step,product,hot,cold).tap
        if(tap==='hot')hot=true
        if(tap==='cold')cold=true
      }
    }
    const {stage,tap}=doseStage(g,o,j,p,hot,cold)
    if(tap!=='jug'){
      task.tap=tap
      return task
    }
    task.cup=assemblyPoint(o,j,p)
    const modifier=cupRequest(o,j.cup)
    const recipe=drinkBlend(p,true,modifier)
    task.ice=stage==='finish'&&recipe.ice?(modifier==='Light ice'?5:10):0
    task.water=stage==='hot water'||p.base==='lemonade'||p.base==='americano'||p.base==='cold-brew'
    task.color=recipe.milk?0xf8e9cd:hex(recipe.high)
  }
  if(tool==='pack'){
    if(!p||p.category!=='bakery')return
    task.pack={brand:g.brand,toGo:o.takeaway,base:p.base,slot:bakeSlot(g,p)}
    // Use the finishing margin for the paper fold and handoff. Never
    // extend one product's gesture into a second active packing step.
    const next=o.bar?.find(k=>k.tool==='pack'&&k.from>=to)
    task.to=Math.min(next?.from??Infinity,o.readyAt||to,from+1.04)
  }
  return task
}
