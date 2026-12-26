import {assignCompanions} from './sim/party'
import {customerPortrait} from './sim/customers'
import {oak} from './sim/design'
import {makeProducts} from './sim/products'
import {makeInventory} from './sim/inventory'
import {createGame,MAX_PRODUCTS,validateGame,type Game} from './sim'
export type Stage='identity'|'menu'|'play'
export type Save={game:Game,stage:Stage}
export const key='cafedays.state.v1'
export const fresh=():Save=>({game:createGame(Math.floor(Math.random()*4294967296)),stage:'identity'})
export function decodeSave(text:string):Save|null{
 try{
   const save=JSON.parse(text)
   const design=save?.game?.decor?.design
   // Early Studio saves predate independent task lighting and shelf displays.
   if(design&&typeof design==='object'&&!('shelving' in design)&&!('taskLight' in design)){
     design.shelving=oak.shelving
     design.taskLight=oak.taskLight
   }
   // Version-one shelves before bread contained neither of these bins.
   // Migrate only that complete layout. A single missing bin is damaged
   // data. Respect a player's custom names and a full recipe book.
   const g=save?.game as Game|undefined
   if(g?.version===1 && g.inventory && !('breadMix' in g.inventory) && !('sesame' in g.inventory)
      && Array.isArray(g.products) && !g.products.some(p=>p.base==='bagel' || p.base==='bread')){
     const {breadMix,sesame}=makeInventory()
     Object.assign(g.inventory,{breadMix,sesame})
     for(const item of makeProducts()){
       if((item.id==='bagel'||item.id==='bread') && g.products.length<MAX_PRODUCTS &&
          !g.products.some(p=>p.name.toLowerCase()===item.name.toLowerCase()||p.id===item.id))
         g.products.push(item)
     }
   }
   if(!validateGame(save?.game)||!['identity','menu','play'].includes(save.stage))return null
   if(save.stage!=='play'&&save.game.phase!=='planning')return null
   // Earlier saves only booked a chair for each companion. Give them a
   // face once, after validation, preserving both the lead and every booking.
   const game:Game=save.game
   const next=game.approaching?customerPortrait(game.approaching):undefined
   for(const q of [...game.guests,...game.orders])if(!('takeaway' in q&&q.takeaway))assignCompanions(game,q,next)
   return {game,stage:save.stage}
 }catch{}
 return null
}
export type WriteState='saved'|'protected'|'conflict'|'unavailable'
type Shelf=Pick<Storage,'getItem'|'setItem'>
function localShelf():Shelf|null{
  try{return localStorage}catch{return null}
}

// A failed decode is recoverable. Automatic saves, including pagehide, never
// replace unreadable bytes or a newer state written by a different tab.
export function openStore(storage:Shelf|null=localShelf()){
  let raw:string|null=null
  try{raw=storage?.getItem(key)??null}catch{storage=null}
  const parsed=raw===null?null:decodeSave(raw)
  let recovery=parsed===null?raw:null
  const initial=parsed??fresh()
  function write(save:Save,replace=false):WriteState{
    if(!storage)return 'unavailable'
    if(recovery!==null&&!replace)return 'protected'
    try{
      const latest=storage.getItem(key)
      if(latest!==raw)return 'conflict'
      const json=JSON.stringify(save)
      if(json!==raw)storage.setItem(key,json)
      raw=json
      recovery=null
      return 'saved'
    }catch{return 'unavailable'}
  }
  return {initial,write,get recovery(){return recovery},accessible:!!storage}
}
