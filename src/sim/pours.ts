import type {ProductDesign} from './types'

export const pours = ['heart','tulip','rosetta','plain'] as const
export type Pour = typeof pours[number]
type Recipe = Pick<ProductDesign,'base'|'temp'|'topping'|'pour'>

// A cap of sweet foam or cream covers the milk surface. Light sprinkles
// and drizzles still let the design show through.
export function housePour(p:Recipe): Pour | undefined {
  if (p.temp !== 'hot' || p.topping === 'foam' || p.topping === 'cream') return
  switch (p.base) {
    case 'latte': return p.pour ?? 'tulip'
    case 'flat-white': case 'cortado': return p.pour ?? 'heart'
    case 'mocha': case 'matcha': return p.pour ?? 'rosetta'
  }
}

export function validPour(p:Recipe) {
  return p.pour === undefined || pours.includes(p.pour) && !!housePour(p)
}
