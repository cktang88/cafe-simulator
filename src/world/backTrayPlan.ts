import { BATCH_SIZE } from '../sim/catalog'
import { ovenCapacity } from '../sim/equipment'
import type { Batch, Game, Product } from '../sim/types'
import type { BackFocus } from './backView'

// The middle rails are easiest to reach. The last upgrade fits two extra
// half-height runners between the bottom pair in each chamber.
const rails = [4,3,1,0,5,2,7,6]
export const upper = (rail:number) => rail===7 || (rail>=3 && rail<6)
export const railY = (rail:number) => (upper(rail) ? 1.812 : .761) + (rail<6 ? -.284+rail%3*.213 : -.178)
export const rackY = (shelf:number) => .203+shelf*.2648
export interface BakingTray { product:Product; batch?:Batch; rise:number }
interface CoolingTray { product:Product; pieces:number }

/** Keep a tray on its original runners as other batches are pulled. Stable
 * batch objects survive the simulation's filtered queue between ticks. */
export function trayPlan(g:Game) {
  const loaded: (Batch | undefined)[] = Array(8)
  const oven: (BakingTray | undefined)[] = Array(8)
  const rack: (CoolingTray | undefined)[] = Array(8)
  const pastry = (id?:string) => g.products.find(p=>p.id===id && p.category==='bakery')
  const free = () => rails.slice(0,ovenCapacity(g)).filter(i=>!loaded[i])
  function reserve() {
    loaded.forEach((batch,i)=>{ if(batch && !g.batches.includes(batch)) loaded[i]=undefined })
    for(const batch of g.batches) {
      if(loaded.includes(batch)) continue
      for(const i of free().slice(0,batch.qty/BATCH_SIZE)) loaded[i]=batch
    }
  }
  function lead(focus?:BackFocus) {
    if (focus?.bay !== 'oven') return -1
    if (focus.pull && focus.pull.readyAt <= g.time) return rails.find(i=>loaded[i]===focus.pull) ?? -1
    if (focus.load && focus.load<=free().length && pastry(focus.item)) return free()[0]
    return -1
  }
  function update(focus?:BackFocus) {
    reserve()
    const main=lead(focus)
    for(let i=0;i<8;i++) {
      const batch = loaded[i]
      const product = pastry(batch?.productId)
      if(!product || !batch) { oven[i]=undefined; continue }
      // Four stages keep warm-up visible without redrawing the full room
      // every frame on software renderers.
      const rise = batch.loadedAt===undefined ? 1 : Math.max(0,Math.min(1,Math.floor(
        (g.time-batch.loadedAt)*4 / (batch.readyAt-batch.loadedAt)
      )/4))
      oven[i]={product,batch,rise}
    }
    const product=pastry(focus?.item)
    if(main>=0 && focus?.load && product) {
      for(const i of free().slice(0,focus.load)) oven[i]={product,rise:0}
    }

    const ready=g.products.filter(p=>p.category==='bakery' && p.stock>0)
    const selected=focus?.bay==='rack' ? focus.item : undefined
    const priority=(p:Product)=>p.id===selected ? 4 : p.enabled ? p.special ? 3 : 2 : 1
    ready.sort((a,b)=>priority(b)-priority(a))
    rack.fill(undefined)
    const available=[5,4,6,3,7,2,1]
    // Show one tray of each product before duplicating a large batch.
    for(let offset=0;available.length && ready.some(p=>p.stock>offset);offset+=9) {
      for(const product of ready) {
        if(product.stock<=offset)continue
        const i=available.shift()
        if(!i)break
        rack[i]={product,pieces:Math.min(9,product.stock-offset)}
      }
    }
    return main
  }
  reserve()
  return {oven,rack,lead,update}
}
