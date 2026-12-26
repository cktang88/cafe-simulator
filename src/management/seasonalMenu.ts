import {addProduct,designProduct,restoreSpecial} from '../sim/products'
import {MAX_PRODUCTS,MAX_SPECIALS} from '../sim/catalog'
import {log,money,cents} from '../sim/common'
import {ingredientCost} from '../sim/inventory'
import {withinReach} from '../sim/market'
import {icedPreference,season,seasonEnd,seasonalTaste} from '../sim/seasons'
import type {Game,Product,ProductDesign,Result} from '../sim/types'
import {listedPortions} from './sellable'

function suggestion(g:Game,index:number){
  const [title,base,flavor,temp]=season(g.day).ideas[index]
  // Reuse a recipe even if its owner changed its name, price or milk art.
  const saved=g.products.find(p=>p.base===base&&p.temp===temp&&p.flavor===flavor&&
    !p.topping&&p.milk!=='oat'&&!p.decaf)
  if(saved)return saved
  let name:string=title
  for(let i=2;g.products.some(p=>p.name.toLowerCase()===name.toLowerCase());i++)name=title+' '+i
  const p=designProduct({name,base,temp,flavor,topping:'',price:0,color:'#efe4ce'})
  p.price=p.suggested
  return p
}

// No packs or trays are bought here. A waiting ticket has first claim on
// milk, cups and every other ingredient. Keep the player's standing stars.
export function seasonalMenu(g:Game){
  const current=season(g.day),until=seasonEnd(g.day)
  const active=g.products.find(p=>p.rotation)
  const room=!!active||g.products.filter(p=>p.special).length<MAX_SPECIALS
  const cup=g.house?.service==='here'?0:ingredientCost({cups:1})
  const iced=icedPreference[g.weather]>=.5
  const ideas=current.ideas.map((_,i)=>suggestion(g,i))
  const recipes=[...ideas,...g.products.filter(p=>p.temp&&!ideas.includes(p))]
  const choices=recipes.filter(p=>!p.special||p.rotation).map(p=>{
    const count=listedPortions(g,p)
    const reason=!p.id&&g.products.length>=MAX_PRODUCTS?'Recipe book full':
      !count?'Sold out':!withinReach(p)?'Above guest budgets':p.price<=cents(p.cost+cup)?'Check the margin':''
    const matches=seasonalTaste(g.day,p)>1
    const fitsWeather=iced===(p.temp==='iced')
    return {id:p.id||'idea-'+ideas.indexOf(p),p,count,reason,matches,fitsWeather}
  })
  const best=choices.find(c=>!c.reason&&c.matches&&c.fitsWeather)??choices.find(c=>!c.reason&&c.matches)??
    choices.find(c=>!c.reason)??choices[0]
  const feature=active?choices.find(c=>c.p===active):undefined
  return {current,until,room,iced,ideas,choices,feature,best}
}

export function postSeasonal(g:Game,id:string,through:number):Result{
  if(g.event||g.phase!=='planning'&&g.phase!=='open')return 'Choose a drink before closing.'
  const menu=seasonalMenu(g)
  if(!menu.room)return 'Remove a star to make room for a seasonal drink.'
  const choice=menu.choices.find(c=>c.id===id)
  if(!choice||through!==g.day&&through!==menu.until)return 'That selection has changed.'
  if(choice.reason)return choice.reason
  let p:Product=choice.p
  const listed=p.rotation?.listed??(!!p.id&&p.enabled)
  if(!p.id){
    const error=addProduct(g,p)
    if(error)return error
    p=g.products.at(-1)!
  }
  const previous=menu.feature?.p
  if(previous&&previous!==p)restoreSpecial(previous)
  p.rotation={through,listed}
  p.special=p.enabled=true
  log(g,p.name+' featured at '+money(p.price)+(through===g.day?' until closing.':' through day '+through+'.'))
  return null
}

// Keep a recipe draft private until both the name and the feature pass.
// A failed posting must not consume a recipe ID or cost a permanent star.
export function postSeasonalDesign(g:Game,design:ProductDesign,through:number):Result{
  const draft={...g,products:g.products.slice()}
  const issue=addProduct(draft,design)
  if(issue)return issue
  const recipe=draft.products.at(-1)!
  recipe.enabled=false
  const blocked=postSeasonal(draft,recipe.id,through)
  if(blocked)return blocked
  Object.assign(g,draft)
  return null
}

export function endSeasonal(g:Game,id:string):Result{
  const p=g.products.find(p=>p.id===id&&p.rotation)
  if(!p)return 'That feature has ended.'
  restoreSpecial(p)
  log(g,p.name+(p.enabled?' is back on the regular menu.':' is back in the recipe book.'))
  return null
}
