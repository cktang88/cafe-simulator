import * as T from 'three'
import {stamp} from './brand'
import {ball,canvasTex,cyl,group,lathe,mat,shade,shape} from './build'
import {panel} from './merchSurface'
import {vessel,type Vessel} from './drinkware'
import {hold} from './prepGrip'
import type {PrepRecipe,PrepShot} from './prepStage'
import type {Brand} from '../sim'

// Wrap the café's actual seal around a tapered cup. Mapping arc length at
// each height avoids stretching the lower half of the print on small cups.
export function labelCup(cup:T.Group,v:Vessel,brand:Brand){
  const size=Math.min(47,(v.rim-v.floor)*.68)
  const label=mat(0xfffbea,.78)
  if(typeof document!=='undefined'){
    const light=new T.Color(brand.color).getHSL({h:0,s:0,l:0}).l>.64
    label.map=canvasTex(384,384,c=>{
      c.fillStyle=light?'#32251a':'#fff7e6'
      c.beginPath();c.arc(192,192,127.5,0,2*Math.PI);c.fill()
      stamp(c,brand,192,192,120)
    })
    label.alphaTest=.48
  }
  const spot=panel(cup,label,26,5,(u,w)=>{
    const y=v.floor+(v.rim-v.floor)*.52+size*(w-.5)
    const r=v.radius((y-v.floor)/(v.rim-v.floor))+(v.clear?1.1:.83)
    const a=(u-.5)*size/r
    return [r*Math.sin(a),y,r*Math.cos(a)]
  },{print:(u,v)=>[u,v]})
  spot.scale.setScalar(.001)
  spot.name='cup-seal'
  spot.renderOrder=8
}

function lidProfile(g:T.Group,v:Vessel,dome:boolean){
  const rim=v.radius(1)*.001
  const r=rim+.0032
  const clear=v.clear||dome
  const plastic=clear?new T.MeshPhysicalMaterial({
    color:0xe8f2f4,roughness:.117,metalness:.14,specularIntensity:1.2,
    transparent:true,opacity:.21,depthWrite:false,side:T.DoubleSide,
  }):mat(0x272427,.48)
  const profile=[
    [r-.003,-.003],[r-.001,-.003],[r,-.0024],[r,-.0017],[r-.00058,-.001],
    [r-.00045,.0013],[r-.00089,.0022],[r-.0015,.0028],[r-.0051,.0032],
  ]
  if(clear){
    const h=dome?.042:.009
    for(let j=0;j<=16;j++){
      const a=j*Math.PI/36
      profile.push([(r-.006)*Math.cos(a),.0034+h*Math.sin(a)])
    }
    profile.push([.005,.003+h],[.0048,.001+h])
  }else{
    profile.push([r-.006,.004],[r-.0076,.0147],[r-.0086,.0154],
      [r-.0132,.0155],[r-.0144,.0147],[r-.0152,.0104],[r-.016,.0093],
      [r-.018,.0082],[.007,.0082],[0,.0081])
  }
  const cover=lathe(g,plastic,profile,64)
  cover.renderOrder=10
  if(clear){
    const edge=plastic.clone()
    edge.opacity=.53
    for(const [radius,y] of [[r-.00064,.0008],[r-.0017,.0022],[.0052,dome?.045:.012]]){
      const band=shape(g,new T.TorusGeometry(radius,.00058,6,56),edge,0,y,0)
      band.rotation.x=Math.PI/2
      band.renderOrder=11
    }
  }else{
    const vent=mat(0x090707,.75)
    const opening=ball(g,vent,0,.01555,r-.0109,.00157)
    opening.scale.set(2.67,.27,.78)
    cyl(g,vent,0,.00848,-.016,.00082,.00048,.00082,14)
    g.rotation.y=-.69
  }
}

// A matching cap rests beside the open cup until the last action. Leave it
// on the tray when a group head or a dripper still sits directly overhead.
export function finishTakeaway(s:PrepShot,r:PrepRecipe){
  const cup=s.live.getObjectByName('cup-seal')?.parent
  if(!cup)return
  const p=r.product
  const profile=vessel(p,true)
  const iced=p.temp==='iced'
  const dome=p.topping==='cream'||!p.topping&&(p.base==='frappe'||p.base==='cocoa')
  const overhead=s.station==='bar'||p.base==='filter'&&!iced
  const carrier=group(s.live)
  carrier.name='lid'
  lidProfile(group(carrier),profile,dome)
  const dockX=cup.position.x-(iced?.128:overhead?.088:.103)
  const dockY=s.station==='bar'?cup.position.y:0
  const dockZ=cup.position.z+(s.station==='bar'?.025:-.026)
  const base=dockY+.00315
  carrier.position.set(dockX,base,dockZ)
  const shadow=typeof document!=='undefined'?shade(s.live,dockX,dockY,dockZ,.122,.122,.59,.68):null
  if(overhead)return
  const glove=group(carrier)
  glove.scale.x=-1
  const fingers=hold(glove,'press',0,dome?.035:.026,0,1.16,Math.PI/2,dome?-.154:-.307)
  const smooth=T.MathUtils.smoothstep
  const pose=s.pose
  const level=cup.position.y+profile.rim*.001
  s.pose=m=>{
    pose(m)
    const f=fingers?m.finish:Number(m.finish===1)
    const grip=smooth(f,.003,.237),up=smooth(f,.235,.623)
    const over=smooth(f,.523,.84),snap=smooth(f,.837,.931),away=smooth(f,.918,1)
    const reach=1-grip+away
    glove.visible=reach<.995
    glove.position.set(-.257*reach,.145*reach,.046*reach)
    carrier.position.set(dockX+(cup.position.x-dockX)*over,
      base+(level-base+.026)*up-.026*snap,dockZ+(cup.position.z-dockZ)*over)
    carrier.rotation.z=.135*Math.sin(Math.PI*over)
    if(shadow)shadow.material.opacity=.59*(1-up)
  }
}
