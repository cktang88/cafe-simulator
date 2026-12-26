import {merge} from './inventory'
import type {Order,Product} from './types'

// The lead request lives on the ticket for compatibility with older saves,
// owner prep and the guest book. Later requests belong to their own line.
export function lineRequest(order:Pick<Order,'modifier'|'items'>,i:number){
  return i===0?order.modifier:order.items[i].modifier??''
}

export function upcharge(modifier:string){
  return modifier==='Oat milk'?.75:modifier==='Extra shot'?1:0
}

export function accepts(p:Product,modifier:string){
  const a=p.ingredients
  switch(modifier){
    case 'Decaf': case 'Extra shot':return !!a.beans
    case 'Oat milk':return !!a.milk
    case 'Extra hot':return !!a.milk&&p.temp==='hot'
    case 'Half sweet':return !!a.syrup
    case 'Light ice':return p.temp==='iced'
    default:return modifier===''
  }
}

// Change the recipe for this line before adding it to the round. Decaf
// in one guest's cup must never replace a neighbour's regular espresso.
export function portionsFor(p:Product,modifier:string,n=1){
  const a=merge({},p.ingredients,n)
  switch(modifier){
    case 'Oat milk': a.oat=a.milk;delete a.milk;break
    case 'Decaf': a.decaf=a.beans;delete a.beans;break
    case 'Extra shot': a.beans+=9*n;break
    case 'Half sweet': a.syrup=Math.ceil(a.syrup/2);break
  }
  return a
}
