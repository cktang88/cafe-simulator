import {preferenceRoll} from './common'
import type {CompanionCup,Product,Visit} from './types'

type Preference=Pick<CompanionCup,'favorite'|'oat'|'decaf'|'modifier'>|Visit
export interface FoodChoices {oat:boolean;decaf:boolean;skipDairy:boolean;skipNuts:boolean}

// A milk preference only affects the drink. A few people consistently
// avoid known dairy or nut ingredients in food and toppings as well.
// This governs recipe selection, not a guarantee about cross-contact.
export function foodChoices(name:string,prior?:Preference):FoodChoices{
  const skipDairy=preferenceRoll(name,9015)<.04
  return {
    skipDairy,skipNuts:preferenceRoll(name,9016)<.03,
    oat:skipDairy||!!prior?.oat||prior?.modifier==='Oat milk',
    decaf:!!prior?.decaf||prior?.modifier==='Decaf',
  }
}
export function caffeinated(p:Product){
  const a=p.ingredients
  return !!(a.matcha||a.cold||a.chai||a.tea&&p.base!=='herbal-tea')
}

// Return the required modification or null if the listed recipe cannot
// meet the request. The till only permits one modification on a line.
// A custom decaf or oat base can therefore be especially useful.
export function requiredChoice(p:Product,food:FoodChoices):string|null{
  if(p.category==='merch')return ''
  const a=p.ingredients
  if(food.skipNuts&&(a.nuts||p.flavor==='hazelnut'))return null
  if(food.skipDairy&&(a.butter||a.cream||a.chips||!p.temp&&a.milk))return null
  if(food.decaf&&caffeinated(p))return null
  if(!p.temp)return ''
  if(food.oat&&a.cream)return null
  if(food.oat&&a.milk&&food.decaf&&a.beans)return null
  if(food.decaf&&a.beans)return 'Decaf'
  if(food.oat&&a.milk)return 'Oat milk'
  return ''
}

// A shared extra, or one pastry per person, has to suit every seat.
// Keep companion numbers in the same order as the cups on the ticket.
export function forEveryone(name:string,count:number,visit?:Visit){
  const choices=Array.from({length:count},(_,i)=>i?
    foodChoices(name+'#'+i,visit?.round?.[i-1]):foodChoices(name,visit))
  return (p:Product)=>choices.every(diet=>requiredChoice(p,diet)!==null)
}
