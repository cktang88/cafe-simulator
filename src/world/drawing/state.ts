import type {Game,Order,Product,Visit} from '../../sim/types'
import type {BackFocus} from '../backView'
import type {View} from '../room'

// A room can outlive many edits. Preserve object identity where the scene
// holds on to a real ticket, a plated pastry, a tray, or an occupied seat.
// Identity never crosses the network or becomes part of a saved shop.
type Durable='products'|'orders'|'guests'|'clearing'|'batches'|'staff'
type Shared=Omit<Game,'visits'|'regulars'|'history'|'log'>
type Repeat=[string,Visit,number,number]
export type Update={
  state:Shared
  ids:Record<Durable,number[]>
  changes:Repeat[]
  reset:boolean
}
const keys:Durable[]=['products','orders','guests','clearing','batches','staff']
export function publisher(){
  const refs=new WeakMap<object,number>()
  let next=0,day=-1,sold=-1
  const id=(target:object)=>{
    let number=refs.get(target)
    if(number===undefined)refs.set(target,number=++next)
    return number
  }
  const seen=new Map<string,Visit>()
  let sitting=new Set<string>()
  return (g:Game):Update=>{
    const {visits,regulars,history:_,log:__,...state}=g
    const ids={} as Update['ids']
    for(const key of keys)ids[key]=(state[key]??[]).map(id)
    const reset=day!==g.day
    const changes:Repeat[]=[]
    // The guest book can span hundreds of days. Transfer it once per
    // morning, then only updates. A check-in can change a rating in place
    // even after a party has left in the same accelerated simulation step.
    const names=new Set(g.guests.map(q=>q.customer))
    const visiting=new Set([...names,...sitting])
    if(reset||g.today.served!==sold){
      if(reset)seen.clear()
      for(const name in visits)if(visits[name]!==seen.get(name))visiting.add(name)
    }
    for(const name of visiting){
      const v=visits[name]
      if(!v)continue
      changes.push([name,v,regulars[name],id(v)])
      seen.set(name,v)
    }
    sitting=names
    day=g.day;sold=g.today.served
    return {state,ids,changes,reset}
  }
}
const sync=(target:object,source:object)=>{
  for(const name of Object.keys(target)){
    if(!Object.hasOwn(source,name))Reflect.deleteProperty(target,name)
  }
  return Object.assign(target,source)
}

export function subscriber(){
  let refs=new Map<number,object>()
  const visits=new Map<string,number>()
  const g={visits:{},regulars:{},history:[],log:[]} as unknown as Game
  return ({state,ids,changes,reset}:Update)=>{
    const fresh=new Map<number,object>()
    for(const key of keys){
      const items:object[]|undefined=state[key]
      if(!items)continue
      for(let i=0;i<items.length;i++){
        const number=ids[key][i]
        const existing=refs.get(number),item=items[i]
        if(existing){
          if(key==='products'){
            const {edition}=existing as Product,p=item as Product
            if(edition&&p.edition&&JSON.stringify(edition)===JSON.stringify(p.edition))p.edition=edition
          }
          items[i]=sync(existing,item)
        }
        fresh.set(number,items[i])
      }
    }
    refs=fresh
    if(reset){visits.clear();g.visits={};g.regulars={}}
    for(const [name,visit,times,token] of changes){
      if(visits.get(name)===token)sync(g.visits[name],visit)
      else {g.visits[name]=visit;visits.set(name,token)}
      if(times!==undefined)g.regulars[name]=times
    }
    for(const k of Object.keys(g)){
      if(k!=='visits'&&k!=='regulars'&&k!=='log'&&k!=='history'&&!Object.hasOwn(state,k))Reflect.deleteProperty(g,k)
    }
    return Object.assign(g,state)
  }
}

export type Frame={
  lastPickup?:string;morningGuest?:number;watch?:boolean;speaker?:string;speed:number;paused:boolean;explore:boolean;view:View
  ticket?:Order;backFocus:BackFocus|null
}
export function framing(g:Game,p:Frame){
  const b=p.backFocus
  const focus=b?{bay:b.bay,item:b.item,drag:b.drag,shaped:b.shaped,load:b.load,
    tray:b.pull?g.batches.indexOf(b.pull):-1,grip:!!b.grip,shelves:!!b.shelves}:null
  return {lastPickup:p.lastPickup,morningGuest:p.morningGuest,view:p.view,watch:p.watch,speed:p.speed,paused:p.paused,speaker:p.speaker,explore:p.explore,ticket:p.ticket?.id,focus}
}
export type Framing=ReturnType<typeof framing>
export function bind(g:Game,f:Framing,grip:BackFocus['grip'],shelves:BackFocus['shelves']):Frame{
  const {focus,ticket,...rest}=f
  const backFocus=focus?{...focus,pull:g.batches[focus.tray],grip:focus.grip?grip:undefined,shelves:focus.shelves?shelves:undefined}:null
  return {...rest,ticket:g.orders.find(o=>o.id===ticket),backFocus}
}
