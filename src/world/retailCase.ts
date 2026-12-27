import * as T from 'three'
import {batch,batchContacts,box,canvasTex,group,lit,mat,random,shape} from './build'
import type {Game} from '../sim'
import {lampColor} from './finishes'
import type {Palette} from './interior'
import type {DisplayPlan} from './retailPlan'
import type {Goods} from './retailGoods'
import type {Labels} from './retailCards'
import {barY} from './shop'
import {counterPlan} from './counterPlan'
import {cakeStands} from './cakeStand'
import {specials} from './specialBoard'
import {caseService} from './caseService'

// These centers are the six marble trays inside brassCase, not a second case.
const tray=(i:number)=>({
  x:1.755+.35*((i%3)-1), y:barY+.17+Math.floor(i/3)*.241, z:-.022,
})

export function pastryCase(parent:T.Group,m:Palette,goods:Goods,labels:Labels,g:Game){
  const root=group(parent)
  const tags:T.Group[]=[]
  const spare=caseService(m,g.brand)
  const supplies:T.Group[]=[]
  const randomize=random(137)
  const map=canvasTex(384,512,c=>{
    c.fillStyle=m.design.paper
    c.fillRect(0,0,384,512)
    c.globalAlpha=.32
    c.lineWidth=2
    c.strokeStyle=m.design.accent
    for(const i of [7,12])c.strokeRect(i,i,384-i*2,512-i*2)
    c.globalAlpha=.08
    c.fillStyle='#6d321d'
    for(let i=0;i<6000;i++)c.fillRect(randomize()*384,randomize()*512,1.6,1)
  })
  const paper=new T.MeshStandardMaterial({map,roughness:.92,side:T.DoubleSide})
  const crust=mat(0xb16729,.8)
  // Diffusers tucked under the two front brass rails of brassCase.
  const strip=lit(lampColor(m.design.bulb),.0165*m.design.taskLight)
  strip.name='Pastry shelf lights'
  for(const tier of [1,2]){
    const light=box(root,strip,1.755,barY+.129+.241*tier,-.3,1.029,.005,.011)
    light.castShadow=false
  }
  // Edge channels and shelf clips at the real glazing joints.
  for(const side of [-1,1]){
    const x=1.755+side*.55
    box(root,m.brass,x,barY+.622,-.022,.016,.014,.574)
    box(root,m.brass,x,barY+.093,-.022,.017,.019,.576)
    for(const sign of [-1,1]){
      for(const y of [.137,.378,.619]){
        box(root,m.brass,x,barY+y,-.022+sign*.29,.025,.027,.024,.002)
        box(root,m.iron,x,barY+y-.011,-.022+sign*.29,.0253,.002,.0246)
      }
    }
  }
  box(root,m.brass,1.755,barY+.092,-.312,1.104,.014,.012)
  box(root,m.brass,1.755,barY+.071,-.347,1.142,.004,.004)
  for(let i=0;i<6;i++){
    const {x,y,z}=tray(i)
    supplies.push(spare(parent,i,x,y,z))
    const sheet=new T.PlaneGeometry(.311,.41,14,18)
    const p=sheet.attributes.position
    for(let j=0;j<p.count;j++){
      const u=p.getX(j),v=p.getY(j)
      const curl=(Math.abs(u)/.1555)**14*(Math.abs(v)/.205)**7
      p.setZ(j,.00056+curl*(.011*randomize()+.003)+.00038*randomize())
    }
    sheet.computeVertexNormals()
    const liner=shape(root,sheet,paper,x,y,z)
    liner.rotation.set(-Math.PI/2,0,.026*(randomize()-.5))
    for(let j=0;j<18;j++){
      const side=j%2?1:-1
      const dx=side*(.038+randomize()*.106),dz=.362*(randomize()-.5)
      const flake=shape(root,new T.IcosahedronGeometry(.0007+.00139*randomize()),crust,x+dx,y+.00129,z+dz)
      flake.scale.set(.73+.84*randomize(),.45,.92)
      flake.rotation.y=randomize()*Math.PI
    }
    const ticket=group(parent)
    tags.push(ticket)
    for(const sign of [-1,1]){
      const end=z+sign*.222
      // House timber covers the wide brass clip when there's no price
      // ticket. Staff pull the trays from the open side of the case.
      box(root,m.trim,x,y-.004,end+sign*.015,.326,.043,.011,.002)
      box(root,m.brass,x,y+.016,end+sign*.015,.325,.003,.012)
      // A free grip either side of the ticket. Each bar clears the
      // timber by 19 mm even with a full card clipped to its center.
      if(sign>0)for(const s of [-1,1]){
        for(const a of [.076,.145])box(root,m.brass,x+s*a,y-.006,end+.032,.007,.008,.023)
        box(root,m.brass,x+s*.1105,y-.006,end+.043,.077,.008,.008,.002)
      }
      const guest=sign<0
      labels.mount(ticket,i,x,y-(guest?.006:.004),end+sign*.028,guest?.99:.79,guest?Math.PI:0,-.13)
    }
    batch(ticket)
  }
  const fillStands=cakeStands(root,m,goods,paper,labels)
  const board=specials(root,m,g)
  batch(root)
  batchContacts(root)

  function fill(plan:DisplayPlan){
    const {stands,trays,tickets}=counterPlan(plan)
    fillStands(stands)
    trays.forEach((line,i)=>{
      tags[i].visible=!!tickets[i]
      supplies[i].visible=!line
      if(!line || !line.count)return
      const {x,y,z}=tray(i)
      const {product:p,count}=line
      const crescent=p.base==='croissant'
      const loaf=p.base==='bread'
      const width=crescent?.216:.191
      const rand=random(i+727)
      for(let j=0;j<count;j++){
        const stagger=i%2===0?1:-1
        const dx=count===1?0:count===3&&j===0?0:((j%2)-.5)*.147*stagger
        const dz=count===1?.012:count===2?(j===0?.075:-.075):
          count===3?(j===0?.09:-.071):(j<2?.085:-.089)
        goods.put(line,{
          at:[x+dx+.012*(rand()-.5),y+.00121,z+dz+.015*(rand()-.5)],
          yaw:loaf?.93+rand()*.22:(rand()-.5)*(crescent?.27:1.5),
          scale:(loaf?.931:p.base==='bagel'?.983:crescent?.943:1.14)+.046*rand(),
          footprint:[width,.196],
        })
      }
    })
    return {...plan,trays:tickets,stands}
  }
  return {fill,board}
}
