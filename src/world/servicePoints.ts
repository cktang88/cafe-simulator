import type {Brand,Game,Order,Product} from '../sim'
import type {BarJob} from '../sim/barFlow'
import {registerPosition} from './places'

// Installation coordinates in metres. The espresso station faces +Z,
// while the rear prep bench and its moving parts face -Z.
export const barX=-1.57,barY=registerPosition[1],teaX=.14,teaY=.94,teaZ=3.85

export function usesBlender(p:Product){
  return p.base==='frappe'||p.base==='smoothie'
}

export function iceAtBar(o:Order,cup:number,p:Product){
  return o.assigned!=='player'&&!!o.assigned&&p.temp==='iced'&&p.base!=='filter'&&!usesBlender(p)
    &&o.bar?.some(k=>k.cup===cup&&k.tool==='group')
}

// A booked assembly lane has one physical vessel. Use the same point
// for the measured drink and the hands that steady it. Avoid crossing
// the aisle to add ice after a shot, or walking a smoothie to the motor.
export function assemblyPoint(o:Order,j:BarJob,p:Product){
  if(iceAtBar(o,j.cup,p))return {x:barX+.123-.105*j.lane,y:barY,z:.399}
  if(o.assigned&&o.assigned!=='player'&&usesBlender(p))return {x:teaX-.736+.105*j.lane,y:teaY,z:teaZ-.272}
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
  const tap=server&&tea&&!hot?'hot':server&&water&&!cold&&p.temp==='iced'&&!iceAtBar(o,j.cup,p)?'cold':'jug'
  return {stage,tap} as const
}

export interface ToolTask{
  tool:BarJob['tool']|'till'
  from:number
  to:number
  level:number
  lane:number
  cup?:{x:number;y:number;z:number}
  pack?:{brand:Brand;toGo:boolean;base:string}
}

export function toolTask(g:Game,o:Order,j:BarJob,p?:Product):ToolTask|undefined{
  const {tool,from,to,lane}=j
  const task:ToolTask={tool,from,to,lane,level:g.equipment.espresso.level}
  if(tool==='assemble'&&p){
    if(doseStage(g,o,j,p).tap==='jug')task.cup=assemblyPoint(o,j,p)
  }
  if(tool==='pack'){
    if(!p||p.category!=='bakery')return
    task.pack={brand:g.brand,toGo:o.takeaway,base:p.base}
    // Use the finishing margin for the paper fold and handoff. Never
    // extend one product's gesture into a second active packing step.
    const next=o.bar?.find(k=>k.tool==='pack'&&k.from>=to)
    task.to=Math.min(next?.from??Infinity,o.readyAt??to,from+1.04)
  }
  return task
}
