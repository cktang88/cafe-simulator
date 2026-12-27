import {canPaint} from '../paint'
import * as T from 'three'
import type {Order} from '../sim'
import {lineRequest} from '../sim/round'
import {amountDue} from '../sim/cupCheck'
import {box,canvasTex,group,mat,plane} from './build'

// Print the checkout price. A one-cup credit can change it after plating.
export function slip(root:T.Group,order:Order,z:number){
  const paper=mat(0xfff4da,.85)
  const chit=group(root,0,0,z,order.takeaway?-.061:.044)
  box(chit,paper,0,.00056,0,.079,.001,.096)
  if(!canPaint())return chit
  const ink=mat(0xfff7e7,.86)
  ink.map=canvasTex(316,384,c=>{
    c.fillStyle='#fffcef'
    c.fillRect(0,0,316,384)
    c.fillStyle='#574c46'
    c.textAlign='center'
    c.font='600 23px "DM Sans Variable", sans-serif'
    c.fillText(order.takeaway?'TO GO':'DINE IN',158,45)
    c.fillRect(22,64,272,2)
    c.fillRect(22,173,272,2)
    c.save()
    c.rotate(-.04)
    c.fillStyle='#1e323d'
    c.font='bold 83px "Caveat Variable", cursive'
    c.fillText(order.customer,149,144,270)
    c.restore()
    c.textAlign='left'
    const step=Math.min(35,124/order.items.length)
    c.font=Math.min(23,Math.floor(step*.82))+'px monospace'
    for(const [i,row] of order.items.entries()){
      const modifier=lineRequest(order,i)
      const y=181+step*(i+.89)
      c.textAlign='left'
      c.fillText(row.qty+' '+row.name,22,y,modifier?163:272)
      if(modifier){
        c.textAlign='right'
        c.fillText(modifier,294,y,98)
      }
    }
    c.font='23px monospace'
    c.fillRect(22,315,272,2)
    c.textAlign='right'
    if(order.paid!==undefined){c.textAlign='left';c.fillText('PAID',22,352);c.textAlign='right'}
    c.fillText('$'+amountDue(order).toFixed(2),294,352)
  })
  plane(chit,ink,0,.0012,0,.079,.096,-Math.PI/2)
  return chit
}
