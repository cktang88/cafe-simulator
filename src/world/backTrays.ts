import * as T from 'three'
import { ovenCapacity } from '../sim/equipment'
import type { Game } from '../sim/types'
import { ovenGoods } from './backGoods'
import { half, type Shop } from './backKit'
import { rackY, railY, trayPlan, upper } from './backTrayPlan'
import {trayExtension, type BackFocus} from './backView'

function queueKey(g:Game,focus?:BackFocus){
  const baked=g.products.filter(p=>p.category==='bakery' && p.stock>0)
    .map(p=>[p.id,p.stock,p.enabled,p.special,p.flavor,p.topping])
  const oven=g.batches.map(b=>[b.productId,b.qty,b.readyAt,b.loadedAt,
    b.loadedAt===undefined ? '' : Math.min(4,Math.floor((g.time-b.loadedAt)*4/(b.readyAt-b.loadedAt)))])
  return JSON.stringify([baked,oven,g.equipment.oven.level,focus])
}

export function trayMotion(b:Shop,g:Game){
  const goods=ovenGoods(b.root,g.brand)
  const plan=trayPlan(g)
  let lead=plan.update(b.focus)
  let revision=0
  b.root.userData.trayRail=(focus:BackFocus)=>plan.lead(focus)
  b.watch(()=>queueKey(g,b.focus),()=>{
    lead=plan.update(b.focus)
    revision++
  })

  // Open the door fully before extending the sheet, then retract it before
  // swinging the door shut. Both stages share a clock to prevent clipping.
  const opening=Array.from({length:8},(_,i)=>b.transition(()=>lead===i,610))
  const door=(top:boolean)=>{
    const values=opening.filter((_,i)=>upper(i)===top)
    return ()=>Math.min(1,Math.max(...values.map(f=>f()))*2)
  }
  // Preserve the last physical position through a release or the pan
  // would snap forward for a frame before the door starts closing.
  const distance=Array<number>(8).fill(.389)
  const extension=(i:number)=>{
    if(lead===i)distance[i]=trayExtension(b.focus)
    return Math.max(0,opening[i]()*2-1)*distance[i]
  }
  const tray=(i:number,draw:()=>void)=>b.motion(()=>extension(i),(_,z)=>new T.Matrix4().makeTranslation(0,0,z),draw)
  const selected=b.transition(()=>b.focus?.bay==='rack' && !!b.focus.item && b.focus.item===plan.rack[5]?.product.id)
  const rack=(i:number,draw:()=>void)=>{
    if(i!==5)draw()
    else b.motion(selected,(_,amount)=>new T.Matrix4().makeTranslation(0,0,.155*amount),draw)
  }

  // Two additional low-profile sheets fit the extra guides in a fully
  // upgraded oven. They are separate from the base room's baked topology.
  const extra=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:0xb1a397,roughness:.43,metalness:.76,
  }),8)
  extra.userData.noBake=true
  extra.castShadow=extra.receiveShadow=true
  extra.name='back · extra rails'
  b.root.add(extra)
  function populate(){
    extra.visible=ovenCapacity(g)===8
    if(extra.visible){
      const matrix=new T.Matrix4()
      let instance=0
      for(const i of [6,7]){
        const y=railY(i), x=2.045-extension(i)
        extra.setMatrixAt(instance++,matrix.makeScale(.599,.011,.744).setPosition(x,y+.005,-.042))
        extra.setMatrixAt(instance++,matrix.makeScale(.012,.021,.765).setPosition(x-.297,y+.009,-.042))
        for(const side of [-1,1])extra.setMatrixAt(instance++,matrix.makeScale(.694,.014,.039).setPosition(2.032,y-.01,-.042+side*.39))
      }
      extra.instanceMatrix.needsUpdate=true
      extra.computeBoundingSphere()
    }
    goods.update(()=>{
      plan.oven.forEach((tray,i)=>{
        if(!tray)return
        goods.paper([2.045-extension(i),railY(i)+.01095,-.042],-half,i,tray.rise,false)
        for(let j=0;j<6;j++){
          const x=2.045-extension(i)+(j<3?-.143:.143)
          const z=-.042+.229*(j%3-1)
          const yaw=-half+.134*Math.sin(28*i+13*j)
          const scale=i>=6 || (extra.visible && i%3===0) ? .83 : 1
          goods.place(tray.product,[x,railY(i)+.01146,z],yaw,tray.rise,scale,false,i*6+j)
        }
      })
      plan.rack.forEach((tray,i)=>{
        if(!tray)return
        const theta=.208,s=Math.sin(theta),c=Math.cos(theta)
        const shift=i===5?.155*selected():0
        goods.paper([-1.876+s*shift,rackY(i)+.01185,-1.167+c*shift],theta,i,1,true)
        for(let j=0;j<tray.pieces;j++){
          const x=.197*(j%3-1),z=.176*(1-Math.floor(j/3))+shift
          const yaw=theta+.177*Math.sin(5*i+19*j)
          goods.place(tray.product,[-1.876+c*x+s*z,rackY(i)+.01235,-1.167+c*z-s*x],yaw,1,.91,true,48+i*9+j)
        }
      })
    })
  }
  populate()
  b.watch(()=>revision+'|'+selected()+'|'+opening.map((_,i)=>extension(i)).join(),populate)
  return {door,tray,rack}
}

export type TrayMotion=ReturnType<typeof trayMotion>
