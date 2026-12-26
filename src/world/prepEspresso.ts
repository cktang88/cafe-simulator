import * as T from 'three'
import {espressoSpout,espressoTrayY} from './barMachine'
import {place,vec,plane,canvasTex} from './build'
import {updateDrink,drinkSurface} from './drink'
import {instrument} from './prepTools'
import {hold} from './prepGrip'
import {grains,mound,steam,stream,vortex} from './prepFlow'
import {serving,shot,type PrepShot,type PrepStep} from './prepStage'

function display(g:T.Group) {
  if(typeof document==='undefined')return (_grams:number)=>{}
  const map=canvasTex(168,88,()=>{})
  const window=plane(g,new T.MeshBasicMaterial({map}),-.4805,.218,.0724,.043,.023,0,.04)
  window.castShadow=false
  const ctx=(map.image as HTMLCanvasElement).getContext('2d')!
  let last=''
  return (grams:number)=>{
    const text=grams.toFixed(1)
    if(text===last)return
    ctx.fillStyle='#191817';ctx.fillRect(0,0,168,88)
    ctx.fillStyle='#dbfeff';ctx.font='600 52px monospace';ctx.textAlign='right'
    ctx.fillText(text,138,61)
    ctx.font='500 22px sans-serif';ctx.fillText('g',158,61)
    map.needsUpdate=true
    last=text
  }
}

function teaTray(s:PrepShot,z:number,matcha=true) {
  s.center[1]+=.014
  s.still.position.y=s.live.position.y=.014
  place(s.still,instrument('teaTray'),0,0,z)
  if(matcha)place(s.still,instrument('teaTin'),-.126,0,z+.035,-1.32)
  place(s.still,instrument('bambooScoop'),.121,0,z+.004,1.32)
}

export const weigh:PrepStep=(r,step)=>{
  const x=-.481,y=.108,z=.064
  const s=shot('bar',[x,.145,z],[.088,.226,.273],[.214,.151])
  const basket=place(s.still,instrument('basket'),x,y,z)
  const ground=r.order.modifier==='Decaf'?0x703518:0x371b0a
  const bed=mound(s.live,ground,.029,.0178)
  bed.position.copy(basket.position)
  bed.position.y+=.003
  const fall=grains(s.live,ground,298,.00084,.008)
  const source=vec(x,.144,.04)
  const digits=display(s.live)
  s.pose=({time,fill,flow,measure})=>{
    digits(measure??(step?.target??18)*fill)
    bed.scale.y=.12+.94*fill
    fall(source,bed.position.y+.012*bed.scale.y,time,flow)
  }
  return s
}

export const extract:PrepStep=r=>{
  const {x,y,z}=espressoSpout
  const s=shot('bar',[x,.164,z],[.141,.099,.368],[.319,.197])
  const p=r.product
  const shotOnly=p.temp==='iced'||p.base==='americano'
  const cup=place(s.live,serving(r,shotOnly?'espresso':undefined),x,espressoTrayY+.0002,z,-.17)
  const demitasse=shotOnly||p.base==='espresso'
  const milk=!!(p.ingredients.milk||p.ingredients.oat)
  const pair=[-1,1].map(sign=>({
    sign,start:vec(x+.025*sign,y,z),end:vec(x+(demitasse?.014:.021)*sign,.11,z),
    run:stream(s.live,0xa74a10,.0021),
  }))
  const mist=steam(s.live,.03),surface=vec(x,0,z)
  s.pose=({time,fill,flow})=>{
    const depth=demitasse?fill:milk?.27*fill:.54*fill
    updateDrink(cup,depth,false,time)
    surface.y=cup.position.y+drinkSurface(cup)
    for(const {run,start,end,sign} of pair){
      end.y=surface.y+.0004
      end.z=z+.001*Math.cos(15.7*time+sign)
      run(start,end,time+.13*sign,flow)
    }
    mist(surface,time,.57*fill)
  }
  return s
}

export const steamMilk:PrepStep=r=>{
  const x=.329,z=.206
  const s=shot('bar',[x,.165,z],[.074,.282,.253],[.231,.174])
  const jug=place(s.live,instrument('pitcher'),x,.087,z,-.78)
  hold(jug,'handle',.061,.066,0,1.47)
  const swirl=vortex(s.live,.036,r.order.modifier==='Oat milk'?0xe5c399:0xf1dfc5,0xfffaf3,144)
  const haze=steam(s.live,.045),surface=vec(0,0,0)
  const up=vec(0,1,0),axis=up.clone()
  s.pose=({time,fill,finish})=>{
    const lift=1-finish
    const roll=.036*lift*Math.sin(3.1*time)
    const turn=-.78+.051*lift*Math.cos(2.25*time)
    jug.rotation.set(-.028+roll,turn,.037-roll*.59,'YXZ')
    jug.position.set(x+.0027*Math.cos(2*time),.087+.0013*Math.sin(1.75*time),z+.0025*Math.sin(2*time))
    // Follow the center of the tilted jug at the current milk level,
    // keeping the actual free surface horizontal.
    axis.copy(up).applyQuaternion(jug.quaternion)
    surface.copy(jug.position).addScaledVector(axis,.061+fill*.019)
    swirl(surface,time,1.17-.99*finish,1-.068*fill)
    haze(surface,time,(.67+.61*fill)*(1-.68*finish))
  }
  return s
}

export const sift:PrepStep=()=>{
  const z=.074
  const s=shot('tea',[.018,.082,z],[.026,.327,.263],[.319,.222])
  teaTray(s,z)
  place(s.still,instrument('bowl'),0,0,z)
  const sieve=place(s.live,instrument('sieve'),0,.159,z)
  sieve.rotation.set(Math.PI/2,-1.47,0,'YXZ')
  hold(sieve,'handle',0,-.109,-.001,0)?.rotation.set(-Math.PI/2,1.72,Math.PI/2,'XYZ')
  const powder=0x547022
  const inSieve=mound(s.live,powder,.024,.016)
  const bed=mound(s.live,powder,.04,.014)
  bed.position.set(0,.0127,z)
  const fall=grains(s.live,powder,455,.00071,.021)
  const source=vec(0,0,0)
  s.pose=({time,fill,flow,finish})=>{
    const shake=.011*Math.sin(26*time)*(1-finish)
    sieve.position.set(shake,.155+.003*Math.cos(18*time)+finish*.047,z+.002*Math.sin(13*time))
    sieve.rotation.y=-1.47+.026*Math.sin(19*time)
    source.copy(sieve.position)
    source.y-=.015
    inSieve.position.copy(source)
    inSieve.scale.set(1-.47*fill,1-.92*fill,1-.47*fill)
    bed.scale.y=fill
    fall(source,.018,time,flow)
  }
  return s
}

export const whisk:PrepStep=r=>{
  const z=.064
  const s=shot('tea',[0,.063,z],[-.063,.352,.246],[.278,.21])
  teaTray(s,z,r.product.base!=='cocoa')
  place(s.still,instrument('bowl'),0,0,z)
  const brush=place(s.live,instrument('whisk'))
  hold(brush,'whisk',0,.143,0,1.23)
  const cocoa=r.product.base==='cocoa'
  const swirl=vortex(s.live,.0617,cocoa?0x6e3014:0x48691b,cocoa?0xe8ad72:0x9cb350,187)
  const mist=steam(s.live,.044),surface=vec(0,.034,z)
  s.pose=({time,fill,finish})=>{
    const energy=1-.94*finish
    const side=Math.sin(time*21.3)*.015*energy
    brush.position.set(side-.007,-.021+.003*Math.cos(time*28)+.027*finish,z+.012*Math.sin(time*11.3)*energy)
    brush.rotation.set(-.29+.053*Math.sin(14*time),.05*Math.cos(time*7),-.28-.083*Math.cos(21.3*time))
    surface.y=.034+fill*.003
    swirl(surface,time,.68*energy)
    mist(surface,time,.39)
  }
  return s
}
