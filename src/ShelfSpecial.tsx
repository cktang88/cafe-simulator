import { Star } from 'lucide-react'
import { ProductArt } from './Art'
import { endPantrySpecial, pantrySpecial, startPantrySpecial } from './backroomAdvice'
import { qty } from './management/shelves'
import { bellTime } from './bakeNotes'
import { money, type Game, type Ingredient } from './sim'
import './shelfSpecial.css'

type Props={game:Game;item:Ingredient;change:(fn:()=>unknown)=>void}

// The order book and the physical shelf use the same offer, reservations
// and posted price. The café is paused on both screens.
export function ShelfSpecial({game:g,item,change}:Props){
  const active=g.products.find(p=>p.daySpecial&&p.ingredients[item.id])
  const offer=active?undefined:pantrySpecial(g,item.id)
  const recipe=active??offer?.recipe
  if(!recipe)return null
  const action=active?'End special':recipe.temp?'Feature today':'Bake '+offer!.count+' & feature today'
  const baking=active&&g.batches.find(b=>b.productId===recipe.id)
  const detail=active
    ? recipe.temp?'On the menu until close':baking?'In oven · Ready '+bellTime(baking.readyAt):'Until close · Bakes stay on the rack'
    : recipe.temp
      ? qty(recipe.ingredients[item.id],item)+' each · Up to '+offer!.count+' drinks'
      : qty(offer!.amount,item)+' per tray · '+(offer!.readyAt?'Ready '+bellTime(offer!.readyAt):'Ready at opening')
  return <button type="button" className="shelf-feature"
      aria-label={action+' · '+recipe.name+' · '+money(recipe.price)}
      onClick={e=>{
        if(e.detail>1)return
        change(()=>active?endPantrySpecial(g,recipe.id):startPantrySpecial(g,item.id,recipe.id))
      }}>
    <ProductArt product={recipe} brand={g.brand} size={44}/>
    <span>
      <strong>{recipe.name} · {money(recipe.price)}</strong>
      <small>{detail}</small>
      <em><Star size={14} fill={active?'currentColor':'none'}/> {action}</em>
    </span>
  </button>
}
