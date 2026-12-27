import * as T from 'three'
import {canPaint} from '../paint'
import {money} from '../sim/common'
import type {Order} from '../sim/types'
import {batch,box,canvasTex,dispose,group,mat,plane,shade} from './build'
import {registerPosition} from './places'

// World-space centre of the glass. The slot between the counter sign and
// the first broad tray is only 11 cm wide. Face the display up the queue.
export const reader={x:-.187,y:registerPosition[1]+.057,z:-.397,tilt:.174}
export const tapTime={arrive:.449,approve:.591,release:.718,end:1.089}

function display(c:CanvasRenderingContext2D,amount?:number,approved=false){
  c.clearRect(0,0,192,192)
  c.fillStyle='#131818'
  c.fillRect(0,0,192,192)
  c.beginPath()
  c.roundRect(3,3,186,186,18)
  c.fillStyle=approved?'#b7e8b7':'#efece1'
  c.fill()
  c.fillStyle=c.strokeStyle=approved?'#165638':'#253337'
  c.lineCap='round'
  c.lineJoin='round'
  if(approved){
    c.lineWidth=9
    c.beginPath();c.moveTo(71,59);c.lineTo(89,75);c.lineTo(122,38);c.stroke()
  }else{
    c.lineWidth=5
    for(let i=0;i<4;i++){
      c.beginPath()
      c.arc(62,amount===undefined?85:57,19+i*12,-.62,.62)
      c.stroke()
    }
  }
  c.textAlign='center'
  if(amount!==undefined){
    c.font='600 39px sans-serif'
    c.fillText(money(amount),96,135,164)
  }
  for(let i=0;i<4;i++){
    c.fillStyle=approved||i===0&&amount!==undefined?'#258355':'#adaea9'
    c.beginPath();c.arc(66+i*20,166,4,0,2*Math.PI);c.fill()
  }
}

// The simulated register is the only source of prices and charges.
// Animate this separate customer-facing display even if the barista has
// selected another ticket or stepped away to start a shot.
export function paymentReader(parent:T.Group){
  if(!canPaint())return
  const root=group(parent,reader.x,registerPosition[1],reader.z)
  root.name='contactless-reader'
  const foot=mat(0x292828,.48),shell=mat(0xe3dfd7,.334),rim=mat(0x121919,.212,.21)
  box(root,foot,0,.003,0,.083,.006,.094,.0023)
  box(root,shell,0,.018,0,.089,.03,.098,.007)
  const top=group(root,0,reader.y-registerPosition[1],0)
  top.rotation.x=-reader.tilt
  box(top,shell,0,-.024,0,.089,.028,.094,.008)
  box(top,foot,0,-.015,0,.084,.004,.085,.0017)
  box(top,shell,0,-.008,0,.083,.0135,.083,.006)
  box(top,rim,0,-.002,0,.077,.0038,.077,.0018)
  // The small slotted seam on the owner's side is the charging port.
  box(root,foot,0,.014,.049, .009,.0038,.001,.0004)
  shade(root,0,0,0,.147,.16,.81,.66)
  const glass=canvasTex(192,192,c=>display(c))
  const led=new T.MeshStandardMaterial({map:glass,emissiveMap:glass,emissive:0xffffff,emissiveIntensity:.45,roughness:.247})
  const panel=plane(top,led,0,0,0,.071,.071,-Math.PI/2)
  panel.rotateZ(Math.PI)
  panel.name='tap-display'
  panel.castShadow=false
  batch(root)
  root.traverse(o=>o.userData.noBake=true)
  let shown:number|undefined,accepted=false
  return {
    sync(order?:Order,time?:number){
      const total=order?.paid??order?.total
      const approved=order?.paid!==undefined&&time!==undefined&&time>=tapTime.approve
      if(total===shown&&approved===accepted)return false
      shown=total
      accepted=approved
      display(glass.image.getContext('2d')!,shown,accepted)
      glass.needsUpdate=true
      return true
    },
    dispose(){dispose(root)},
  }
}
