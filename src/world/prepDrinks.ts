import * as T from 'three'
import {ball,cyl,group,mat,place,shape,vec} from './build'
import {spin} from './barGeometry'
import {instrument} from './prepTools'
import {hold} from './prepGrip'
import {steam,stream,vortex} from './prepFlow'
import {serving,shot,type PrepRecipe,type PrepShot,type PrepStep} from './prepStage'
import {drinkSurface,updateDrink} from './drink'
import {drinkBlend,hex} from './drinkLiquid'
import {vessel} from './drinkware'
import {crystalShape,iceMaterial} from './drinkIce'

const {sin,cos,PI}=Math
const smooth=T.MathUtils.smoothstep

// Rotate around the actual lip. The milk surface in a tilted pitcher stays
// horizontal in world space and meets the sloping wall of the jug.
function pourTool(s:PrepShot,water:boolean,color:number) {
  const pivot=group(s.live)
  if(water){
    const kettle=place(pivot,instrument('kettle'),.136,-.156,0)
    hold(kettle,'whisk',.104,.09,0,.76,.32)
  }else{
    const jug=place(pivot,instrument('pitcher'),.052,-.1117,0)
    hold(jug,'handle',.061,.066,0,.37)
  }
  const pool=new T.CircleGeometry(1,47)
  const liquid=shape(pivot,pool,mat(color,.265))
  if(water)liquid.visible=false
  const pos=pool.attributes.position
  liquid.frustumCulled=false
  return (tip:T.Vector3,amount:number)=>{
    pivot.position.copy(tip)
    const tilt=water?.12+.55*amount:.24+.607*amount
    pivot.rotation.set(0,.275,tilt,'YXZ')
    if(water)return
    const slope=Math.tan(tilt)
    const top=(1-amount)*.033
    for(let i=0;i<pos.count;i++){
      const a=2*PI*(i-1)/(pos.count-2)
      let r=i===0?0:.035
      // Two iterations solve the small taper correction on each radial.
      for(let j=0;j<2&&i;j++)r=.033+.0073*smooth((.052+r*cos(a))*slope+top,.016,.094)
      const x=.052+r*cos(a)
      pos.setXYZ(i,x,-x*slope-top,-r*sin(a))
    }
    pos.needsUpdate=true
    pool.computeVertexNormals()
  }
}

function cupStation(r:PrepRecipe,span:[number,number],high=false,base?:string) {
  const iced=r.product.temp==='iced'&&!base
  const x=-.029,z=.091,y=iced?.0278:0
  const s=shot('tea',[.015,iced?.148:high?.124:.098,z],[-.071,iced?.227:.305,.394],span)
  if(iced)place(s.still,instrument('scale'),x,0,z+.013)
  const cup=place(s.live,serving(r,base),x,y,z,-.17)
  return {s,cup,x,y,z}
}

export const pour:PrepStep=(r,step)=>{
  const p=r.product,hot=p.temp==='hot',tea=p.base.endsWith('-tea')
  const {s,cup,x,y,z}=cupStation(r,hot?[.324,.219]:[.345,.272])
  const water=tea||p.base==='americano'||p.base==='lemonade'||(p.base==='cold-brew'&&step.action==='pour')
  const flavor=step.action==='dose'||p.base==='chai'&&step.action==='pour'||p.base==='matcha-tonic'
  const milk=!water&&!flavor
  const color=water?0xb8d6dc:flavor?hex(drinkBlend(p).high)
    :r.order.modifier==='Oat milk'||p.milk==='oat'?0xf4ddbc:0xfff6dd
  const tip=vec(x,.2,z),impact=vec(x,0,z)
  const tool=pourTool(s,water,color)
  const run=stream(s.live,color,water?.0037:.0046,water)
  const plume=steam(s.live,.041)
  const rim=vessel(p).rim*.001+y
  const garnish=cup.getObjectByName('recipe-finish')
  const ice=cup.getObjectByName('floating-ice')
  s.pose=({time,fill,flow,finish})=>{
    const depth=milk?.25+.75*fill:flavor&&p.base!=='matcha-tonic'?.39*fill:.22+.78*fill
    const complete=fill>.78&&step.action==='finish'||finish>.52&&step.action==='pour'
    updateDrink(cup,depth,complete,time)
    if(garnish)garnish.scale.y=.05+.95*smooth(fill,.78,.94)
    if(ice&&step.action!=='finish')ice.visible=false
    impact.set(x+.009*sin(8*time)*(1-finish),y+drinkSurface(cup),z+.007*cos(time*4))
    const level=.111-.074*fill+.072*finish
    tip.set(impact.x+.009+.073*finish,rim+level,impact.z)
    tool(tip,(.74+.26*fill)*(1-finish))
    run(tip,impact,time,flow)
    plume(impact,time,hot?.53*fill:0)
  }
  return s
}

export const steep:PrepStep=r=>{
  const {s,cup,x,y,z}=cupStation(r,[.258,.184])
  const infuser=place(s.live,instrument('infusion'),x,y+.031,z,-.32)
  hold(infuser,'handle',0,.098,0,.26,.5*PI)
  const mist=steam(s.live,.04),steamAt=vec(x,.07,z)
  s.pose=({time,fill,finish})=>{
    updateDrink(cup,.86+.14*fill,finish>.48,time)
    infuser.position.y=.032+.006*sin(time*3.6)+finish*.093
    infuser.rotation.z=.071*sin(time*4.5)
    mist(steamAt,time,.74)
  }
  return s
}

export const dripper:PrepStep=(r,step)=>{
  const {s,cup,x,y,z}=cupStation(r,[.351,.295],true,'filter')
  const height=y+.088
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
    block.scale.setScalar(.001)
    block.renderOrder=9
    return block
  })
  const floating=cup.getObjectByName('floating-ice')
  s.pose=({time,fill,finish})=>{
    updateDrink(cup,.78+.22*fill,fill>.64,time)
    if(floating){
      floating.visible=fill>.28
      floating.scale.y*=smooth(fill,.18,.86)*(light?.53:1)
    }
    pivot.position.set(x+.009+.117*finish,.278+.037*finish+.005*sin(7*time),z)
    pivot.rotation.set(0,.16,.59+.39*fill-.67*finish,'YXZ')
    for(const [i,c] of cubes.entries()){
      const f=T.MathUtils.clamp((fill-.13)*1.91-i*.181,0,1)
      c.visible=f<1
      c.position.set(x+.008+(.011+.021*i/cubes.length)*(1-f)-.011*f,.29-.139*f*f,z+.011*sin(8*i+f))
      c.rotation.set(i+.18+f*2.4,i*2.3+.94*f,.4+i+f*1.4)
    }
  }
  return s
}

export const press:PrepStep=()=>{
  const s=shot('tea',[0,.052,.084],[.024,.21,.254],[.237,.158])
  const z=.084
  place(s.still,instrument('citrus'),0,0,z)
  const rind=mat(0xf5bf20,.65),pith=mat(0xfdf2bf,.55)
  const half=group(s.live,0,.043,z)
  const lemon=shape(half,new T.SphereGeometry(.039,40,19,0,2*PI,0,PI*.5),rind)
  lemon.scale.y=1.22
  cyl(half,pith,0,.001,0,.039,.003,.039,32)
  ball(half,rind,0,.047,0,.006).scale.y=.84
  const juice=cyl(s.live,mat(0xf7db76,.31),0,.01,z,.041,.003,.041,40)
  s.pose=({time,fill,finish})=>{
    half.position.y=.033+.005*cos(time*12)-.01*fill+.046*finish
    half.rotation.y=time*3.62
    half.rotation.z=.142*sin(time*7)
    juice.position.y=.01+.006*fill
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
  const liquid=shape(s.live,body,mat(hex(colors.middle),.327),x,.181,z)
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
