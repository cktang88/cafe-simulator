import {available, type Game, type Product} from '../sim'

export type RackStyle = 'pegboard' | 'shelves' | 'none'
export type Facing = {product: Product; count: number}
export interface DisplayPlan {
  trays: (Facing | null)[]
  shelves: (Facing | null)[]
  shirt: Facing | null
  tote: Facing | null
}

export const shelfWidths = [.716, .716, .716, .715, .715]
const capacities: Record<string,number> = {cup:5, bottle:5, mug:4, hat:3, shirt:1, tote:1}

// Special and newly designed items get first choice of a facing. A facsimile
// on the rack never creates inventory or competes with waiting guests.
export function planDisplay(g:Game,style:RackStyle):DisplayPlan {
  const stocked = g.products.filter(p=>p.enabled && !p.temp)
    .map((product,index)=>({product,index,count:Math.max(0,available(g,product))}))
    .sort((a,b)=>Number(!!b.count)-Number(!!a.count) || Number(b.product.special)-Number(a.product.special) ||
      (b.product.id.startsWith('custom-')?b.index:-1)-(a.product.id.startsWith('custom-')?a.index:-1))
  const pastries = stocked.filter(f=>f.product.category==='bakery').slice(0,6)
  const trays: DisplayPlan['trays'] = Array(6).fill(null)
  // Give each design a tray, then divide busy lines over adjacent trays.
  // Do not scatter a single remaining pastry over multiple displays.
  const allocation = pastries.map(()=>1)
  for(let spare=6-pastries.length;spare>0;spare--){
    let best=-1, density=1
    for(let i=0;i<pastries.length;i++){
      const pieces=pastries[i].count/allocation[i]
      if(pieces>density){best=i;density=pieces}
    }
    if(best===-1)break
    allocation[best]++
  }
  let cursor=0
  const order=[3,4,5,0,1,2]
  for(let i=0;i<pastries.length;i++){
    const {product,count}=pastries[i]
    const n=allocation[i]
    for(let j=0;j<n;j++){
      trays[order[cursor++]]={product,count:Math.min(4, Math.ceil((count-j)/n))}
    }
  }

  const shelves: DisplayPlan['shelves'] = shelfWidths.map(()=>null)
  const small=stocked.filter(f=>f.product.category==='merch' && f.count &&
    f.product.base!=='shirt' && f.product.base!=='tote')
  function hanging(base:string){
    const facing=stocked.find(f=>f.count && f.product.base===base)
    return facing ? {product:facing.product,count:1} : null
  }
  if(style==='none')return {trays,shelves,shirt:null,tote:null}
  // The low cubbies accept caps. The floating ledges above are shallower.
  const positions: Record<string,number[]> = {
    mug:[0,2,4,3,1], hat:[1,2,0], bottle:[2,3,0,1], cup:[3,4,2,0,1],
  }
  for(const {product,count} of small){
    const place=positions[product.base].find(i=>!shelves[i])
    if(place!==undefined)shelves[place]={product,count:Math.min(count,capacities[product.base])}
  }
  return {trays,shelves,shirt:hanging('shirt'),tote:hanging('tote')}
}

// Only identify changes which require rendering the static scene again.
// Stock held under the counter is invisible until a shelf starts to empty.
export function visibleStock(plan:DisplayPlan) {
  return JSON.stringify([...plan.trays,...plan.shelves,plan.shirt,plan.tote].map(line=>{
    if(!line)return null
    const {product:p,count}=line
    return [p.id,p.base,p.color,p.name,p.price,p.special,p.flavor,p.topping,p.edition,count]
  }))
}
