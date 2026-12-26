import { available, bake, BATCH_SIZE, editProduct, freeQty, MAX_SPECIALS, productionQuote, type Game, type Product, type Result } from './sim'
import { cents } from './sim/common'
import { ingredientCost } from './sim/inventory'
import { withinReach } from './sim/market'
import { restoreSpecial } from './sim/products'
import { listedPortions } from './management/sellable'

interface Tray {
  recipe:Product
  amount:number
}

function agingLot(g:Game,id:string,days:number) {
  const stock=g.inventory[id]
  const lot=stock?.lots[0]
  if(!lot?.expires||lot.expires>g.day+days)return 0
  return lot.qty-Math.max(0,stock.qty-freeQty(g,id))
}

function readyTray(g:Game,recipe:Product){
  if(available(g,recipe)>2||g.batches.some(b=>b.productId===recipe.id))return
  const quote=productionQuote(g,recipe)
  if(quote.blocked||quote.charge||quote.readyAt!==null&&quote.readyAt+60>g.closeHour*60)return
  return quote
}

/** Suggest one tray from the oldest lot. Waiting tickets have first claim,
 * even when a newer delivery has already arrived. This is advice only. */
export function pantryTray(g:Game,id:string):Tray|undefined {
  const remainder=agingLot(g,id,1)
  if(remainder<=0)return
  let best:Tray|undefined
  for(const recipe of g.products){
    if(recipe.category!=='bakery'||!recipe.enabled||!recipe.ingredients[id]||recipe.price<=recipe.cost)continue
    // A tray near closing risks replacing ingredient waste with pastry waste.
    const quote=readyTray(g,recipe)
    if(!quote)continue
    const amount=recipe.ingredients[id]*quote.units
    if(amount>remainder+1e-6)continue
    if(!best||amount>best.amount||amount===best.amount&&recipe.price-recipe.cost>best.recipe.price-best.recipe.cost){
      best={recipe,amount}
    }
  }
  return best
}

export interface PantryFeature {
  recipe:Product
  amount:number
  count:number
  readyAt:number|null
}

// Prioritize recipes that use a meaningful share of the oldest lot per
// serving. Only suggest a tray when it fits before the last hour of service.
export function pantrySpecial(g:Game,id:string):PantryFeature|undefined {
  if((g.phase!=='planning'&&g.phase!=='open')||g.event)return
  const remainder=agingLot(g,id,2)
  if(remainder<=0||g.products.filter(p=>p.special).length>=MAX_SPECIALS)return
  const cup=g.house?.service==='here'?0:ingredientCost({cups:1})
  let best:PantryFeature|undefined
  let score=0
  for(const recipe of g.products){
    const unit=recipe.ingredients[id]
    if(!unit||recipe.special||!withinReach(recipe)||recipe.price<=cents(recipe.cost+(recipe.temp?cup:0)))continue
    let count=0, readyAt:number|null=null
    if(recipe.temp){
      count=Math.min(Math.floor(remainder/unit),listedPortions(g,recipe))
    }else{
      if(recipe.category!=='bakery')continue
      const quote=readyTray(g,recipe)
      if(!quote||unit*quote.units>remainder+1e-6)continue
      count=quote.units
      readyAt=quote.readyAt
    }
    if(!count)continue
    const amount=unit*count
    const rank=unit*Math.min(BATCH_SIZE,count)*(recipe.enabled?1.15:1)
    if(rank>score){
      score=rank
      best={recipe,amount,count,readyAt}
    }
  }
  return best
}

export function startPantrySpecial(g:Game,id:string,recipeId:string):Result {
  const choice=pantrySpecial(g,id)
  if(!choice||choice.recipe.id!==recipeId)return 'Supplies or specials changed. Check the shelf again.'
  const recipe=choice.recipe
  const before=recipe.enabled?'listed':'off'
  const problem=editProduct(g,recipe.id,{special:true})
  if(problem)return problem
  recipe.daySpecial=before
  if(!recipe.temp){
    const error=bake(g,recipe.id,1)
    if(error){restoreSpecial(recipe);return error}
  }
  return null
}

export function endPantrySpecial(g:Game,recipeId:string):Result {
  const recipe=g.products.find(p=>p.id===recipeId&&p.daySpecial)
  if(!recipe)return 'This special has ended.'
  restoreSpecial(recipe)
  return null
}
