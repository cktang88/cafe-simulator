import {editProduct,MAX_SPECIALS,type Game,type Product} from '../sim'

export const starterMenus=[
  {id:'house', name:'House blend', ids:'espresso-hot americano-hot latte-hot latte-iced cappuccino-hot cold-brew-iced matcha-hot matcha-iced chai-hot lemonade-iced', special:'matcha-iced'},
  {id:'espresso', name:'Espresso bar', ids:'espresso-hot americano-hot americano-iced latte-hot latte-iced flat-white-hot cortado-hot cappuccino-hot mocha-hot cold-brew-iced', special:'flat-white-hot'},
  {id:'tea', name:'Matcha & tea', ids:'matcha-hot matcha-iced matcha-tonic-iced chai-iced chai-hot green-tea-hot herbal-tea-hot black-tea-iced smoothie-iced latte-hot', special:'matcha-tonic-iced'},
]

export type Listing=Pick<Product,'id'|'enabled'|'special'>

export function drinkList(g:Game):Listing[]{
  return g.products.filter(p=>p.temp&&!p.id.startsWith('custom-'))
    .map(({id,enabled,special})=>({id,enabled,special}))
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
  const feature=!unchanged&&slots<MAX_SPECIALS?listed.find(p=>p.id===menu.special&&!p.special):undefined
  const after=before.map(p=>({
    id:p.id,enabled:ids.has(p.id),special:ids.has(p.id)&&(p.special||p.id===feature?.id),
  }))
  return {before,after,added,removed,unchanged,feature,listed:after.filter(p=>p.enabled)}
}

export function applyListings(g:Game,next:Listing[]){
  // Release the departing specials first, then validate the complete
  // change on a private copy. A failed edit must not leave a half-set menu.
  const draft={...g,products:g.products.map(p=>({...p}))}
  for(const {id,enabled,special} of [...next].sort((a,b)=>Number(a.special)-Number(b.special))){
    const issue=editProduct(draft,id,{enabled,special})
    if(issue)return issue
  }
  for(const {id,enabled,special} of next){
    Object.assign(g.products.find(p=>p.id===id)!,{enabled,special})
  }
  return null
}
