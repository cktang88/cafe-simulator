import { prepareStock } from './production'
import { finishBatches } from './products'
import type { Batch, Game, Result } from './types'

/** Use the shared supply quote and ticket reservations. Before opening the
 * clock is stopped, so the entire bake runs immediately as morning prep. */
export function loadOven(g: Game, productId: string, trays: number, quotedCharge: number): Result {
  if (!g.products.some(p => p.id === productId && p.category === 'bakery')) return 'Choose a pastry.'
  const error = prepareStock(g,productId,trays,quotedCharge)
  if (error) return error
  if (g.phase === 'open' && !g.batches.at(-1)!.supplierAt) g.batches.at(-1)!.loadedAt = g.time
  return null
}

export function pullTray(g: Game, batch: Batch): Result {
  // The shift may have advanced since the player opened the door. Never
  // transfer another batch, even one with the exact same recipe and time.
  if (!g.batches.includes(batch)) return 'That tray already left the oven.'
  if (batch.readyAt > g.time) return 'Wait for the oven bell.'
  finishBatches(g,batch)
  return null
}
