import * as T from 'three'
import type {Game,Order,Product} from '../sim'
import {pouring,type BarJob} from '../sim/barFlow'
import {canPaint} from '../paint'
import {cupRecipe,cupRequest} from './activeCup'
import {jugSize,pitcherBase,steamDose,steamLevel,type MilkDose} from './milkLevel'
import {panelReflection,type MirrorCup} from './liveReflection'
import {batch,box,cyl,dispose,group,lathe,line,mat,place,shade,shape,vec} from './build'
import {barLayout,coffeeAnchors} from './barLayout'
import {pitcherZ,pitcherX,pitcherYaw,pitcherRoll} from './stationMotion'
import {espressoSpout,espressoTrayY} from './barMachine'
import {espressoTint,grains,steam,vortex} from './prepFlow'
import {instrument} from './prepTools'
import {labelCup} from './cupSeal'
import {vessel} from './drinkware'

const {clamp}=T.MathUtils
const fraction=(job:BarJob,time:number)=>clamp((time-job.from)/(job.to-job.from),0,1)

// Two outlets share one draw, even when the first and last drops are
// falling. The same rings close into a bead when the pump loses pressure.
function ribbons(parent:T.Group){
  const {sin,cos,PI,sqrt}=Math
  const {smoothstep}=T.MathUtils
  const segments=8,rows=13
  const mesh=new T.BufferGeometry(),indexes:number[]=[]
  const points=2*segments*(rows+1)
  const angles=Array.from({length:segments},(_,i)=>{
    const a=i*PI*2/segments
    return {a,u:sin(a),v:cos(a)}
  })
  for(let side=0;side<2;side++)for(let row=1;row<=rows;row++)for(let i=0;i<segments;i++){
    const j=(side*(rows+1)+row)*segments+i,k=i===segments-1?j+1-segments:j+1
    indexes.push(j,k,j-segments,k,k-segments,j-segments)
  }
  const pos=new T.BufferAttribute(new Float32Array(points*3),3).setUsage(T.DynamicDrawUsage)
  const tint=new T.BufferAttribute(new Float32Array(points*3),3).setUsage(T.DynamicDrawUsage)
  mesh.setIndex(indexes)
  mesh.setAttribute('position',pos)
  mesh.setAttribute('color',tint)
  const paint=mat(0xffffff,.118)
  paint.vertexColors=true
  const stream=shape(parent,mesh,paint)
  stream.name='Split extraction'
  stream.castShadow=false
  mesh.boundingSphere=new T.Sphere(vec(0,.073,0),.081)
  const high=espressoSpout.y-espressoTrayY
  return (height:number,progress:number,narrow:boolean)=>{
    const ending=progress>.96
    const drop=progress<.043||ending
    const pressure=smoothstep(progress,.027,.115)*(1-smoothstep(progress,.913,.978))
    const speed=.24+.35*pressure
    const flight=(sqrt(speed*speed+19.62*(high-height))-speed)/9.81
    const inward=narrow?.012:.005
    let i=0
    for(let sign=-1;sign<2;sign+=2){
      const time=5*progress+sign*.177
      const phase=ending?(progress-.96)/.04:progress/.043
      const distance=clamp(phase+(sign<0?-.09:.08),0,1)**2
      for(let row=0;row<=rows;row++){
        const t=row/rows,dt=t*flight
        const then=time-dt
        const pulse=1+.087*sin(39*then)+.053*cos(23*then)
        const w=drop?distance:t
        const r=drop?.00242*sin(PI*t):.00246*pulse*sqrt(pressure*speed/(speed+9.81*dt))
        const y=drop?high-(high-height)*distance-.0037+.0046*cos(PI*t)
          :high-dt*(speed+4.905*dt)-t*.0004
        const x=sign*(.025-inward*w)+.00041*sin(PI*w)*cos(17*then)
        const z=.00067*sin(PI*w)*sin(29*then)
        const streak=.62*sin(11.2*then)+.27*sin(42*then+.7)+.29*t
        const blond=smoothstep(progress-.21*dt,.12,.95)
        for(const {a,u,v} of angles){
          pos.setXYZ(i,x+u*r,y,z+v*r)
          espressoTint(tint,i++,a,then,streak,blond)
        }
      }
    }
    pos.needsUpdate=tint.needsUpdate=true
    mesh.computeVertexNormals()
    return drop?0:pressure
  }
}

// Amber light bounces off the crema onto the inside of the shell.
// Bake the gradients into the vessel vertices when its profile first
// appears, including the small pocket where the cup meets its saucer.
function cupLight(wall:T.Group,shell:T.MeshStandardMaterial,lip:number,base:number,saucer:boolean){
  shell.vertexColors=true
  wall.traverse(m=>{
    if(!(m instanceof T.Mesh)||m.material!==shell)return
    const {position:p,normal:n}=m.geometry.attributes
    const tint=new T.Float32BufferAttribute(new Float32Array(p.count*3),3)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const radius=Math.hypot(x,z)
      const inward=-(x*n.getX(i)+z*n.getZ(i))/Math.max(.001,radius)
      const warmth=T.MathUtils.smoothstep(inward,.08,.66)*(.29+.71*(1-y/lip))
      const occluded=saucer&&y<.012?1-T.MathUtils.smoothstep(radius,base,base+.036):0
      const light=(1-.53*occluded)*(1-.55*warmth)
      tint.setXYZ(i,light,light*(1-.43*warmth),light*(1-.71*warmth))
    }
    m.geometry.setAttribute('color',tint)
  })
}

// A small service mesh per vessel shape. Keep this out of the frozen
// counter pass so the floor view never needs a new shadow or room bake
// for each pump stroke. Liquid rises to the shot line before milk goes in.
export function receivingCup(parent:T.Group,g:Game,p:Product,toGo:boolean,single:boolean,seal?:T.MeshStandardMaterial){
  const transfer=single||p.temp==='iced'||p.base==='americano'
  const shot=transfer||p.base==='espresso'
  const paper=toGo&&!transfer
  const profile=vessel(transfer?{...p,base:'espresso',temp:'hot'}:p,paper)
  const root=group(parent,0,0,0,-.18)
  const wall=group(root)
  const shell=mat(profile.glaze,paper?.72:.21)
  const base=profile.radius(0)*.001,rim=profile.radius(1)*.001
  const lip=profile.rim*.001,floor=profile.floor*.001
  if(paper){
    // Keep the paper taper inside the 0.83 mm offset of the printed seal.
    lathe(wall,shell,[[0,.001],[base,0],[base+.00045,floor],[rim+.00045,lip-.003],
      [rim+.002,lip-.003],[rim+.0026,lip-.0014],[rim+.002,lip],[rim+.0007,lip+.0003],
      [rim,lip-.001],[rim,lip-.004],[(rim+base)*.5,(lip+floor)*.5],[base,floor],[0,floor]],36)
    seal=labelCup(root,profile,g.brand,seal)
  }else{
    const edge=profile.saucer*.001
    if(edge)lathe(wall,shell,[[0,.002],[base+.006,.002],[base+.007,0],[base+.012,0],
      [base+.013,.002],[edge*.78,.006],[edge-.005,.011],[edge-.001,.013],[edge,.014],
      [edge-.001,.016],[edge-.003,.016],[edge*.76,.009],[base+.013,.007],
      [base+.009,.007],[base+.007,.005],[0,.005]],40)
    lathe(wall,shell,[[0,edge?.004:0],[base+.002,edge?.004:0],[base+.004,floor],
      [profile.radius(.46)*.001+.004,lip*.51],[rim+.004,lip-.009],[rim+.003,lip],
      [rim+.001,lip+.0006],[rim,lip-.004],[(rim+base)*.5,(lip+floor)*.5],[base,floor],[0,floor]],36)
    line(wall,shell,[[rim,.8*lip,0],[rim+.017,.82*lip,0],[rim+.022,.61*lip,0],
      [rim+.016,.4*lip,0],[base+.002,.33*lip,0]],.0043,8,19)
    batch(wall)
  }
  cupLight(wall,shell,lip,base,!!profile.saucer)
  if(canPaint()){
    // At a shallow camera angle the foot can hide the center of the
    // shadow. Block the LED pool right up to the actual saucer rim and
    // soften its edge over the surrounding slats.
    const span=Math.max(profile.saucer*.001,base+.004)
    const foot=profile.saucer?base+.017:base+.007
    const shadow=shade(root,.002,.00023,-.002,3.14*foot,2.98*foot,.95,.72)
    shadow.name='Tray contact'
    const reach=span+.044
    shade(root,.006,.00008,.003,reach*2.41,reach*2.18,.63,.48)
  }
  root.name=paper?'Branded takeaway':transfer?'Transfer cup':'Porcelain'
  const crema=mat(0xb05b26,.32)
  const disk=cyl(root,crema,0,floor,0,1,.002,1,24)
  disk.name='Crema'
  // A 9 g basket produces an 18 ml single in a separate transfer cup.
  // The simplified inner wall tapers linearly up to the rim.
  const slope=(rim-base)/(lip-floor)
  function fill(amount:number){
    const ml=(single?18:36)*amount
    const r=Math.cbrt(base**3+3*slope*ml*1e-6/Math.PI)
    const h=floor+.001+(r-base)/slope
    disk.position.y=h
    disk.scale.x=disk.scale.z=r
    return h+.001
  }
  const reflection:MirrorCup={foot:base,rim,height:lip,dish:profile.saucer*.001,
    handle:!paper&&profile.handled,glaze:profile.glaze,flow:0}
  return {root,fill,shot,seal,reflection}
}

function extraShot(order:Order,job:BarJob){
  // A red eye has no first group booking but it does have a filter job.
  return !!order.bar?.some(k=>k.cup===job.cup&&k.to<=job.from&&(k.tool==='group'||k.tool==='filter'))
}

function pump(root:T.Group,g:Game,x:number){
  const head=group(root,x,espressoTrayY+.0002,espressoSpout.z)
  head.name='Extraction'
  head.visible=false
  const jet=ribbons(head)
  const cups=new Map<string,ReturnType<typeof receivingCup>>()
  let current:ReturnType<typeof receivingCup>|undefined
  let seal:T.MeshStandardMaterial|undefined
  const pilot=new T.MeshBasicMaterial({color:new T.Color(0xffb757).multiplyScalar(6)})
  // Face of the illuminated second button, in front of the ceramic insert.
  const led=box(head,pilot,-.0145,.2975,.083,.012,.02,.001)
  led.rotation.x=-.158
  led.castShadow=false
  return (o:Order|null,lane:number,time:number)=>{
    const j=o?.bar?.find(j=>j.tool==='group'&&j.lane===lane&&j.from<=g.time&&j.to>g.time)
    const p=o&&j?cupRecipe(g,o,j.cup):undefined
    if(!p||!j||!o){head.visible=false;return}
    head.visible=true
    head.userData.order=o.id
    head.userData.cup=j.cup
    const single=extraShot(o,j)
    const key=single?'single':p.base+'/'+p.temp+'/'+o.takeaway
    let next=cups.get(key)
    if(!next){
      next=receivingCup(head,g,p,o.takeaway,single,seal)
      seal=next.seal
      cups.set(key,next)
    }
    if(next!==current){
      if(current)current.root.visible=false
      current=next
      next.root.visible=true
    }
    const f=fraction(j,time)
    next.reflection.flow=jet(next.fill(f),f,next.shot)
    return next.reflection
  }
}

function milkWand(parent:T.Group,x:number){
  const root=group(parent,x,.084,pitcherZ)
  root.name='Steam milk'
  root.visible=false
  const jug=place(root,instrument('pitcher'),0,0,0,pitcherYaw(x))
  jug.rotation.order='ZXY'
  const swirl=vortex(root,.04,0xf1dfc5,0xfffaf3,24,24,5)
  const haze=steam(root,.041),surface=new T.Vector3()
  return (progress:number,dose?:MilkDose)=>{
    root.visible=progress>=0&&!!dose
    if(!root.visible||!dose)return
    const size=jugSize(dose.ml),height=steamLevel(dose,progress)
    const tilt=pitcherRoll(progress),time=progress*3.1
    root.position.set(pitcherX(x,progress),pitcherBase(dose,progress),pitcherZ)
    jug.rotation.z=tilt
    jug.scale.setScalar(size)
    surface.set(-height*Math.sin(tilt),height*Math.cos(tilt),0)
    // Keep the free surface horizontal even as the pitcher rolls.
    const finish=T.MathUtils.smoothstep(progress,.78,1)
    swirl(surface,time,1-.95*finish,size-.118*height/.062,dose.oat?0xf6d6ab:0xffffff)
    haze(surface,time,(.31+1.34*progress)*(1-.76*finish))
  }
}

function mill(parent:T.Group,x:number){
  const root=group(parent,x,.108,.064)
  root.name='Dosing'
  root.visible=false
  const metal=mat(0xdbcac0,.29,.82)
  lathe(root,metal,[[0,0],[.033,0],[.036,.003],[.035,.016],[.037,.018],
    [.036,.02],[.03,.02],[.029,.004],[0,.004]],26)
  line(root,metal,[[0,.01,.032],[.019,.01,.045],[.032,.01,.059]],.01,8,4)
  batch(root)
  line(root,mat(0x87472b,.34),[[.028,.01,.055],[.077,.009,.116],[.12,.008,.151]],.013,10,5)
  const source=vec(0,.036,-.024)
  const fall=grains(root,0x532411,68,.0011,.006)
  const mound=cyl(root,mat(0x451907,.96),0,.005,0,.029,.008,.005,20)
  return (progress:number,single:boolean)=>{
    root.visible=progress>=0
    if(!root.visible)return
    mound.position.y=.005+(single?.005:.01)*progress
    fall(source,mound.position.y,progress*1.7,single?.79:1)
  }
}

export function liveBar(actors:T.Group,g:Game,x:number,y:number){
  const level=g.equipment.espresso.level
  const {jug,grinder}=coffeeAnchors(level)
  const root=group(actors,x,y,0)
  root.name='Running coffee bar'
  const reflect=panelReflection(root,level)
  const heads=barLayout(level).groups.map(mm=>pump(root,g,mm*.001))
  const steamers=level?[milkWand(root,jug),milkWand(root,-jug)]:[milkWand(root,jug)]
  const grind=mill(root,grinder)
  const milk=[-1,-1],doses:MilkDose[]=[]
  let busy=false,previous=-1,sample=-1,previousTickets=''
  function sync(time=g.time){
    // Another ticket can be started, refunded or abandoned while paused.
    let tickets=''
    for(const o of g.orders)if(o.status==='making'&&o.bar)tickets+=o.id+'/'
    if(!tickets&&!busy)return false
    if(previous===g.time&&previousTickets===tickets&&(sample===time||!busy))return false
    previous=g.time
    sample=time
    previousTickets=tickets
    const lanes=pouring(g)
    let dose=-1,single=false
    milk.fill(-1)
    for(const o of g.orders)if(o.status==='making'&&o.bar){
      for(const j of o.bar){
        if(g.time<j.from||g.time>=j.to)continue
        if(j.tool==='steam'){
          const recipe=cupRecipe(g,o,j.cup)
          if(recipe){
            doses[j.lane]=steamDose(recipe,cupRequest(o,j.cup),doses[j.lane])
            milk[j.lane]=fraction(j,time)
          }
        }
        if(j.tool==='grind'){dose=fraction(j,time);single=extraShot(o,j)}
      }
    }
    const running=dose>=0||lanes.some(Boolean)||milk.some(p=>p>=0)
    if(!running&&!busy)return false
    heads.forEach((draw,i)=>reflect(i,draw(lanes[i],i,time)))
    steamers.forEach((draw,i)=>draw(milk[i],doses[i]))
    grind(dose,single)
    busy=running
    return true
  }
  return {sync,dispose(){
    root.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose()})
    dispose(root)
  }}
}
