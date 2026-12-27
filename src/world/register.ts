import * as T from 'three'
import {formatTime,money,type Game,type Order} from '../sim'
import {lineRequest,upcharge} from '../sim/round'
import {cents} from '../sim/common'
import {amountDue,discount} from '../sim/cupCheck'
import type {InteriorDesign} from '../sim/design'
import {readable} from '../design/contrast'
import {stamp} from './brand'
import {canvasTex,plane} from './build'
import {lettering} from './retailCards'

// Menu edits should never reprice an active ticket. Show the upcharge for
// an extra shot or substituted milk as a separate receipt line.
export function registerLines(o:Order){
  const lines=o.items.flatMap(({qty,name,price},i)=>{
    const row={qty,name,price:cents(qty*price)}
    const request=lineRequest(o,i)
    return request?[row,{qty:0,name:request,price:cents(qty*upcharge(request))}]:[row]
  })
  if(o.remedy==='credit')lines.push({qty:0,name:'25% off one drink',price:-discount(o)})
  return lines
}

const sans='"DM Sans Variable", sans-serif'
function print(c:CanvasRenderingContext2D,g:Game,d:InteriorDesign,ticket?:Order){
  c.save()
  const paper=d.paper,ink=readable(paper,d.ink),color=readable(ink,g.brand.color)
  c.fillStyle=ink;c.fillRect(0,0,768,480)
  c.textAlign='center'
  if(!ticket){
    stamp(c,{...g.brand,color},384,161,131)
    c.fillStyle=paper
    c.font='bold 72px '+lettering(d)
    c.fillText(g.brand.name,384,369,718)
    c.font='540 35px '+sans
    c.fillText(formatTime(g.openHour*60)+'  –  '+formatTime(g.closeHour*60),384,433)
  }else{
    c.fillStyle=paper
    c.fillRect(0,99,768,266)
    c.textAlign='left'
    c.font='bold 62px '+sans
    c.fillText(ticket.customer,30,71,444)
    c.textAlign='right'
    c.font='640 45px '+sans
    c.fillText(ticket.takeaway?'To go':'For here',734,69,209)
    const lines=registerLines(ticket)
    // Five purchases, three drink requests and a credit can share one
    // screen. Keep all baselines above the fixed total on a long receipt.
    const spacing=246/lines.length
    for(const [i,{qty,name,price}] of lines.entries()){
      const y=lines.length>5?107+spacing*(i+.8):lines.length===5?145+i*49:lines.length===4?162+i*61:174+i*73
      c.fillStyle=qty?ink:readable(paper,d.accent)
      c.font=lines.length>5?(qty?'630 ':'550 ')+Math.floor(spacing*.83)+'px '+sans:
        (!qty?'550 37px ':lines.length===5?'630 39px ':lines.length===4?'630 44px ':'630 51px ')+sans
      c.textAlign='left'
      if(qty)c.fillText(''+qty,30,y,55)
      c.fillText(name,qty?99:124,y,qty?435:410)
      c.textAlign='right'
      if(qty||price)c.fillText(money(price),737,y,185)
    }
    c.fillStyle=paper
    c.textAlign='left'
    c.font='640 41px '+sans
    c.fillText((ticket.paid!==undefined?'Paid · ':'')+({waiting:ticket.pickupAt!==undefined?'Phone order':ticket.paid?'Queued':ticket.checkoutAt!==undefined?'Checking out':'Total',making:'In prep',packed:'Packed',ready:'Ready'})[ticket.status],30,438,330)
    c.textAlign='right'
    c.font='bold 87px '+sans
    c.fillText(money(amountDue(ticket)),737,452,354)
  }
  c.restore()
}

// The renderer can finish an earlier frame after the player has
// already handed over a sale. Follow the same selection on both paths.
export function registerTicket(g:Game,id?:string){
  return (id&&g.orders.find(o=>o.id===id))||g.orders.find(o=>o.assigned==='player'&&o.status==='ready')
    ||g.orders.find(o=>o.status==='waiting')||g.orders[0]
}
export function receiptKey(g:Game,ticket?:Order){
  return ticket?[ticket.id,ticket.status,ticket.paid,ticket.checkoutAt,ticket.remedy].join('/'):
    'hours/'+g.openHour+'/'+g.closeHour
}

export function register(pos:T.Group,g:Game,d:InteriorDesign,live?:T.Group,selected?:()=>string|undefined){
  // Follow the same ticket as the walk controls. Fall back immediately
  // when that guest has left, even before the next selection arrives.
  const lead=()=>registerTicket(g,selected?.())
  let order=lead(),key=receiptKey(g,order)
  const map=canvasTex(768,480,c=>print(c,g,d,order))
  const display=new T.MeshStandardMaterial({map,color:0x1b1c1c,roughness:.21,
    emissive:0xffffff,emissiveMap:map,emissiveIntensity:.82})
  const face=plane(pos,display,0,.211,.011,.271,.169,-.32)
  face.name='Register display'
  face.userData.noBake=true
  face.castShadow=face.receiveShadow=false
  // Repainting a sale should cost one texture upload and one small quad,
  // without re-rendering the static room, its depth of field or shadow map.
  live?.attach(face)
  face.onBeforeRender=()=>{
    const next=lead(),value=receiptKey(g,next)
    if(next===order&&value===key)return
    order=next;key=value
    print((map.image as HTMLCanvasElement).getContext('2d')!,g,d,order)
    map.needsUpdate=true
  }
  return face
}
