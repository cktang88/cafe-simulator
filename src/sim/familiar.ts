import {log} from './common'
import type {Employee, Game, Order, Visit} from './types'

// Distinct from the guest book. A barista can remember their own last
// pour even if somebody else served this customer in the meantime.
export interface Encounter {
  day:number
  item:string
  modifier:string
  meetings:number
  check?:true
}
export type Recognition='usual'|'switch'|'check'
export interface ReturnNote {
  count:number
  customer:string
  kind:Recognition
  drink:string
  modifier:string
}

export function remembers(g:Game,o:Order,e:Employee):Recognition|undefined{
  if(!o.regular||o.patience===48||o.preorder)return
  const prior=g.visits[o.customer]?.hosts?.[e.id]
  if(!prior)return
  const days=3+Math.floor(e.hospitality/10)+(e.id==='mei'?9:0)+Math.min(12,(prior.meetings-1)*3)
  if(prior.day>=g.day||g.day-prior.day>days)return
  if(prior.item!==o.items[0].productId||prior.modifier!==o.modifier)return 'switch'
  return prior.check?'check':'usual'
}

export function recognitionLine(e:Employee,kind:Recognition,o:Order){
  const name=e.name.split(' ')[0]
  if(kind==='check')return 'Thanks for checking, '+name+'. I appreciate it.'
  if(kind==='switch')return 'Hi, '+name+'! A little different today, please.'
  if(o.modifier)return name+', you remembered! '+o.modifier+' again, please.'
  return !o.takeaway?'Good to see you, '+name+'. I’m staying today.':'Thanks, '+name+'. Just the way you made it last time.'
}

// Record only paid walk-ins. A phone booking for a group must not
// overwrite an individual's preferences, or teach a new employee their usual.
export function meet(g:Game,o:Order,e?:Employee):Visit['hosts']{
  const prior=g.visits[o.customer]?.hosts
  if(!e||o.preorder||o.patience===48)return prior
  const kind=remembers(g,o,e)
  const old=prior?.[e.id]
  const main=o.items[0]
  if(kind){
    const notes=g.today.welcomes??={}
    const count=(notes[e.id]?.count??0)+1
    notes[e.id]={count,kind,customer:o.customer,drink:main.name,modifier:o.modifier}
    if(count===1){
      const action=kind==='usual'?' remembered the usual for ':kind==='check'?
        ' checked last time’s drink with ':' confirmed a new order for '
      log(g,e.name.split(' ')[0]+action+o.customer+'.')
    }
  }
  const encounter:Encounter={day:g.day,item:main.productId,modifier:o.modifier,
    meetings:1+(old?.meetings??0),...(o.concern?{check:true}:{})}
  return {...prior,[e.id]:encounter}
}
