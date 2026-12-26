import type { Game } from '../sim'
import { resolveDesign } from '../sim/design'
import { Shop } from './backKit'
import { buildRoom } from './backRoom'
import { bakehouse } from './backKitchen'
import { storeroom } from './backStock'

/** Independent 5 m rooms. Obstacles are world-space Box3s in userData.colliders. */
export function makeKitchen(game?: Game) {
  const shop = new Shop('kitchen',game && resolveDesign(game.decor.theme,game.decor.design))
  buildRoom(shop)
  bakehouse(shop, game)
  return shop.finish()
}

export function makeStock(game?: Game) {
  const shop = new Shop('stock',game && resolveDesign(game.decor.theme,game.decor.design),game?.brand)
  buildRoom(shop)
  storeroom(shop, game)
  return shop.finish()
}
