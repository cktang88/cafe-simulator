import { available, freeQty, productionQuote, type Game, type Product } from './sim'

interface Tray {
  recipe:Product
  amount:number
}

/** Suggest one tray from the oldest lot. Waiting tickets have first claim,
 * even when a newer delivery has already arrived. This is advice only. */
export function pantryTray(g:Game,id:string):Tray|undefined {
  const stock=g.inventory[id]
  const lot=stock.lots[0]
  if(lot?.expires!==g.day+1)return
  const remainder=lot.qty-Math.max(0,stock.qty-freeQty(g,id))
  if(remainder<=0)return
  let best:Tray|undefined
  for(const recipe of g.products){
    if(recipe.category!=='bakery'||!recipe.enabled||!recipe.ingredients[id]||recipe.price<=recipe.cost)continue
    // A tray near closing risks replacing ingredient waste with pastry waste.
    if(available(g,recipe)>2||g.batches.some(batch=>batch.productId===recipe.id))continue
    const quote=productionQuote(g,recipe)
    if(quote.blocked||quote.charge||quote.readyAt!==null && quote.readyAt+60>g.closeHour*60)continue
    const amount=recipe.ingredients[id]*quote.units
    if(amount>remainder+1e-6)continue
    if(!best||amount>best.amount||amount===best.amount&&recipe.price-recipe.cost>best.recipe.price-best.recipe.cost){
      best={recipe,amount}
    }
  }
  return best
}
