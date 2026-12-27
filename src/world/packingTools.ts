import * as T from 'three'
import {canPaint} from '../paint'
import type {Brand,Product} from '../sim'
import {stamp} from './brand'
import {batch,box,canvasTex,group,lathe,line,mat,plane,shape} from './build'
import {packingHeight,type PackingMotion} from './packingMotion'
import {trayPastry} from './pastryTray'

// Keep one immutable low-detail CPU mesh per recent recipe. Each live
// portion owns a clone, so releasing a tool never disposes shared goods.
const portions=new Map<string,T.BufferGeometry[]>()
function portion(parent:T.Group,p:Product,brand:Brand){
  const key=[p.base,p.flavor,p.topping,p.base==='bread'?JSON.stringify(brand):''].join('/')
  let recipe=portions.get(key)
  if(!recipe){
    const pastry=trayPastry(p,false,undefined,brand)
    recipe=[pastry.geometry]
    if(pastry.garnish)recipe.push(pastry.garnish)
    if(portions.size>=12)portions.delete(portions.keys().next().value!)
    portions.set(key,recipe)
  }
  const root=group(parent)
  root.name='Portion of '+p.name
  const crust=mat(0xffffff,.684)
  crust.vertexColors=true
  for(const g of recipe)shape(root,g.clone(),crust)
  return root
}

function glassine(parent:T.Group,brand:Brand){
  const paper=mat(0xc8955b,.87),seam=mat(0x935e2f,.8),liner=mat(0xffebc8,.91)
  const root=group(parent)
  root.name='Greaseproof carton'
  box(root,paper,0,.003,0,.201,.006,.147,.001)
  box(root,liner,0,.007,0,.194,.003,.142)
  for(const s of [-1,1]){
    box(root,paper,s*.1,.023,0,.0016,.042,.148).rotation.z=-s*.093
    box(root,paper,0,.023,.074*s,.203,.042,.0016).rotation.x=s*.078
    box(root,seam,0,.042,.076*s,.204,.0012,.0021)
    box(root,liner,0,.025,.072*s,.198,.039,.0008).rotation.x=.087*s
    for(const k of [-1,1]){
      const tab=box(root,paper,k*.093,.024,.0767*s,.017,.039,.0018)
      tab.rotation.set(s*.075,0,k*.118)
      line(root,seam,[[k*.101,.041,s*.079],[k*.088,.023,s*.077],[k*.083,.005,s*.075]],.00045,4,3)
    }
  }
  if(canPaint()){
    const print=mat(0xffffff,.84)
    print.map=canvasTex(96,96,ctx=>{
      ctx.fillStyle='#f6dfb9'
      ctx.fillRect(0,0,96,96)
      stamp(ctx,brand,48,48,38,'#f6dfb9')
    })
    plane(root,print,0,.024,.077,.034,.034,.079)
    plane(root,print,0,.024,-.077,.034,.034,-.079,Math.PI)
  }
  return batch(root)
}

function dish(parent:T.Group){
  const root=group(parent)
  root.name='Pastry plate'
  lathe(root,mat(0xe4decb,.244),[[0,.004],[.045,.004],[.048,0],[.053,0],
    [.055,.004],[.067,.006],[.091,.012],[.103,.019],[.105,.022],[.104,.025],
    [.101,.0255],[.088,.019],[.073,.012],[.059,.01],[0,.01]],32)
  return root
}

function tongs(parent:T.Group){
  const steel=mat(0xdadcd4,.262,.88)
  steel.side=T.DoubleSide
  const root=group(parent)
  root.name='Pastry tongs'
  // A rolled spring at the palm and a pair of scalloped, shallow cups.
  line(root,steel,[[0,-.011,-.185],[0,-.01,-.213],[0,0,-.22],[0,.01,-.213],[0,.011,-.185]],.0046,7,12)
  const jaws=[-1,1].map(s=>{
    const g=group(root,0,.011*s,-.188)
    const ribbon=new T.PlaneGeometry(1,1,9,21)
    const {position:p,uv}=ribbon.attributes
    for(let i=0;i<p.count;i++){
      const u=2*uv.getX(i)-1,t=uv.getY(i)
      const bowl=T.MathUtils.smoothstep(t,.67,.857)
      const lip=T.MathUtils.smoothstep(t,.87,1)
      const width=.007+.012*bowl-.005*lip
      p.setXYZ(i,width*u,bowl*s*(.003-.004*u*u-.005*lip),.211*t+
        lip*(.0022*Math.cos(9*u)-.005*u*u))
    }
    ribbon.computeVertexNormals()
    shape(g,ribbon,steel)
    box(g,steel,0,0,.042,.015,.003,.088,.001)
    line(g,steel,[[.006,0,.002],[.006,0,.105],[.014,0,.168],[.013,-s*.004,.205]],.0013,6,12)
    return batch(g)
  })
  return {root,jaws}
}

export function packingTools(p:Product,brand:Brand,toGo:boolean){
  const root=new T.Group()
  root.name='pack-'+p.id
  root.userData.toGo=toGo
  const tray=toGo?glassine(root,brand):dish(root)
  const food=portion(root,p,brand)
  const tool=tongs(root)
  const height=packingHeight(p.base)
  root.userData.follow=(motion:PackingMotion)=>{
    tray.position.copy(motion.tray)
    food.position.copy(motion.food)
    tool.root.position.copy(motion.jaws)
    tool.root.quaternion.copy(motion.rotation)
    const angle=(height*.438-.011)/.188+.14*motion.open
    tool.jaws[0].rotation.x=angle
    tool.jaws[1].rotation.x=-angle
  }
  return root
}
