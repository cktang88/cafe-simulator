import * as T from 'three'
import {canPaint} from '../paint'
import {coffeeAnchors} from './barLayout'
import {espressoSpout,espressoTrayY} from './barMachine'
import type {Game,Order,Product} from '../sim'
import type {BarJob} from '../sim/barFlow'
import {cupRecipe,cupRequest} from './activeCup'
import {dispose,group,lathe,mat,place,shade} from './build'
import {finishCup} from './carryOrder'
import {jugSize,milkDose,milkLevel} from './milkLevel'
import {ownerBase} from './ownerMilk'
import {instrument} from './prepTools'
import {barX,barY,needsWand,ownerMark,teaX,teaY,teaZ} from './servicePoints'
import {ownerBench,type ServiceView} from './serviceView'
import {jugAngle} from './setupMotion'
import {transferGlass} from './transferGlass'

type State='jug'|'glass'|'shot'|'finished'|''
type Place={
  cup:number
  product:Product
  bench:ReturnType<typeof ownerBench>
  point:T.Vector3
  stage?:BarJob
  steam?:BarJob
  group?:BarJob
  use?:BarJob
  finish:BarJob
  state:State
  prop?:T.Group
  resting?:T.Group
}

// The checkout stores servings in printed order, even if an early tea
// starts before the latte on the first line. Read the actual times.
// Keep the right side of the drip tray free for the live cup and wand.
function positions(g:Game,o:Order){
  const result:Place[]=[]
  for(const finish of o.bar!){
    if(finish.tool!=='finish')continue
    const {cup}=finish
    const product=cupRecipe(g,o,cup)
    if(!product)continue
    const bench=ownerBench(o,cup,product)
    const jobs=o.bar!.filter(j=>j.cup===cup)
    const stage=jobs.find(j=>j.tool==='stage')
    const steam=jobs.find(j=>j.tool==='steam')
    const group=jobs.findLast(j=>j.tool==='group')
    const use=jobs.find(j=>j.tool==='assemble'||j.tool==='blend'||j.tool==='tea')
    result.push({cup,product,bench,stage,steam,group,use,finish,point:new T.Vector3(),state:''})
  }
  for(const p of result){
    const row=result.filter(item=>item.bench===p.bench)
    // Front ledge is 194 mm deep. The 160 mm pitch clears a 152 mm
    // saucer, or a handled jug plus the adjacent worker's fingers.
    const i=row.indexOf(p)
    if(p.bench==='groups'){
      if(result.length===1)p.point.copy(ownerMark(g,o,p.cup,!!p.steam))
      else p.point.set(barX-.04-(row.length-i-1)*.16,barY,.395)
    }
    // Keep the chawan's 146 mm rim and the blender's citrus board
    // clear. Cold drinks use narrower glasses, without saucers.
    else if(p.bench==='bench')p.point.set(teaX-.212+.14*i,teaY,teaZ-(i?.157:.226))
    else p.point.set(teaX-.525+i*.108,teaY,teaZ-.312)
  }
  return result
}

function current(item:Place,now:number,held?:BarJob):State{
  const {stage,steam,use,finish}=item
  // The last close-up remains in the owner's hands during callout.
  if(held?.tool==='finish'&&held.cup===item.cup)return ''
  if(now>=finish.to)return 'finished'
  if(now>=finish.from)return ''
  if(steam&&stage&&now>=stage.to&&now<steam.from)return 'jug'
  // Once the measured fruit is in the blender, the glass is free
  // again for the finished smoothie. Another cup may already be mixing.
  if(item.bench==='motor'&&use&&use.tool==='assemble'&&now>=use.to)return 'glass'
  if(steam&&now>=steam.from)return 'shot'
  if(use&&now>=use.from)return ''
  if(!steam&&stage&&now>=stage.to)return 'glass'
  return ''
}

// The pose at release and the unattended drink on the counter share
// one recipe, glaze, label orientation and serving footprint.
export function setDrink(node:T.Group,g:Game,o:Order,product:Product,modifier:string,side:-1|1){
  finishCup(node,product,{shop:g,request:o,modifier,side})
  // Match the angle of the open receiving cup. The finished mug
  // has its handle on -X and the inner cup group has a -.26 turn.
  if(o.takeaway)node.rotation.y=(side===1?-.18:-.8)-2.145*side
  else if(side===1&&product.temp==='hot')node.rotation.y=Math.PI+.08
  if(canPaint())shade(node,.001,0,0,.128,.122,.72,.62)
}

function vessel(parent:T.Group,g:Game,o:Order,p:Place,state:State){
  const {cup,product}=p
  const modifier=cupRequest(o,cup)
  const node=group(parent)
  node.position.copy(p.point)
  node.name='Counter '+state
  node.userData.cup=cup
  node.userData.order=o.id
  node.userData.product=product.id
  if(state==='jug'){
    const ml=milkDose(product),size=jugSize(ml),level=milkLevel(ml,size)
    const jug=place(node,instrument('pitcher'),0,0,0,Math.PI+jugAngle)
    jug.scale.setScalar(size)
    const oat=product.milk==='oat'||modifier==='Oat milk'
    const surface=lathe(node,mat(oat?0xe5d3ba:0xfffaea,.22),
      [[.041,0],[.041,.0016],[.038,.0004],[.014,0],[0,0]],24)
    surface.position.y=level
    surface.scale.x=surface.scale.z=size-.084*level/.06
    surface.name='Measured milk'
  }else if(state==='glass'){
    transferGlass(node,.131,cup)
    return node
  }else if(state==='shot'){
    ownerBase(node,g,o,product,modifier)
    return node
  }else if(state==='finished'){
    setDrink(node,g,o,product,modifier,p.bench==='groups'?1:-1)
    return node
  }
  if(canPaint())shade(node,.001,0,0,.128,.122,.72,.62)
  return node
}

// Only the watched party needs a row on the working counter. The
// moments of placement come from the schedule, including after reload.
// This is separate from the pass where the guest collects a full order.
export function ownerRound(actors:T.Group,g:Game){
  let rows:Place[]=[],key=''
  function clear(){
    let changed=false
    for(const p of rows){
      if(p.prop){dispose(p.prop);changed=true}
      if(p.resting){dispose(p.resting);changed=true}
    }
    rows.length=0
    key=''
    return changed
  }
  function sync(o:Order,station:ServiceView,held?:BarJob){
    let changed=false
    const next=o.id+'/'+o.startedAt+'/'+o.readyAt
    if(next!==key){
      changed=clear()
      key=next
      rows=positions(g,o)
    }
    // One latte also leaves measured milk out by the grinder, then
    // the shot on the ledge while the pitcher goes to the wand.
    if(rows.length===1&&rows[0].bench!=='groups')return changed
    for(const p of rows){
      const state=station===p.bench?current(p,g.time,held):''
      // Other shots finish while the first milk is still stretching.
      // Leave them under the correct head only until the next dose.
      const shot=p.group
      const resting=state==='jug'&&shot&&g.time>=shot.to&&
        !g.orders.some(other=>other.status==='making'&&other.bar?.some(j=>j.tool==='group'&&
          j.lane===shot.lane&&j.from>=shot.to&&j.from<=g.time))
      if(resting&&!p.resting){
        p.resting=vessel(actors,g,o,p,'shot')
        p.resting.name='Drawn shot'
        p.resting.position.set(barX+coffeeAnchors(g.equipment.espresso.level,shot.lane).group,
          barY+espressoTrayY+.0002,espressoSpout.z)
        changed=true
      }else if(!resting&&p.resting){
        dispose(p.resting)
        p.resting=undefined
        changed=true
      }
      if(state===p.state)continue
      if(p.prop)dispose(p.prop)
      p.prop=state?vessel(actors,g,o,p,state):undefined
      p.state=state
      changed=true
    }
    return changed
  }
  function target(j:BarJob){
    const row=rows.find(p=>p.cup===j.cup)
    if(rows.length===1||!row||row.use?.from===j.to&&!needsWand(row.product))return
    return row.point
  }
  function place(cup:number){return rows.find(p=>p.cup===cup)?.point}
  return {sync,target,place,clear}
}
