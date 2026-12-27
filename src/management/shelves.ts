import {BATCH_SIZE,freeQty,ingredients,type Game,type Ingredient} from '../sim'
import {deliveryTime,manifest,packsShort} from '../sim/deliveries'
import {stockBays,type StockBay} from '../world/backView'

export const areas:Record<StockBay,string>={
  roastery:'Coffee & tea',supplies:'Cups & syrups',baking:'Baking bins',dairy:'Chilled drinks',produce:'Food & fruit',
}
export const shelfOrder=Object.keys(areas) as StockBay[]
const byId=new Map(ingredients.map(i=>[i.id,i]))
export type Filter='all'|'low'|'soon'|'short'

function count(game:Game,item:Ingredient,bay:StockBay) {
  const stock=game.inventory[item.id]
  const due=stock.lots[0]?.expires||0
  const soon=!!due&&due<=game.day+2
  const free=freeQty(game,item.id)
  const held=stock.qty-free
  // A purchase target of zero skips automatic orders. It should not
  // suppress a warning if the next recipe or tray cannot be made.
  const low=(stock.par>0&&free<=stock.par*.25)||game.products.some(p=>{
    if(!p.enabled)return false
    if(item.id==='cups')return !!p.temp&&game.house?.service!=='here'&&free<1
    return (p.ingredients[item.id]||0)*(p.temp?1:BATCH_SIZE)>free
  })
  const short=packsShort(game,item)
  const incoming=manifest(game,item.id)
  return {item,bay,stock,free,held,low,short,due,soon,incoming}
}

export type Count=ReturnType<typeof count>
export function inventoryLines(g:Game) {
  return shelfOrder.flatMap(bay=>stockBays[bay].map(id=>count(g,byId.get(id)!,bay)))
}

export function shelfGroups(lines:Count[],filter:Filter,query:string){
  const needle=query.toLowerCase().trim()
  const shown=lines.filter(line=>(filter==='all'||line[filter])&&
    (line.item.name+' '+areas[line.bay]).toLowerCase().includes(needle))
  const urgent=shown.filter(line=>line.low||line.soon)
    .sort((a,b)=>Number(b.low)-Number(a.low)||Number(!b.free)-Number(!a.free)||
      (a.due||Infinity)-(b.due||Infinity))
  return [
    {label:'Check first',items:urgent},
    ...shelfOrder.map(bay=>({label:areas[bay],items:shown.filter(l=>l.bay===bay&&!l.low&&!l.soon)})),
  ].filter(group=>group.items.length)
}

export const qty=(n:number,i:Ingredient)=>Number(n.toFixed(2)).toLocaleString('en-US')+' '+i.unit
export function supplyAlert({stock,free,low,soon,due,held,short,incoming}:Count,day:number){
  const notices=[]
  if(low)notices.push(!stock.qty?'Empty':!free?'Reserved':'Low')
  if(soon)notices.push(due===day+1?'Use today':'Use tomorrow')
  if(incoming.length)notices.push('Due '+deliveryTime(incoming[0].due))
  if(notices.length)return notices.join(' · ')
  return held?'Some reserved':short?'Below target':!stock.par?'Manual':''
}
