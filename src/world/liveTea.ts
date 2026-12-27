import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {crystalShape,iceMaterial} from './drinkIce'
import type {Game,Product} from '../sim'
import {canPaint} from '../paint'
import {batch,cyl,dispose,group,lathe,line,mat,place,shade,shape,vec} from './build'
import {spin} from './barGeometry'
import {seeded} from './barMaterials'
import {localReflections} from './barLight'
import {cupRecipe,cupRequest} from './activeCup'
import {assemblyPoint,barX,barY,doseStage,needsWand,teaX,teaY,teaZ} from './servicePoints'
import {coldLevels} from './coldPour'
import {deposited,measured} from './coldMotion'
import {drinkBlend,hex} from './drinkLiquid'
import {steam,stream,vortex} from './prepFlow'
import {filterPaper,instrument} from './prepTools'

const {sin,cos,PI}=Math
const smooth=T.MathUtils.smoothstep
type Stage='hot water'|'measure'|'finish'|'combine'
type Animate=(fill:number,recipe:Product,modifier:string,stage:Stage,staff?:boolean)=>void

// Transfer glass. The column is in front of the counter's frozen glass
// pass, so this vessel carries its own thin highlight at the lip.
function thinGlass(){
  const glass=localReflections(mat(0xd0dad7,.094,.049),'glass')
  const glaze=glass.onBeforeCompile
  glass.onBeforeCompile=(shader,renderer)=>{
    glaze.call(glass,shader,renderer)
    // A straight, thin tumbler has less reflected energy across the
    // middle than the thick molded standing glasses along the ice bin.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight*=.36;diffuseColor.a*=.59;\n#include <opaque_fragment>')
  }
  glass.customProgramCacheKey=()=>'bar-glass-beaker'
  glass.transparent=true
  glass.depthWrite=false
  glass.opacity=.139
  return glass
}

// Curved meniscus, with a 1.5 mm rise where water climbs clean glass.
// Keep the narrow, polished edge in the liquid's own draw. Sizing the
// ring radially also fits the conical server as its coffee level rises.
function meniscus(root:T.Group,r:number,skin:T.MeshStandardMaterial){
  const disk=lathe(root,skin,[[1,-.0016],[1,.00137],[.993,.0016],[.976,.00064],
    [.926,.00019],[.885,0],[.28,0],[0,-.00006]],40)
  disk.name='Meniscus'
  disk.scale.x=disk.scale.z=r
  disk.renderOrder=5
  return disk
}

function beaker(root:T.Group,height:number,lane:number){
  // Slight tool marks on the glass, most visible as the overhead strip
  // refracts along the heavier foot and under the rolled edge.
  const r=.04,glass=thinGlass()
  const seed=4.43*lane
  const warp=(p:T.Vector3,a:number)=>{
    const d=1+.0023*cos(a*3+seed)+.0017*sin(a*6-seed+p.y*42)
    p.x*=d;p.z*=d
    if(p.y>height-.008)p.y+=.00047*sin(a*2+seed)+.00023*cos(a*5-seed)
  }
  const shell=shape(root,spin([[0,0],[r-.009,0],[r-.005,.0003],[r-.003,.0025],[r-.0027,.005],
    [r-.0025,.011],[r,height-.003],[r,height],[r-.002,height],[r-.002,height-.006],
    [r-.0047,.014],[r-.006,.009],[0,.009]],40,warp),glass)
  shell.renderOrder=6
  const thick=thinGlass()
  thick.opacity=.42
  const lip=spin([[r-.0006,height-.0019],[r+.00034,height-.0014],
    [r+.0002,height-.00019],[r-.00071,height+.00058],[r-.00153,height+.00045],
    [r-.0022,height-.0002],[r-.0022,height-.0015]],40,warp)
  // The thickened edges share one transparent draw after the liquid.
  const foot=spin([[.029,.0002],[.034,.0002],[.037,.0024],[.03743,.005],
    [.03621,.0067],[.0348,.0085],[.0324,.009],[.028,.009]],36,warp)
  const roll=shape(root,mergeGeometries([foot,lip]),thick)
  foot.dispose();lip.dispose()
  roll.name='Rolled rim'
  roll.renderOrder=7
  if(canPaint())shade(root,.0012,0,-.002,r*2.74,r*2.48,.44,.54)
  const fluid=localReflections(mat(0xe0b176,.18),'syrup')
  fluid.transparent=true
  fluid.depthWrite=false
  // A ray near the wall travels through less tea. Brighten just that
  // edge and let light in through the base, with a little amber bounce.
  const look=fluid.onBeforeCompile
  fluid.onBeforeCompile=(shader,renderer)=>{
    look.call(fluid,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float footLight=1.-smoothstep(-.5,-.23,P.y);
      float path=clamp(abs(dot(N,E)),0.,1.);
      float transmitted=1.-smoothstep(.04,.62,path);
      outgoingLight+=diffuseColor.rgb*(.78*footLight+.67*transmitted);
      outgoingLight+=vec3(.081,.045,.021)*footLight;
      diffuseColor.a*=1.-.21*transmitted;
      #include <opaque_fragment>
    `)
  }
  fluid.customProgramCacheKey=()=>'infusion-transmission'
  const column=shape(root,new T.CylinderGeometry(r-.0023,r-.0053,1,36,1,true),fluid)
  column.name='Infusion'
  column.renderOrder=4
  const water=new T.Color(0xe6c38e)
  const skin=mat(0x7c4317,.088,.055)
  skin.transparent=true
  skin.opacity=.61
  skin.depthWrite=false
  const disk=meniscus(root,r-.002,skin)
  return (amount:number,color:number,strength=1)=>{
    const depth=.001+amount*(height-.021)
    column.scale.y=depth
    column.position.y=.009+depth/2
    fluid.color.setHex(color).lerp(water,1-strength).multiplyScalar(.46)
    fluid.opacity=.06+.92*strength
    skin.opacity=.15+.65*strength
    skin.color.copy(fluid.color)
    disk.position.y=depth+.009
    return depth+.009
  }
}

// Tiny held beads on the colder part of the tumbler. The height mask
// follows the pour so a freshly placed glass is clear above the liquid.
function condensation(root:T.Group,height:number,lane:number){
  const glass=mat(0xb1bdac,.061,.5)
  glass.transparent=true
  glass.depthWrite=false
  glass.opacity=.63
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,6,4),glass,56)
  drops.renderOrder=8
  drops.name='Condensation'
  const random=seeded(4466+lane)
  const t=new T.Object3D()
  for(let i=0;i<drops.count;i++){
    const a=random()*2*PI,y=.013+(i+random())/drops.count*(height-.024)
    const r=.0375+.0025*y/height
    const d=.00039+.00098*random()**2
    t.position.set(r*sin(a),y,r*cos(a))
    t.rotation.y=a
    t.scale.set(d,d*(1.02+random()**3*.91),d*.48)
    t.updateMatrix()
    drops.setMatrixAt(i,t.matrix)
  }
  root.add(drops)
  drops.computeBoundingSphere()
  return (depth:number)=>{
    drops.count=Math.floor(56*T.MathUtils.clamp((depth-.013)/(height-.024),0,1))
    drops.visible=drops.count>0
  }
}

function steep(root:T.Group,lane:number):Animate{
  // Five baskets just clear the ice rail, with space to lift the handles
  // individually. They all start on their own booked steeping time.
  root.position.set((lane-2)*.099,0,-.054)
  const glass=beaker(root,.106,lane)
  const seed=lane*1.42
  const basket=place(root,instrument('infusion'),0,.05,0,1.18)
  const mist=steam(root,.034),surface=vec(0,.097,0)
  return (t,p,modifier)=>{
    const time=t*12+seed
    const lift=smooth(t,.94,1)
    glass(.965,hex(drinkBlend(p,true,modifier).middle),.48+.49*smooth(t,0,.64))
    basket.position.y=.05+.0013*sin(time*3)+lift*.057
    basket.rotation.z=.036*cos(time*3)
    mist(surface,time,.93-.75*t)
  }
}

function dose(root:T.Group,lane:number,tap:'hot'|'cold'|'jug'):Animate{
  // Only the first available booking draws from each metered font.
  // Additional pitchers stand on the mat, clear of the five baskets.
  const stand=tap==='jug',hot=tap==='hot'
  if(!stand)root.position.set(hot?.242:.122,.121,-.185)
  const height=hot?.106:.131
  const glass=beaker(root,height,lane)
  const beads=hot?undefined:condensation(root,height,lane)
  const pour=stand?undefined:stream(root,0xdcecee,.0043,true)
  const tip=vec(0,.254,0),pool=vec(0,0,0)
  const ice=group(root)
  ice.name='Ice'
  let cubes:T.InstancedMesh<T.BufferGeometry,T.MeshPhysicalMaterial>|undefined
  if(!hot){
    const cube=iceMaterial()
    cube.vertexColors=true
    cube.opacity=.57
    cube.transparent=true
    cube.depthWrite=false
    // A rounded 22 mm cube weighs about 9.5 g. Place two loose rings
    // in the water, one floating and the other below the surface.
    cubes=new T.InstancedMesh(crystalShape(false).scale(22,22,22),cube,10)
    cubes.renderOrder=5
    const holder=new T.Object3D()
    holder.scale.setScalar(.001)
    for(let i=0;i<10;i++){
      const a=(i%5)*2*PI/5+(i>=5?PI/5:0)
      holder.position.set(.021*sin(a),.0016*(i%5)-(i>=5?.022:0),.021*cos(a))
      holder.rotation.set(.16*sin(a),a,.17*cos(a))
      holder.updateMatrix()
      cubes.setMatrixAt(i,holder.matrix)
    }
    cubes.computeBoundingSphere()
    ice.add(cubes)
  }
  return (t,p,modifier,stage,staff)=>{
    const clear=stage==='hot water'
    const recipe=drinkBlend(p,true,modifier)
    const chilled=!clear&&recipe.ice
    let amount=staff&&stand?measured(t):smooth(t,.025,.94)
    ice.visible=false
    if(chilled){
      // A measured drink keeps the same serving of liquid. Fewer cubes
      // displace less water, leaving more headroom on a light-ice order.
      const levels=coldLevels(p,{modifier,takeaway:false})
      const count=modifier==='Light ice'?5:10
      const add=stage==='finish'?(staff?deposited(t,count)/count:smooth(t,0,.84)):
        stage==='combine'?(staff?1:smooth(t,.63,.94)):0
      // Staff combine single-step drinks by pouring over a full bed
      // of ice. The owner controls the pour and ice in separate steps.
      if(staff)amount=stage==='finish'?levels.ice(add):levels.pour(amount)+(levels.ice(add)-levels.ready)
      else amount=add>0?levels.ice(add):levels.pour(stage==='combine'?smooth(t,0,.63):amount)
      ice.visible=add>0
      if(cubes){
        cubes.count=staff?Math.round(add*count):Math.ceil(add*count)
        cubes.material.color.setHex(hex(recipe.high)).multiplyScalar(.42).addScalar(.059)
      }
    }
    pool.y=glass(amount,clear?0xf8eed9:hex(recipe.high),clear?.17:.92)
    beads?.(chilled?pool.y:0)
    ice.position.y=Math.max(.018,pool.y-.011)
    ice.rotation.y=1.7*t
    pour?.(tip,pool,1.65*t,smooth(t,0,.08)*(1-smooth(t,.88,.98)),amount)
  }
}

function whisk(root:T.Group,lane:number,cocoa:boolean):Animate{
  root.position.set([0,-.187,.187][lane],0,.275)
  place(root,instrument('bowl'))
  const stick=group(root)
  if(cocoa){
    const wood=mat(0xc98242,.39)
    cyl(stick,wood,0,.108,0,.007,.173,.006,12)
    cyl(stick,wood,0,.06,0,.018,.008,.018,16)
    batch(stick)
  }else place(stick,instrument('whisk'))
  const froth=vortex(root,.0617,cocoa?0x6e3014:0x48691b,cocoa?0xe8ad72:0x9cb350,62)
  const surface=vec(0,.034,0)
  return t=>{
    const time=t*1.96
    const power=1-smooth(t,.86,1)
    stick.position.set(.016*sin(time*21)*power-.007,cocoa?0:-.021+.003*cos(time*28),.012*sin(time*11)*power)
    stick.rotation.set(-.29+.053*sin(14*time),.05*cos(time*7),-.28-.083*cos(21*time))
    surface.y=.034+t*.003
    froth(surface,time,.69*power)
  }
}

// The glass pot widens toward its foot. Integrate a frustum in metres
// so the rising surface crosses the graduations at the marked volume.
function filterServer(root:T.Group){
  const foot=.045,base=.01,slope=.21
  const radius=(ml:number)=>Math.cbrt(foot**3-ml*1e-6*3*slope/PI)
  const elevation=(r:number)=>base+(foot-r)/slope
  const shell=lathe(root,thinGlass(),[[0,0],[.04,0],[.045,.002],[.047,.006],[.047,.01],
    [.0319,.082],[.032,.091],[.036,.102],[.036,.104],[.034,.104],[.03,.091],
    [.0299,.082],[.045,.01],[.043,.007],[0,.007]],40)
  shell.renderOrder=6
  if(canPaint())shade(root,0,0,0,.137,.137,.94,.68)
  const hardware=group(root),clip=mat(0x221b16,.37)
  const trim=localReflections(mat(0xe1be85,.19,.84))
  lathe(hardware,clip,[[.03,.074],[.035,.074],[.036,.076],[.035,.09],[.033,.092],[.03,.092]],32)
  lathe(hardware,trim,[[.0354,.078],[.036,.079],[.036,.082],[.0354,.083]],32)
  lathe(hardware,trim,[[.036,.102],[.036,.104],[.034,.104]],32)
  line(hardware,clip,[[.032,.084,0],[.056,.084,0],[.068,.076,0],[.07,.053,0],
    [.064,.031,0],[.045,.02,0],[.04,.02,0]],.006,8,22)
  cyl(hardware,trim,.048,.09,0,.003,.001,.003,14)
  const milkGlass=mat(0xf3e6d3,.53)
  for(let ml=100;ml<=350;ml+=50){
    const r=radius(ml)
    const length=ml%100?.19:.41
    const tick=shape(hardware,new T.TorusGeometry(r+.00225,.00062,4,8,length),milkGlass)
    tick.rotation.x=PI/2
    tick.rotation.z=1.49-length
    tick.position.y=elevation(r)
  }
  batch(hardware)
  const liquid=localReflections(mat(0x461807,.19),'syrup')
  liquid.transparent=true
  liquid.opacity=.983
  liquid.depthWrite=false
  const column=lathe(root,liquid,[[foot,base],[radius(255),elevation(radius(255))]],32)
  column.name='Infusion'
  column.renderOrder=4
  const geo=column.geometry
  geo.computeBoundingSphere()
  const pos=geo.attributes.position
  const rim=meniscus(root,foot,mat(0x391406,.112))
  rim.name='Coffee surface'
  return (amount:number)=>{
    const r=radius(255*amount),y=elevation(r)
    for(let i=1;i<pos.count;i+=2){
      const a=(i-1)*PI/32
      pos.setXYZ(i,sin(a)*r,y,cos(a)*r)
    }
    pos.needsUpdate=true
    rim.position.y=y
    rim.scale.x=rim.scale.z=r
    return y+.0005
  }
}

function filter(root:T.Group):Animate{
  // A benchtop spiral dripper and glass server. A cantilevered head
  // follows the bed with a metered bloom, pour, then a dry drawdown.
  root.position.set(.187,0,.092)
  const stand=group(root)
  const stainless=localReflections(mat(0xd3c9b8,.23,.94))
  const trim=mat(0x171814,.73,.07)
  cyl(stand,stainless,-.027,.006,0,.091,.008,.091,32).scale.z=.72
  cyl(stand,trim,-.027,.0015,0,.087,.003,.087,32).scale.z=.72
  cyl(stand,trim,-.099,.024,0,.011,.028,.011,14)
  cyl(stand,stainless,-.099,.035,0,.012,.006,.012,16)
  if(canPaint())shade(stand,-.027,0,0,.254,.18,.74,.69)
  line(stand,stainless,[[-.099,.009,0],[-.099,.198,0],[-.099,.27,0],[-.09,.285,0],[0,.285,0]],.008,10,12)
  lathe(stand,stainless,[[0,.268],[.029,.268],[.032,.271],[.034,.286],
    [.032,.291],[.03,.293],[.026,.293],[.022,.291],[0,.291]],32)
  cyl(stand,trim,0,.268,0,.028,.004,.028,26)
  cyl(stand,trim,0,.294,0,.022,.004,.022,28)
  const light=new T.MeshBasicMaterial({color:0xfee7a0})
  cyl(stand,light,0,.296,0,.004,.001,.004,12)
  batch(stand)
  const server=group(root,0,.01,0)
  const coffee=filterServer(server)
  const cone=place(root,instrument('filterCone'),0,.114,0,-.79)
  const wet=filterPaper(cone)
  const nozzle=cyl(root,stainless,0,.263,0,.004,.013,.006,14)
  const drain=group(root)
  drain.name='Drawdown'
  const drip=stream(drain,0x451d09,.0017)
  const exit=vec(0,.114,0),landing=vec(0,.01,0)
  const shower=group(root)
  shower.name='Spiral pour'
  const run=stream(shower,0xece5da,.0038,true)
  const steamAt=vec(0,.188,0),start=vec(0,.258,0),end=vec(0,.178,0)
  const haze=steam(root,.03)
  const bed=vortex(root,.033,0x49210b,0xc58f56,45)
  return t=>{
    wet(.54*smooth(t,0,.19)+.46*smooth(t,.19,.68))
    const time=10*t
    const amount=smooth(t,0,.03)*(1-smooth(t,.67,.74))*(1-.95*smooth(t,.095,.145)*(1-smooth(t,.19,.23)))
    const radius=.019*(1-.68*smooth(t,.64,.71))
    start.x=end.x=nozzle.position.x=radius*cos(4*time)
    start.z=end.z=nozzle.position.z=radius*sin(4*time)
    run(start,end,time,amount,t)
    const volume=.09*smooth(t,.03,.22)+.91*smooth(t,.225,.99)
    landing.y=.01+coffee(volume)
    drip(exit,landing,time,smooth(t,.02,.07)*(1-smooth(t,.91,.99)),volume)
    haze(steamAt,time,.74-.41*t)
    bed(end.set(0,.175+.002*amount,0),time,.54*amount)
  }
}

function blend(root:T.Group,smoothie:boolean):Animate{
  // Follow the rounded square walls of the existing jar. Its original
  // transparent body is baked behind moving actors, so retain the rim
  // and wall reflections with the same portable glass batches.
  root.position.set(.961,.181,-.088)
  root.rotation.y=-.04
  const body=spin([[.001,.033],[.042,.033],[.046,.041],[.048,.057],[.058,.151],[.058,.156],[0,.155]],36,(p,a)=>{
    const d=(sin(a)**8+cos(a)**8)**(-.125)
    p.x*=d;p.z*=d
  })
  const paint=mat(0xffffff,.32)
  const mixture=shape(root,body,paint)
  const cover=place(root,instrument('blender'))
  for(const child of cover.children)child.visible=/glass|crystal|graduation/.test(child.name)
  const foam=vortex(root,.057,smoothie?0xab2152:0xc18853,smoothie?0xffb9cb:0xf3c89e,67)
  const top=vec(0,.157,0)
  const pieces=new T.InstancedMesh(new T.OctahedronGeometry(.004),mat(smoothie?0xe76b91:0x8e562a,.61),58)
  const seed=new T.Object3D()
  root.add(pieces)
  return (t,p,modifier)=>{
    paint.color.setHex(hex(drinkBlend(p,true,modifier).middle))
    const scale=modifier==='Light ice'?.85:1
    mixture.scale.y=scale
    mixture.position.y=.033*(1-scale)
    top.y=.033+.124*scale
    const time=3*t
    foam(top,time,1.25-.98*smooth(t,.86,1))
    for(let i=0;i<pieces.count;i++){
      const y=.061+.088*(.5+.5*sin(time*9+i*6.47))*scale
      const a=i*2*PI/9+time*7.4
      const r=(.048+(y-.061)*.118)*(sin(a)**8+cos(a)**8)**(-.125)
      seed.position.set(r*sin(a),y,r*cos(a))
      seed.scale.setScalar(1.55-t*1.29)
      seed.rotation.set(a,i,time+i)
      seed.updateMatrix()
      pieces.setMatrixAt(i,seed.matrix)
    }
    pieces.instanceMatrix.needsUpdate=true
  }
}

export function liveTea(actors:T.Group,g:Game,x:number,y:number,z:number,stirring:(ticket:string)=>boolean=()=>false){
  const root=group(actors,x,y,z,PI)
  root.name='Running drink station'
  const cache=new Map<string,{tool:T.Group;update:Animate}>()
  let last='',previous=-1,sample=-1,busy=false
  function sync(time=g.time){
    let tickets=''
    for(const o of g.orders)if(o.status==='making'&&o.bar){
      tickets+=o.id+(o.assigned!=='player'&&stirring(o.id)?'+/':'/')
    }
    if(!tickets&&!busy||tickets===last&&g.time===previous&&(sample===time||!busy))return false
    last=tickets
    sample=time
    previous=g.time
    let hot:boolean=false,cold:boolean=false
    const changed=busy
    busy=false
    for(const {tool} of cache.values())tool.visible=false
    for(const o of g.orders)if(o.status==='making'&&o.bar){
      for(const j of o.bar){
        if(g.time<j.from||g.time>=j.to)continue
        const kind=j.tool
        if(kind!=='filter'&&kind!=='tea'&&kind!=='whisk'&&kind!=='blend'&&kind!=='assemble')continue
        if(kind==='whisk'&&!j.lane&&stirring(o.id))continue
        const p=cupRecipe(g,o,j.cup)
        if(!p)continue
        const {stage,tap}:{stage:Stage,tap:'hot'|'cold'|'jug'}=kind==='assemble'
          ?doseStage(g,o,j,p,hot,cold):{stage:'combine',tap:'jug'}
        const key=kind+'-'+j.lane+(kind==='assemble'?'-'+tap:kind==='blend'||kind==='whisk'?'-'+p.base:'')
        let booking=cache.get(key)
        if(!booking){
          const tool=group(root)
          tool.name=key
          const update=kind==='tea'?steep(tool,j.lane):kind==='filter'?filter(tool):kind==='whisk'?whisk(tool,j.lane,p.base==='cocoa'):
            kind==='blend'?blend(tool,p.base==='smoothie'):dose(tool,j.lane,tap)
          booking={tool,update}
          cache.set(key,booking)
        }
        if(kind==='whisk'){
          // If the camera hides the server or the hands are still
          // arriving, keep the bowl on the same worktop as its pour.
          const front=!!o.assigned&&o.assigned!=='player'&&needsWand(p)&&!j.lane
          if(front){
            const right=g.equipment.espresso.level===2&&o.bar.some(k=>k.tool==='steam'&&k.cup===j.cup&&!k.lane)
            const center=right?.305:g.equipment.espresso.level===2?-.222:.008
            booking.tool.position.set(teaX-(barX+center),barY-teaY,teaZ-.388)
          }else booking.tool.position.set([0,-.187,.187][j.lane],0,.275)
        }
        if(kind==='assemble'){
          if(tap==='jug'){
            const at=assemblyPoint(o,j,p)
            booking.tool.position.set(teaX-at.x,at.y-teaY,teaZ-at.z)
          }
          if(tap==='hot')hot=true
          if(tap==='cold')cold=true
        }
        busy=true
        booking.tool.visible=true
        booking.tool.userData.order=o.id
        booking.tool.userData.cup=j.cup
        booking.update(T.MathUtils.clamp((time-j.from)/(j.to-j.from),0,1),p,cupRequest(o,j.cup),stage,!!o.assigned&&o.assigned!=='player')
      }
    }
    return changed||busy
  }
  return {sync,dispose(){
    root.traverse(m=>{if(m instanceof T.InstancedMesh)m.dispose()})
    dispose(root)
  }}
}
