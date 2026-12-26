import {makeProducts} from '../sim/products'
import {editProduct,MAX_SPECIALS,type Game,type Product} from '../sim'

export const starterMenus=[
  {id:'house', name:'House blend', ids:'espresso-hot americano-hot latte-hot latte-iced cappuccino-hot cold-brew-iced matcha-hot matcha-iced chai-hot lemonade-iced', special:'matcha-iced'},
  {id:'espresso', name:'Espresso bar', ids:'espresso-hot americano-hot americano-iced latte-hot latte-iced flat-white-hot cortado-hot cappuccino-hot mocha-hot cold-brew-iced', special:'flat-white-hot'},
  {id:'tea', name:'Matcha & tea', ids:'matcha-hot matcha-iced matcha-tonic-iced chai-iced chai-hot green-tea-hot herbal-tea-hot black-tea-iced smoothie-iced latte-hot', special:'matcha-tonic-iced'},
]

export type Listing=Pick<Product,'id'|'enabled'|'special'|'daySpecial'|'rotation'>

export function drinkList(g:Game):Listing[]{
  return g.products.filter(p=>p.temp&&!p.id.startsWith('custom-'))
    .map(({id,enabled,special,daySpecial,rotation})=>({id,enabled,special,daySpecial,rotation}))
}

// Switching among untouched presets is a reversible one-tap preview. Keep
// the explicit proof for renamed drinks, price edits, custom specials or
// any other owner selection, including changes restored from a saved game.
const stockDrinks=new Map(makeProducts().filter(p=>p.temp).map(p=>[p.id,p]))
const recipeFields=['name','price','color','pour','milk','decaf','flavor','topping','temp','base'] as const
function isStarterSelection(g:Game){
  const drinks=g.products.filter(p=>p.temp)
  if(drinks.length!==stockDrinks.size||g.products.some(p=>!p.temp&&p.special))return false
  for(const p of drinks){
    const standard=stockDrinks.get(p.id)
    if(!standard||p.rotation||p.daySpecial||recipeFields.some(k=>p[k]!==standard[k]))return false
  }
  return starterMenus.some(menu=>{
    const listed=new Set(menu.ids.split(' '))
    return drinks.every(p=>p.enabled===listed.has(p.id)&&p.special===(p.id===menu.special))
  })
}

// A starter menu is a list of standard drinks, never a recipe reset. Keep
// prices, names, customer recipes and all specials still on the board.
export function previewMenu(g:Game,menu:typeof starterMenus[number]){
  const ids=new Set(menu.ids.split(' '))
  const before=drinkList(g)
  const listed=before.filter(p=>ids.has(p.id))
  const added=listed.filter(p=>!p.enabled)
  const removed=before.filter(p=>!ids.has(p.id)&&p.enabled)
  const unchanged=added.length+removed.length===0
  const slots=g.products.filter(p=>p.special).length-removed.filter(p=>p.special).length
  const preset=!unchanged&&isStarterSelection(g)
  const feature=!unchanged&&(preset||slots<MAX_SPECIALS)?listed.find(p=>p.id===menu.special&&!p.special):undefined
  const after=before.map(p=>{
    const enabled=ids.has(p.id)
    const special=preset?p.id===menu.special:enabled&&(p.special||p.id===feature?.id)
    return {id:p.id,enabled,special,daySpecial:special?p.daySpecial:undefined,rotation:special?p.rotation:undefined}
  })
  return {before,after,added,removed,unchanged,preset,feature,listed:after.filter(p=>p.enabled)}
}

export function applyListings(g:Game,next:Listing[]){
  // Release the departing specials first, then validate the complete
  // change on a private copy. A failed edit must not leave a half-set menu.
  const draft={...g,products:g.products.map(p=>({...p}))}
  for(const {id,enabled,special} of [...next].sort((a,b)=>Number(a.special)-Number(b.special))){
    const issue=editProduct(draft,id,{enabled,special})
    if(issue)return issue
  }
  // An imported setup can contain a timed feature. Removing its star
  // cancels the timer. Undo must restore the original end day as well.
  for(const {id,enabled,special,daySpecial,rotation} of next){
    const product=g.products.find(p=>p.id===id)!
    Object.assign(product,{enabled,special})
    if(special&&daySpecial)product.daySpecial=daySpecial
    else delete product.daySpecial
    if(special&&rotation)product.rotation=rotation
    else delete product.rotation
  }
  return null
}
