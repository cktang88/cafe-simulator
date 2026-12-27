import type {Game, Visit} from './sim/types'
import {story} from './sim/stories'
import {customerPortrait} from './sim/customers'
import {complaint} from './sim/cupCheck'

// The guest book is a view of past orders. Never rebuild an old ticket from
// the current menu, which may have changed since a guest's last visit.
export function guestRecords(g:Game){
  const products=new Map(g.products.map(p=>[p.id,p]))
  return Object.entries(g.regulars).map(([name,count])=>{
    const visit=g.visits[name]
    const current=products.get(visit.favorite)
    const item=visit.itemName||current?.name||'Retired item'
    const notes=visitNotes(visit)
    if(!current)notes.push('Retired from the menu')
    else{
      if(item!==current.name)notes.push('Now called '+current.name)
      if(!current.enabled)notes.push('Off the menu')
    }
    const qty=!visit.round&&visit.party&&visit.party>1?visit.party+' × ':''
    const order=qty+item+(visit.modifier?' · '+visit.modifier:'')
    return {name,count,visit,order,notes,portrait:customerPortrait(name),
      keywords:normalize([name,order,visit.persona,...notes].join(' '))}
  }).sort((a,b)=>b.visit.day-a.visit.day||b.count-a.count||a.name.localeCompare(b.name,'en'))
}
export type GuestRecord=ReturnType<typeof guestRecords>[number]

export function normalize(input:string){
  return input.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim()
}

function visitNotes(v:Visit):string[]{
  const notes:string[]=[]
  if(v.takeaway!==undefined){
    const method=v.takeaway?'To go':'For here'
    const switched=v.takeaway===v.wantsSeat
    notes.push(method+(switched?(v.wantsSeat?' · Wanted a seat':' · Wanted takeaway'):''))
  }
  if(v.round){
    const other=v.round.map(c=>c.itemName+(c.modifier?' ('+c.modifier.toLowerCase()+')':''))
    notes.push('Also ordered '+other.join(' and '))
  }
  const preferences=[v.oat&&'oat milk',v.decaf&&'decaf'].filter(Boolean)
  if(preferences.length)notes.push('Prefers '+preferences.join(' and '))
  const pending=story(v)
  if(pending)notes.push('Last chat · “'+pending[1]+'”')
  if(v.concern)notes.push('“'+complaint(v.concern)+'” · '+(v.remedy==='remake'?'Remade':v.remedy==='credit'?'25% off one cup':'Unresolved'))
  return notes
}
