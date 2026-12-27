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

// Four stages keep warm-up visible without rebuilding the tray each frame.
// Old saves have only a hand-load timestamp, or none for a quick bake.
export function bakeRise(batch:Batch,now:number){
  const start=batch.startedAt??batch.loadedAt
  return start===undefined?1:Math.max(0,Math.min(1,Math.floor((now-start)*4/(batch.readyAt-start))/4))
}

/** Keep a tray on its original runners as other batches are pulled. Stable
 * batch objects survive the simulation's filtered queue between ticks. */
export function trayPlan(g:Game) {
  const loaded: (Batch | undefined)[] = Array(8)
  const oven: (BakingTray | undefined)[] = Array(8)
  const rack: (CoolingTray | undefined)[] = Array(8)
  let staged:{item:string; slots:number[]} | undefined
  const pastry = (id?:string) => g.products.find(p=>p.id===id && p.category==='bakery')
  const free = () => rails.slice(0,ovenCapacity(g)).filter(i=>!loaded[i])
  function reserve() {
    loaded.forEach((batch,i)=>{ if(batch && !g.batches.includes(batch)) loaded[i]=undefined })
    for(const batch of g.batches) {
      if(loaded.includes(batch)) continue
      const count=batch.qty/BATCH_SIZE
      // Confirming a staged bake keeps its runners. Quick bakes elsewhere
      // use other free rails first so the player's handle stays in place.
      const confirming=batch.loadedAt!==undefined && staged?.item===batch.productId && staged.slots.length===count
      const open=free()
      const held=staged?.slots.filter(i=>open.includes(i)) ?? []
      const other=open.filter(i=>!held.includes(i))
      const order=confirming ? [...held,...other] : [...other,...held]
      for(const i of order.slice(0,count)) loaded[i]=batch
    }
  }
  function lead(focus?:BackFocus) {
    // Camera projection can run just before the geometry sync. Both must
    // see the same allocation even when a different bake just finished.
    reserve()
    const open=free()
    if (focus?.bay==='oven' && focus.item && focus.load && focus.load<=open.length && pastry(focus.item)) {
      const held=staged?.item===focus.item ? staged.slots.filter(i=>open.includes(i)) : []
      const slots=[...held,...open.filter(i=>!held.includes(i))].slice(0,focus.load)
      staged={item:focus.item,slots}
      return slots[0]
    }
    staged=undefined
    if (focus?.bay==='oven' && focus.pull && focus.pull.readyAt<=g.time) return rails.find(i=>loaded[i]===focus.pull) ?? -1
    return -1
  }
  function update(focus?:BackFocus) {
    const main=lead(focus)
    for(let i=0;i<8;i++) {
      const batch = loaded[i]
      const product = pastry(batch?.productId)
      // Keep the booked runners clear until the ingredients reach the shop.
      if(!product || !batch || batch.supplierAt!==undefined) { oven[i]=undefined; continue }
      oven[i]={product,batch,rise:bakeRise(batch,g.time)}
    }
    const product=pastry(focus?.item)
    if(main>=0 && staged && product) {
      for(const i of staged.slots) oven[i]={product,rise:0}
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
