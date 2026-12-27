import {MAX_PRODUCTS} from './catalog'
import {log,money} from './common'
import {merchQuote,printLocked} from './deliveries'
import {previousPrint,printProof} from './merchPrint'
import {addProduct,designProduct,orderMerch} from './products'
import type {Game,Product,Result} from './types'

// A different impression is a new item for the till, the shelf and the
// sales history. If the same current edition already exists, refill it.
function sameBlank(p:Product,q:Product){
  const a=p.edition,b=q.edition
  return p.base===q.base&&p.color.toLowerCase()===q.color.toLowerCase()&&
    (a?.style??'house')===(b?.style??'house')&&a?.size===b?.size&&
    a?.lettering===b?.lettering&&a?.motif===b?.motif&&a?.ink?.toLowerCase()===b?.ink?.toLowerCase()
}

function nextName(g:Game,source:Product){
  const title=source.name.replace(/ · No\. \d+$/,'')
  const names=new Set(g.products.map(p=>p.name.toLowerCase()))
  for(let i=2;;i++){
    const tail=' · No. '+i
    const name=title.slice(0,32-tail.length).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+tail
    if(!names.has(name.toLowerCase()))return name
  }
}

export function reprintQuote(g:Game,source:Product,quantity:number,move=false){
  const matches=g.products.filter(p=>p!==source&&p.category==='merch'&&sameBlank(p,source)&&!previousPrint(p,g.brand))
  const existing=matches.find(p=>p.enabled)??matches[0]
  const target=existing??designProduct({...source,name:nextName(g,source)})
  const {cost,limit,blocked:purchase}=merchQuote(g,target,quantity)
  const cap=!existing&&g.products.length>=MAX_PRODUCTS
  const transfer=source.refill>0&&!target.refill
  const blocked:Result=source.category!=='merch'||!g.products.includes(source)||
    !previousPrint(source,g.brand)||!printLocked(g,source)?'Check the current print first.':
    cap?'Free a recipe slot or sell through this print.':
    move&&!transfer?'Check the morning refill first.':purchase
  const confirmation=JSON.stringify([g.day,g.phase,source.id,source.printed,source.name,source.refill,
    target.id,target.name,target.enabled,target.refill,target.color,target.price,target.edition,printProof(g.brand),quantity,cost,move])
  return {target,cost,limit,blocked,confirmation,transfer}
}

export function reprint(g:Game,id:string,quantity:number,move:boolean,confirmation:string):Result{
  const source=g.products.find(p=>p.id===id&&p.category==='merch')
  if(!source)return 'Choose a merchandise design.'
  const quote=reprintQuote(g,source,quantity,move)
  if(quote.blocked)return quote.blocked
  if(quote.confirmation!==confirmation)return 'The print order changed. Review the artwork and total.'
  let target=quote.target
  if(!target.id){
    // Run the same validation as the editor before committing the item.
    // Don't burn a recipe slot or sequence number on a failed order.
    const trial={...g,products:g.products.slice()}
    const problem=addProduct(trial,target)
    if(problem)return problem
    target=trial.products.at(-1)!
    const error=orderMerch(trial,target.id,quantity)
    if(error)return error
    Object.assign(g,trial)
  }else{
    const error=orderMerch(g,target.id,quantity)
    if(error)return error
  }
  if(move){
    target.refill=source.refill
    source.refill=0
    if(!printLocked(g,source))delete source.printed
  }
  log(g,'New print · '+quantity+' × '+target.name+' · '+money(quote.cost)+'.'+(move?' Morning refill moved.':''))
  return null
}
