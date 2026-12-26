import type { Product } from './types'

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
