import * as T from 'three'
import type {Game,Order,Product} from '../sim'
import {registerMinutes,type BarJob} from '../sim/barFlow'
import {group,dispose} from './build'
import {activeCup,cupRecipe,cupRequest} from './activeCup'
import {coffeeAnchors} from './barLayout'
import {crewVessel,pastryPlace} from './crew'
import {hasServiceGrips,loadServiceGrips} from './prepGrip'
import {setupTools} from './setupTools'
import {coldTools} from './coldTools'
import {packingTools} from './packingTools'
import {carryOrder} from './carryOrder'
import {StationMotion} from './stationMotion'
import {OwnerHand} from './ownerHand'
import {ownerMilk} from './ownerMilk'
import {ownerRound,setDrink} from './ownerRound'
import {vessel} from './drinkware'
import {barX,barY,teaX,toolTask} from './servicePoints'
import {operatorView} from './serviceMove'
import {atCase,watchedStep,watchTicket,type ServiceView} from './serviceView'

const {smoothstep:s,clamp}=T.MathUtils
const front=Math.PI

// Follow the actual angled display during the short gap between
// reading the current party and moving on to the next paid drink.
function confirm(root:T.Group,o:Order){
  root.position.set(.802,0,.716)
  root.rotation.y=front-.37
  const hand=new OwnerHand(root,'point',-1)
  const motion=new StationMotion()
  const to=o.checkoutAt!
  const task={tool:'till' as const,from:to-registerMinutes(o),to,lane:0,level:0}
  return (t:number)=>{
    // One brief confirming touch, even when the clock reserved less
    // time than a full staffed readback. Keep the fingertip above
    // the display until the final fraction of the payment.
    const tap=.525+.475*s(t,.685,1)
    motion.at(root,task,tap,t)
    const point=motion.right.target
    point.z-=.085*(1-s(t,.065,.754))
    hand.point(point,-.076)
  }
}

// Work in the same local frame as staff IK. The moving props and each
// order's dated machine bookings stay in charge of contact, including
// on a frozen frame. There is no extra employee or simulated labour.
interface Serving{place?:T.Vector3;steam?:BarJob;intermediate?:boolean}
function operator(root:T.Group,g:Game,o:Order,j:BarJob,p:Product,station:ServiceView,serving:Serving={}){
  const {place,steam,intermediate}=serving
  const task=toolTask(g,o,j,p)
  const camera=station==='groups'?{x:barX,z:.833,yaw:front}:
    atCase(station)?pastryPlace(task):
    {x:station==='motor'?teaX-.906:teaX+.025,z:3.215,yaw:0}
  root.position.set(camera.x,0,camera.z)
  root.rotation.y=camera.yaw
  const point=new T.Vector3()
  const motion=new StationMotion()
  const {left,right}=motion
  const {tool}=j
  if(task?.setup){
    const milk=!!task.setup.milk
    if(place)task.setup.target=place
    const setup=setupTools(task.setup,milk?'Chilled milk':'Order check')
    root.add(setup)
    const a=new OwnerHand(root,milk?'handle':'glass',1)
    const b=new OwnerHand(root,milk?'bottle':'slip',-1)
    return (t:number)=>{
      motion.at(root,task,t,t)
      const m=motion.setup
      setup.userData.follow(m)
      if(milk){
        a.grasp(left.target,undefined,.012)
        b.grasp(m.grip,m.axis,.018)
      }else{
        a.grasp(left.target)
        // The thermal slip is 79 by 96 mm. Bring the edge to the
        // index pad while the other hand sets out the empty glass.
        setup.children[0].rotateY(front)
        point.set(-.016,0,-.043).applyQuaternion(m.rotation).add(m.pivot)
        b.support(point,m.rotation)
      }
    }
  }
  if(task?.pack){
    const tools=packingTools(p,g.brand,o.takeaway)
    root.add(tools)
    const a=new OwnerHand(root,'tray',1)
    const b=new OwnerHand(root,'clamp',-1)
    return (t:number)=>{
      motion.at(root,task,t,t)
      const m=motion.pastry
      tools.userData.follow(m)
      point.copy(m.tray)
      point.x+=.064
      point.z-=.051
      a.support(point)
      b.support(right.target,m.rotation)
    }
  }
  if(tool==='finish'){
    if(steam&&place)return ownerMilk(root,g,o,p,steam,place)
    const modifier=cupRequest(o,j.cup)
    if(place&&intermediate){
      // Drinks in the middle of a party stay at their individual
      // marks. Only the final handoff lifts a tray toward the pass.
      const cup=group(root)
      cup.name='brew-'+p.id
      const side=station==='groups'?1:-1
      setDrink(cup,g,o,p,modifier,side)
      cup.rotation.y-=root.rotation.y
      const counter=root.worldToLocal(place.clone())
      const grip=new OwnerHand(root,p.base==='espresso'?'bottle':'glass',counter.x>0?1:-1)
      const profile=vessel(p,o.takeaway)
      const cold=p.temp==='iced',short=p.base==='espresso'
      const height=o.takeaway?profile.rim*.001:cold?.149:short?.055:.075
      const radius=o.takeaway?profile.radius(1)*.001:cold?.039:short?.031:.046
      const poured=o.bar?.some(k=>k.cup===j.cup&&k.tool==='steam')
      return (t:number)=>{
        cup.position.copy(counter)
        if(!poured){
          const lower=1-s(t,.01,.64)
          cup.position.y+=.034*lower
          cup.position.z-=.029*lower
        }
        point.copy(cup.position)
        point.y+=clamp(height*.75,.056,.084)
        grip.grasp(point,undefined,0,.57*grip.side,clamp(radius-.004,.035,.042))
      }
    }
    const tray=crewVessel(p,{shop:g,request:o,modifier,side:1})
    root.add(tray)
    const a=new OwnerHand(root,'tray',1)
    const b=new OwnerHand(root,'tray',-1)
    const counter=place&&root.worldToLocal(place.clone())
    return (t:number)=>{
      const lift=s(t,0,.63),offer=s(t,.33,1)
      tray.position.set(.042-.062*offer,1.14+.078*lift,.307+.062*offer)
      if(counter){
        // Lift clear of the other drinks before crossing the row.
        const height=tray.position.y
        tray.position.lerp(counter,1-s(t,.469,.865))
        tray.position.y=T.MathUtils.lerp(counter.y+.066,height,s(t,0,.54))
        tray.position.z-=.029*Math.sin(t*front)
      }
      tray.rotation.y=o.takeaway?.817-.217*offer:counter?.08+.01*offer:-.38+.47*offer
      for(const hand of [a,b]){
        point.copy(tray.position)
        point.x+=hand.side*(counter?.057:.079)
        point.z-=counter?.064:.032
        hand.support(point)
      }
    }
  }
  if(task?.cup){
    const tools=coldTools(task,task.ice?'Ice scoop':'Mixing jug')
    root.add(tools)
    const a=new OwnerHand(root,'glass',1)
    const b=new OwnerHand(root,task.ice?'whisk':'handle',-1)
    return (t:number)=>{
      motion.at(root,task,t,t)
      const m=motion.cold
      tools.userData.follow(m)
      a.grasp(left.target)
      b.grasp(m.grip,m.axis,.012)
    }
  }
  if(task?.tap){
    const b=new OwnerHand(root,'point',-1)
    return (t:number)=>{
      motion.at(root,task,t,t)
      point.copy(right.target)
      point.y+=.004
      b.point(point,-.12)
    }
  }
  if(task&&tool==='grind'){
    const a=new OwnerHand(root,'clamp',1)
    const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.735)
    return (t:number)=>{
      motion.at(root,task,t,t)
      a.support(left.target,turn)
    }
  }
  if(task&&tool==='group'){
    const {group:x}=coffeeAnchors(task.level,task.lane)
    const side=x>0?1:-1
    const handle=side<0?right:left,key=side<0?left:right
    const lock=new OwnerHand(root,'clamp',side<0?1:-1)
    const tap=new OwnerHand(root,'point',side)
    const turn=side*(x===0?.39:.25)
    const shaft=new T.Quaternion().setFromEuler(new T.Euler(.195,front+turn,0,'YXZ'))
    const away=new T.Vector3(0,0,1).applyQuaternion(shaft)
    // At the booking edge the basket is already locked. Stabilize
    // the walnut grip while touching the key, then slide off the end
    // and bring both hands back clear of the drinks on the front row.
    return (t:number)=>{
      motion.at(root,task,s(t,.095,.42),t)
      const release=s(t,.095,.367),back=s(t,.297,.895)
      point.copy(handle.target).addScaledVector(away,.103*release)
      point.x+=(.216*lock.side-point.x)*back
      point.y+=.002+.042*back*(1-back)-.533*s(t,.568,.895)
      point.z+=(-.057-point.z)*back
      lock.hand.position.copy(point)
      lock.hand.quaternion.copy(shaft)
      lock.elbow()
      point.copy(key.target)
      point.x+=(.229*tap.side-point.x)*back
      point.y+=(barY-.322-point.y)*s(t,.568,.895)
      point.z+=(-.057-point.z)*back
      tap.point(point,-.54+.19*back,-.46*side)
    }
  }
  if(task&&tool==='steam'){
    const handle=task.lane?left:right
    const hand=new OwnerHand(root,'handle',handle===left?1:-1)
    const valve=task.lane?right:left
    const dial=new OwnerHand(root,'press',task.lane?-1:1)
    const axis=new T.Vector3(0,Math.sin(.158),-Math.cos(.158))
    return (t:number)=>{
      motion.at(root,task,t,t)
      hand.grasp(handle.target,undefined,.012)
      // Cup the ribbed control with the fingers. Keep a hand there
      // to shut the steam before the pitcher leaves the fixed nozzle.
      const open=s(t,0,.17)-s(t,.758,.933)
      const release=s(t,.906,1)
      point.set(-.004*dial.side,-.007,-.051)
      dial.hand.rotation.set(.158,front-.62*dial.side,dial.side*(.48-.53*open),'YXZ')
      point.applyQuaternion(dial.hand.quaternion)
      dial.hand.position.copy(valve.target).addScaledVector(axis,.017+.048*release).sub(point)
      dial.elbow()
    }
  }
  if(tool==='whisk'){
    const station=root.parent?.getObjectByName('Running drink station')
    const stick=station?.getObjectByName('whisk-'+j.lane+'-'+p.base)?.getObjectByName('Whisk grip')
    if(!stick)return
    const b=new OwnerHand(root,p.base==='cocoa'?'handle':'whisk',-1)
    const inverse=new T.Quaternion(),axis=new T.Vector3()
    return ()=>{
      root.updateWorldMatrix(true,false)
      inverse.copy(root.quaternion).invert()
      stick.getWorldQuaternion(b.hand.quaternion)
      axis.set(0,1,0).applyQuaternion(b.hand.quaternion).applyQuaternion(inverse)
      root.worldToLocal(stick.getWorldPosition(point))
      b.grasp(point,axis,.151)
    }
  }
  if(tool==='blend'&&task){
    const a=new OwnerHand(root,'point',1)
    const b=new OwnerHand(root,'press',-1)
    return (t:number)=>{
      motion.at(root,task,t,t)
      a.point(left.target,.076)
      b.hand.position.copy(right.target)
      // Press the removable centre cap with the pads of the fingers.
      // Leave the fingers clear of the dial and the rotating jar wall.
      b.hand.position.x+=.009
      b.hand.position.y+=.0024
      b.hand.position.z-=.019
      b.hand.rotation.set(0,front,1.72,'YXZ')
      b.elbow()
    }
  }
  if(tool==='pack'){
    // A mixed round gets a carrier at pickup. Here the owner is
    // closing a single merchandise bag before handing it over.
    const line=o.items.find(row=>row.productId===p.id)
    if(!line)return
    const parcel=carryOrder(g,{...o,items:[line]})
    if(!parcel)return
    root.add(parcel)
    const b=new OwnerHand(root,'handle',-1)
    const axis=new T.Vector3(1,0,0)
    parcel.rotation.y=Math.PI/2
    return (t:number)=>{
      parcel.position.set(-.136+.155*s(t,.17,.91),1.377+.071*Math.sin(t*Math.PI),.326+.044*t)
      b.grasp(parcel.position,axis)
    }
  }
}

// Avoid presenting a bare station on the initial operator frame. Only
// this view requests the meshes. A slow or offline asset cannot lock
// the player in place and subsequent frames can still pick up the hands.
export function awaitGloves(load=loadServiceGrips,ready=hasServiceGrips){
  let until:number|undefined
  return (view:ServiceView|'',now:number)=>{
    if(!operatorView(view)||ready())return false
    if(until===undefined){
      until=now+250
      void load().then(()=>{until=0})
    }
    return now<until
  }
}

// The fixed bar cameras are the only viewpoints in which the operator's
// sleeves can be seen. Release on dialogue, walking, staff work or leave.
export function ownerTools(actors:T.Group,g:Game){
  let held:T.Group|undefined,previous='',sample=-1,start=0,end=0
  let run:ReturnType<typeof operator>
  const round=ownerRound(actors,g)
  function release(){
    const visible=!!held
    if(held)dispose(held)
    previous=''
    sample=-1
    held=run=undefined
    return visible
  }
  function clear(){
    const changed=round.clear()
    return release()||changed
  }
  function sync(time:number,station:ServiceView|'',selected?:Order){
    if(!station||!operatorView(station)||!hasServiceGrips())return clear()
    const o=watchTicket(g,selected)
    if(o&&station==='payment'&&o.checkoutAt!==undefined&&!o.till){
      const key='pay/'+o.id+'/'+o.checkoutAt
      if(previous===key&&time===sample)return false
      if(previous!==key){
        clear()
        previous=key
        held=group(actors)
        held.name='Owner hands'
        held.userData.order=o.id
        run=confirm(held,o)
        end=o.checkoutAt
        start=Math.max(o.arrivedAt,end-.56)
      }
      sample=time
      run?.(clamp((time-start)/Math.max(end-start,.001),0,1))
      return true
    }
    if(!o||o.status!=='making'||o.assigned!=='player'||!o.bar)return clear()
    const j=watchedStep(o,g.time)
    const staged=round.sync(o,station,j)
    if(!j||j.tool==='tea'||j.tool==='filter')return release()||staged
    // A head can extract while the owner works a different ticket.
    // Never replay the start when switching back to a running head.
    if(j.tool==='group'&&(time>=j.from+.895*(j.to-j.from)||g.orders.some(other=>{
      if(other===o||other.assigned!=='player')return false
      const k=activeCup(other,g.time)
      return k&&k.tool!=='group'&&k.tool!=='tea'&&k.tool!=='filter'
    })))return release()||staged
    const steam=j.tool==='finish'&&station==='groups'?
      o.bar.find(k=>k.cup===j.cup&&k.tool==='steam'&&k.to<=j.from):undefined
    const intermediate=j.tool==='finish'&&o.bar.some(k=>k.from>=j.to)
    let until=j.to
    if((j.tool==='finish'&&!intermediate)||j.tool==='pack'){
      until=Math.min(o.readyAt||j.to,j.to+.22)
      for(const next of o.bar)if(next.from>=j.to)until=Math.min(until,next.from)
    }
    const transfer=steam?j.from+.623*(until-j.from):j.from
    const pouring=time<transfer
    const key=[o.id,j.from,j.tool,j.lane,j.cup,station,pouring].join('/')
    if(previous===key&&sample===time)return staged
    if(key!==previous){
      const p=cupRecipe(g,o,j.cup)
      release()
      if(!p)return staged
      previous=key
      held=group(actors)
      held.name='Owner hands'
      const mark=steam||intermediate
      const place=j.tool==='stage'?round.target(j):mark?round.place(j.cup):undefined
      run=operator(held,g,o,j,p,station,{place,steam:pouring?steam:undefined,intermediate})
      start=pouring?j.from:transfer
      end=pouring?transfer:until
    }
    sample=time
    run?.(clamp((time-start)/(end-start),0,1))
    return true
  }
  return {sync,dispose:clear}
}
