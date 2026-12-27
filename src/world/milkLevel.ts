import type {Product} from '../sim'

// A 200 mL steaming jug gives a short cortado enough depth to work.
// Larger servings use the full stainless pitcher with a 40 mm inner
// radius at the foot. Units are metres except for the recipe in mL.
export function jugSize(ml:number){return ml<95?.8:1}
export function milkLevel(ml:number,scale=jugSize(ml)){
  return .003*scale+Math.min(.074*scale,ml/(4900*scale*scale))
}
export function milkDose(p:Product){return p.ingredients.milk||p.ingredients.oat||0}
export type MilkDose={ml:number;oat:boolean;expansion:number}
export function steamDose(p:Product,modifier:string,dose:MilkDose={ml:0,oat:false,expansion:0}){
  dose.ml=milkDose(p)
  dose.oat=p.milk==='oat'||modifier==='Oat milk'
  dose.expansion=p.base==='cappuccino'?.422:p.base==='flat-white'||p.base==='cortado'?.116:.216
  return dose
}

// Raise the jug as the air gets folded in. The nozzle ends 114 mm
// above the counter. Stretch near the surface, then roll deeper.
export function steamLevel(dose:MilkDose,t:number){
  const scale=jugSize(dose.ml)
  const lift=Math.min(1,t/.72)
  return milkLevel(dose.ml*(1+dose.expansion*lift*(2-lift)),scale)
}
export function pitcherBase(dose:MilkDose,t:number){
  const stretch=Math.min(1,t/.47)
  const surface=.119+.011*stretch*stretch*(3-2*stretch)
  return Math.max(.084,surface-steamLevel(dose,t))
}
