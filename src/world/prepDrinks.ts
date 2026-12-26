import * as T from 'three'
import {housePour} from '../sim/pours'
import {vessel} from './drinkware'
import {milkPath,floatingMilk} from './pourMotion'
import {pitcherMilk} from './pitcherMilk'
import {coldLevels,coldLayers,transfer} from './coldPour'
import {group,mat,place,shape,vec} from './build'
import {dial} from './prepDial'
import {spin} from './barGeometry'
import {instrument} from './prepTools'
import {hold} from './prepGrip'
import {steam,stream,vortex} from './prepFlow'
import {serving,shot,type PrepRecipe,type PrepShot,type PrepStep} from './prepStage'
import {drinkSurface,updateDrink} from './drink'
import {drinkBlend,hex,liquidMap} from './drinkLiquid'
import {crystalShape,iceMaterial} from './drinkIce'

const {sin,cos,PI}=Math
const smooth=T.MathUtils.smoothstep

// Rotate around the actual lip. The milk surface in a tilted pitcher stays
// horizontal in world space and meets the sloping wall of the jug.
function pourTool(s:PrepShot,water:boolean,color:number) {
  const pivot=group(s.live)
  let pool:ReturnType<typeof pitcherMilk>|undefined
  if(water){
    s.carried='kettle'
    const kettle=place(pivot,instrument('kettle'),.136,-.156,0)
    hold(kettle,'whisk',.104,.09,0,.76,.32)
  }else{
    const jug=place(pivot,instrument('pitcher'),.052,-.1117,0)
    hold(jug,'handle',.061,.066,0,.37)
    pool=pitcherMilk(jug,color)
  }
  return (tip:T.Vector3,amount:number,raised=0)=>{
    pivot.position.copy(tip)
    const tilt=water?.12+.55*amount:.24+.607*amount+.203*raised
    pivot.rotation.set(0,.275,tilt,'YXZ')
    pool?.(tilt,amount)
  }
}

function cupStation(r:PrepRecipe,span:[number,number],high=false,base?:string) {
  const iced=r.product.temp==='iced'&&!base
  const x=-.029,z=.091,y=iced?.0278:0
  // Reserve the bench-scale digits below the glass, especially on a
  // wide screen where the text pane limits the vertical field of view.
  const height=iced?Math.max(.365,span[1]):span[1]
  const s=shot('tea',[.015,iced?.148:high?.124:.098,z],[-.071,iced?.227:.305,.394],[span[0],height])
  if(iced)place(s.still,instrument('scale'),x,0,z+.013)
  const cup=place(s.live,serving(r,base),x,y,z,-.17)
  if(iced)s.dial=dial(s.still,'scale',x,.02014,z+.072)
  return {s,cup,x,y,z}
}

// Color diffuses from the leaves over the course of the steep. Keep ice
// out of the mesh basket until it has been lifted clear of the glass.
function infusion(cup:T.Group){
  const side=cup.getObjectByName('liquid-column') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>|undefined
  const surface=cup.getObjectByName('liquid-surface') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const ice=cup.getObjectByName('floating-ice')
  return (strength:number)=>{
    if(ice)ice.visible=false
    if(side)side.material.opacity=.26+.28*strength
    surface.material.opacity=.22+.46*strength
  }
}

export const pour:PrepStep=(r,step)=>{
  const p=r.product,hot=p.temp==='hot',tea=p.base.endsWith('-tea')
  const {s,cup,x,y,z}=cupStation(r,hot?[.345,.242]:[.358,.287])
  s.center[1]+=hot?.016:.009
  const infuse=tea?infusion(cup):undefined
  const water=tea||step.liquid==='water'
  if(tea)place(s.live,instrument('infusion'),x,y+Math.max(.032,cup.userData.rim-.056),z,1.12)
  const concentrate=step.liquid==='concentrate'
  const milk=step.liquid==='milk'
  const levels=hot?undefined:coldLevels(p,r.order)
  const mix=hot?undefined:coldLayers(cup,p,step)
  const color=water?0xb8d6dc:concentrate?p.base==='chai'?0x80431e:0x451d09:step.liquid==='matcha'?hex(drinkBlend(p,true).high)
    :r.order.modifier==='Oat milk'||p.milk==='oat'?0xf4ddbc:0xfff6dd
  const tip=vec(x,.2,z),impact=vec(x,0,z)
  const tool=pourTool(s,water,color)
  const run=stream(s.live,color,water?.0037:.0046,water)
  const plume=steam(s.live,.041)
  const rim=cup.userData.rim+y
  const garnish=cup.getObjectByName('recipe-finish')
  const ice=cup.getObjectByName('floating-ice')
  const design=step.action==='finish'?housePour(p):undefined
  const mark=design&&design!=='plain'?design:undefined
  const profile=vessel(p,r.order.takeaway)
  const reveal=mark?floatingMilk(cup,mark):undefined
  if(mark){
    // Leave the handle to the right and look down into the milk. A
    // close view gives the last sweep room even on a phone.
    s.eye=[-.081,.401,.216]
    s.center=[x+.019,rim+.023,z-.002]
    s.span=[.271,.188]
  }
  s.pose=({time,fill,flow,finish})=>{
    if(mark){
      const stroke=milkPath(mark,profile,fill,finish,time)
      updateDrink(cup,stroke.depth,finish>.54,time)
      reveal?.(stroke.spread,stroke.stem)
      if(garnish)garnish.scale.y=.05+.95*smooth(finish,.54,.95)
      impact.set(stroke.x,0,stroke.z).applyQuaternion(cup.quaternion).add(cup.position)
      impact.y=y+drinkSurface(cup)
      tip.set(impact.x+.005+.092*stroke.away,y+stroke.height,impact.z)
      tool(tip,(.9+.1*fill)*(1-stroke.away),smooth(fill,.19,.42)*(1-stroke.away))
      tip.y+=.0018
      const strength=.83*stroke.pressure*(1-.72*smooth(finish,.018,.21))*(1-smooth(finish,.51,.65))
      run(tip,impact,time,strength)
      plume(impact,time,.29*fill*(r.order.takeaway?1-smooth(finish,.5,.84):1))
      return
    }
    const part=transfer(fill)
    const depth=levels?tea?(levels.ready-.02)*part:concentrate?levels.concentrate(part):levels.pour(part)
      :tea?.055+.925*fill:milk?(p.base==='chai'?.39+.61*part:.27+.73*part):concentrate?.39*part:.22+.78*fill
    const complete=hot&&(step.action==='finish'?finish>.29:water&&step.action==='pour'&&finish>.52)
    updateDrink(cup,depth,complete,time)
    mix?.(part)
    infuse?.(.35*fill)
    if(garnish)garnish.scale.y=.05+.95*smooth(fill,.78,.94)
    if(ice&&step.action!=='finish')ice.visible=false
    impact.set(x+(tea?-.012:.009*sin(8*time)*(1-finish)),y+drinkSurface(cup),z+.007*cos(time*4))
    const level=.111-.074*fill+.072*finish
    tip.set(impact.x+.009+.073*finish,rim+level,impact.z)
    tool(tip,(.74+.26*fill)*(1-finish))
    tip.y+=.0018
    run(tip,impact,time,flow)
    plume(impact,time,hot?.53*fill*(r.order.takeaway?1-smooth(finish,.5,.84):1):0)
  }
  return s
}

export const steep:PrepStep=r=>{
  const {s,cup,x,y,z}=cupStation(r,[.295,.209])
  s.eye=[-.156,.312,.382]
  const level=y+Math.max(.032,cup.userData.rim-.056)
  const infuse=infusion(cup),hot=r.product.temp==='hot'
  const ready=hot?1:coldLevels(r.product,r.order).ready
  const infuser=place(s.live,instrument('infusion'),x,level,z,1.12)
  hold(infuser,'handle',0,.098,0,.26,.5*PI)
  const mist=steam(s.live,.04),steamAt=vec(x,level+.04,z)
  s.pose=({time,fill,finish})=>{
    updateDrink(cup,ready-.02*(1-transfer(fill)),hot&&finish>.48,time)
    infuse(.35+.65*fill)
    infuser.position.y=level+.006*sin(time*3.6)+finish*.093
    infuser.position.x=x+.121*smooth(finish,.59,.96)
    infuser.rotation.z=.071*sin(time*4.5)
    mist(steamAt,time,.74*(r.order.takeaway?1-smooth(finish,.5,.84):1))
  }
  return s
}

export const dripper:PrepStep=(r,step)=>{
  const {s,cup,x,y,z}=cupStation(r,[.351,.295],true,'filter')
  const height=y+cup.userData.rim
  const bloom=step.action==='brew'
  const cone=place(s.still,instrument('filterCone'),x,height,z,.12)
  const tip=vec(x,.251,z),impact=vec(x,height+.06,z)
  const tool=pourTool(s,true,0xd5e9de)
  const run=stream(s.live,0xdce6de,.00365,true)
  const mist=steam(s.live,.04)
  const foam=vortex(s.live,.033,0x532610,0xcea76c,74)
  s.pose=({time,fill,flow,finish})=>{
    updateDrink(cup,bloom?.13*fill:.14+.86*fill,finish>.62,time)
    const r=.019*(1-finish)
    impact.set(x+r*sin(time*4),height+.061,z+r*cos(time*4))
    tip.set(impact.x+.011+.047*finish,height+.175+.014*cos(time*2),impact.z)
    tool(tip,(.83+.117*fill)*(1-finish))
    run(tip,impact,time,flow)
    const center=cone.position.clone()
    center.y+=.061
    mist(center,time,.57)
    foam(center,time,.53*flow)
  }
  return s
}

export const ice:PrepStep=r=>{
  const {s,cup,x,z}=cupStation(r,[.331,.308])
  const pivot=group(s.live)
  s.carried='scoop'
  const scoop=place(pivot,instrument('scoop'),.044,.018,0)
  hold(scoop,'handle',.078,-.01,0,.18,PI*.5)
  const light=r.order.modifier==='Light ice'
  const frost=iceMaterial()
  frost.vertexColors=true
  frost.color.setHex(0xacc7cb)
  frost.transparent=true
  frost.opacity=.786
  frost.depthWrite=false
  // The crystal shader evaluates fracture lines in millimeters.
  const crystal=crystalShape(true).scale(22,24,23)
  const cubes=Array.from({length:light?3:6},()=>{
    const block=shape(s.live,crystal,frost)
    block.name='falling-cube'
    block.scale.setScalar(.001)
    block.renderOrder=9
    return block
  })
  const floating=cup.getObjectByName('floating-ice')
  const levels=coldLevels(r.product,r.order)
  s.pose=({time,fill,finish})=>{
    // Only displace liquid as the falling cubes reach the surface.
    let entered=0
    for(let i=0;i<cubes.length;i++){
      const falling=T.MathUtils.clamp((fill-.13)*1.91-i*.181,0,1)
      const f=Math.max(falling,smooth(finish,.105+.049*i,.509+.029*i))
      entered+=smooth(f,.81,1)
    }
    const fraction=entered/cubes.length
    updateDrink(cup,levels.ice(fraction),finish>.73,time)
    if(floating){
      floating.visible=entered>.001
      floating.scale.y*=Math.sqrt(fraction)
    }
    pivot.position.set(x+.009+.117*finish,.278+.037*finish+.005*sin(7*time),z)
    pivot.rotation.set(0,.16,.59+.39*fill-.67*finish,'YXZ')
    for(const [i,c] of cubes.entries()){
      // A very early tap still empties the scoop before the lid lands.
      const falling=T.MathUtils.clamp((fill-.13)*1.91-i*.181,0,1)
      const f=Math.max(falling,smooth(finish,.105+.049*i,.509+.029*i))
      c.visible=f<1
      c.position.set(x+.008+(.011+.021*i/cubes.length)*(1-f)-.011*f,.29-.139*f*f,z+.011*sin(8*i+f))
      c.rotation.set(i+.18+f*2.4,i*2.3+.94*f,.4+i+f*1.4)
    }
  }
  return s
}

export const blend:PrepStep=r=>{
  const x=.961,z=-.088
  const s=shot('tea',[x,.327,z],[.163,.141,.593],[.42,.375])
  const colors=drinkBlend(r.product)
  const body=spin([[.001,.033],[.042,.033],[.046,.041],[.048,.057],[.058,.151],[.058,.156],[0,.155]],64,(p,a)=>{
    const factor=(sin(a)**8+cos(a)**8)**(-1/8)
    p.x*=factor;p.z*=factor
  })
  const mix=mat(0xffffff,.386)
  mix.map=liquidMap(r.product,colors,r.detail)
  const liquid=shape(s.live,body,mix,x,.181,z)
  // Reapply the transparent jar highlights in front of the moving mix.
  const cover=place(s.live,instrument('blender'),x,.181,z,-.04)
  for(const child of cover.children)child.visible=/glass|crystal/.test(child.name)
  liquid.rotation.y=-.04
  const whirl=vortex(s.live,.057,hex(colors.top),hex(colors.low),152)
  const top=vec(x,.339,z)
  const seeds=new T.InstancedMesh(new T.OctahedronGeometry(.004),mat(hex(colors.high),.71),125)
  const transform=new T.Object3D()
  s.live.add(seeds)
  s.pose=({time,fill,finish})=>{
    whirl(top,time,(1-.87*finish)*1.37)
    for(let i=0;i<seeds.count;i++) {
      const level=.061+.088*(.5+.5*sin(time*9+i*6.47))
      const radius=.048+(level-.061)*.118
      const a=i*2.038+time*7.4
      const d=radius*(sin(a)**8+cos(a)**8)**(-1/8)
      transform.position.set(x+sin(a)*d,.181+level,z+cos(a)*d)
      transform.scale.setScalar(1.43-fill*1.18)
      transform.rotation.set(a,i,time+i)
      transform.updateMatrix()
      seeds.setMatrixAt(i,transform.matrix)
    }
    seeds.instanceMatrix.needsUpdate=true
  }
  return s
}


// Pour straight from the graduated blender jar. The thick mix settles on
// the downhill side as the jug rotates around its pouring lip.
export const pourBlend:PrepStep=r=>{
  const {s,cup,x,y,z}=cupStation(r,[.528,.362])
  s.center[0]+=.028
  s.center[1]+=.024
  s.carried='blender'
  const jar=place(s.live,instrument('blender'))
  hold(jar,'whisk',.114,.155,0,.47)
  const blend=drinkBlend(r.product)
  const mix=mat(0xffffff,.46)
  mix.map=liquidMap(r.product,blend,r.detail)
  mix.side=T.DoubleSide
  const profile=Array.from({length:25},(_,i):[number,number]=>[.042+.026*i/24,.031+.224*i/24])
  const body=spin([[0,.031],...profile,[0,.254]],40,(v,a)=>{
    const width=(sin(a)**8+cos(a)**8)**(-1/8)
    v.x=v.x*width-.014*Math.max(0,-sin(a))**34*smooth(v.y,.21,.254)
    v.z*=width
  })
  const volume=shape(jar,body,mix)
  volume.frustumCulled=false
  const position=body.attributes.position
  const rest=position.clone()
  const rim=cup.userData.rim+y
  const lip=vec(-.087,.256,0),tip=vec(0,0,0),impact=vec(x,0,z)
  const syrup=stream(s.live,hex(blend.high),.0087)
  const garnish=cup.getObjectByName('recipe-finish')
  s.pose=({time,fill,flow,finish})=>{
    updateDrink(cup,fill,fill>.855,time)
    if(garnish)garnish.scale.y=.03+.97*smooth(fill,.78,1)
    impact.y=y+drinkSurface(cup)
    tip.set(x+.011+.115*finish,rim+.083-.033*fill+.062*finish,z+.003*sin(5*time))
    const tilt=(.994+.397*fill)*(1-.52*finish)
    jar.rotation.set(0,.21,tilt,'YXZ')
    jar.position.copy(lip).applyQuaternion(jar.quaternion).negate().add(tip)
    volume.visible=finish<.935
    for(let i=0;i<position.count;i++){
      const dx=rest.getX(i),dy=rest.getY(i)
      const plane=(lip.y-dy)/Math.tan(.98+.391*fill)+lip.x+.014-.025*finish
      const radius=.042+.026*(dy-.031)/.224
      const lipPull=.014*smooth(dy,.21,.254)
      const low=-radius-lipPull
      const width=T.MathUtils.clamp((plane-low)/(radius-low),.047*(1-finish),1)
      // Contract each section on the low side, including the spout. At
      // shallow levels the last dribble also narrows across the rim.
      const breadth=smooth(width,.003,.24)
      position.setXYZ(i,low+(dx-low)*width,dy,rest.getZ(i)*breadth)
    }
    position.needsUpdate=true
    body.computeVertexNormals()
    tip.y+=.002
    syrup(tip,impact,time,flow)
  }
  return s
}
