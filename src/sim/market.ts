import type { Game, Product } from './types'

// A guest's spending limit varies from 98% to just under 123% of their
// usual budget. The Foodie has the most flexible budget at 145% of list.
export function priceTolerance(budget: number, roll: number): number {
  return budget * (.98 + .25 * roll)
}

export function withinReach(product: Product): boolean {
  return product.price / product.suggested < priceTolerance(1.45, 1)
}

// Relative exposure of drinks, pastries and merchandise on a typical visit.
export const marketShares = [.82, .14, .04] as const

// Guests see a drink recipe once even if the café prints the same thing
// under twelve names. A lower price wins. Equal quotes honor a familiar
// name first, then the special. Back-of-house counts and saved IDs are
// untouched. Retail editions and one-off prints remain distinct designs.
export function distinctRecipes(products:Product[],favorite?:string){
  const byRecipe=new Map<string,Product>()
  for(const p of products){
    const key=p.category==='merch'?p.id:[p.base,p.temp,p.milk,p.decaf,p.flavor,p.topping].join('|')
    const old=byRecipe.get(key)
    if(!old||p.price<old.price||p.price===old.price&&
      (p.id===favorite||old.id!==favorite&&p.special&&!old.special))byRecipe.set(key,p)
  }
  return [...byRecipe.values()]
}

// Existing saves use this ledger key for a guest who wanted a drink.
export function lossLabel(g:Game,reason:string){
  return reason==='No drinks'&&g.products.some(p=>p.enabled&&p.temp)?'Drink selection':reason
}
