import * as T from 'three'
import {mat,pbr,random} from './build'
import {hue,StreetMesh} from './streetMesh'
import {curbTrees,distant} from './streetTrees'
import {ramps,toe} from './streetCurb'

const half=Math.PI/2
const sidewalk=-.015, road=-.154

// Survey points in the local frame of each curb, centred at the zebra.
// The apron extends 15 cm into the street, with wings tapering into the granite.
const rampHalf=.675,flatHalf=.516
type Ramp={center:number,depth:number}
const south:Ramp={center:-7.55-ramps.south.center,depth:ramps.south.depth}
const north:Ramp={center:ramps.north.center+7.55,depth:ramps.north.depth}
const west:Ramp={center:6.45-ramps.west.center,depth:ramps.west.depth}
const east:Ramp={center:ramps.east.center-6.45,depth:ramps.east.depth}

// Local +z faces out to the street, away from the shops. At each turn
// the adjacent sidewalks meet under the curb instead of overlapping.
export function paving(g:T.Group) {
  const pavement=new StreetMesh(2.3),stone=new StreetMesh(1.85)
  const asphalt=new StreetMesh(3.2),iron=new StreetMesh()
  const rng=random(961)
  const gray=hue(0xdde5f3).clone().multiplyScalar(1.87)
  function walk(x:number,z:number,yaw:number,w:number,d:number,ramp?:Ramp) {
    pavement.frame(x,z,yaw)
    if(!ramp){pavement.floor(gray,0,sidewalk,d*.5,w,d,1.15,.32);return}
    const {center:u,depth}=ramp,l=u-rampHalf,r=u+rampHalf
    const left=u-flatHalf,right=u+flatHalf
    const top=d-depth,bottom=d+toe
    const y=-.148
    pavement.floor(gray,(l-w*.5)*.5,sidewalk,d*.5,w*.5+l,d,1.15,.32)
    pavement.floor(gray,(r+w*.5)*.5,sidewalk,d*.5,w*.5-r,d,1.15,.32)
    pavement.floor(gray,u,sidewalk,top*.5,r-l,top,1.13,.32)
    pavement.quad(gray,[left,y,bottom],[right,y,bottom],[right,sidewalk,top],[left,sidewalk,top],.724,1.08)
    pavement.quad(gray,[l,sidewalk,d],[left,y,bottom],[left,sidewalk,top],[l,sidewalk,top],.83,1.08)
    pavement.quad(gray,[right,y,bottom],[r,sidewalk,d],[r,sidewalk,top],[right,sidewalk,top],.83,1.08)
    // Ribbed warning band just above the slope.
    pavement.floor(0x867265,u,sidewalk+.002,top-.115,2*flatHalf,.226)
    for(let j=-7;j<=7;j++)pavement.floor(0xb49e86,u+j*.064,sidewalk+.006,top-.115,.027,.212)
  }
  walk(-7.9,-8,Math.PI,30.3,3.1,{...south,center:south.center-.35})
  walk(5,8,half,32,2.95)
  walk(7.25,-9.55,half,3.1,.7,{...west,center:west.center-16})
  walk(-7.55,-18.78,0,31,2.68,north)
  walk(5,-29.39,half,21.22,2.95)
  walk(16.72,6.45,-half,35.1,2.54,east)
  walk(28.36,-8,Math.PI,23.28,3.1)
  walk(16.72,-28.05,-half,23.9,2.54)
  walk(28.36,-18.78,0,23.28,2.68)

  function curb(x:number,z:number,yaw:number,span:number,ramp?:Ramp) {
    stone.frame(x,z,yaw)
    iron.frame(x,z,yaw)
    const count=Math.ceil(span/1.49), pitch=span/count
    for(let i=0;i<count;i++) {
      const midpoint=(i+.5)*pitch-span*.5
      let l=midpoint-pitch*.5+.007,r=midpoint+pitch*.5-.007
      if(ramp&&r>ramp.center-rampHalf&&l<ramp.center+rampHalf){
        if(l<ramp.center-rampHalf)r=ramp.center-rampHalf
        else if(r>ramp.center+rampHalf)l=ramp.center+rampHalf
        else continue
      }
      const u=(l+r)*.5,p=(r-l)*.5
      const tint=gray.clone().multiplyScalar(.783+.44*rng())
      stone.face(tint,u,-.083,.017,p*2,.125,.46,.91)
      stone.quad(tint,[u-p,-.021,.017],[u+p,-.021,.017],[u+p,-.006,0],[u-p,-.006,0])
      stone.floor(tint,u,-.006,-.087,p*2,.174)
      if(i%6===1&&p>.327) {
        iron.floor(0x181c1e,u,road+.012,.221,.577,.337)
        for(let j=-4;j<=4;j++) iron.floor(0x494745,u+j*.063,road+.018,.221,.019,.31)
      }
    }
    // Damp gutter with a soft transition into the lane surface.
    asphalt.frame(x,z,yaw)
    const gutter=(l:number,r:number)=>{
      iron.face(0x423d36,(l+r)*.5,-.081,0,r-l,.142)
      asphalt.floor(0xb3b7bb,(l+r)*.5,road+.008,.242,r-l,.485,1.12,.47)
    }
    if(ramp){
      gutter(-span*.5,ramp.center-rampHalf)
      gutter(ramp.center+rampHalf,span*.5)
    }else gutter(-span*.5,span*.5)
  }
  curb(-7.55,-11.1,Math.PI,31,south)
  curb(-7.55,-16.1,0,31,north)
  curb(7.95,6.45,half,35.1,west)
  curb(7.95,-28.05,half,23.9)
  curb(14.18,6.45,-half,35.1,east)
  curb(14.18,-28.05,-half,23.9)
  curb(27.09,-11.1,Math.PI,25.82)
  curb(27.09,-16.1,0,25.82)

  asphalt.frame(0,0)
  asphalt.floor(0xf1f7ff,6.5,road,-8,70,64)
  const chalk=hue(0xd5d6ce).clone().multiplyScalar(4.7)
  const ochre=hue(0xf2c878).clone().multiplyScalar(2.61)
  for(let i=-6;i<=6;i++){
    if(i!==-1 && i!==0)asphalt.floor(ochre,11.07,road+.012,-10.23+4.462*i,.083,2.17)
    if(i!==0 && i!==1)asphalt.floor(chalk,6.03+5.31*i,road+.012,-13.64,2.31,.079)
  }
  for(let i=0;i<7;i++){
    asphalt.floor(chalk,8.617+.82*i,road+.012,-9.79,.365,1.88)
    asphalt.floor(chalk,6.58,road+.012,-11.673-.63*i,1.81,.297)
  }
  // Iron grates, dark soil and a small rim under each trunk.
  for(const [x,,z] of [...curbTrees,...distant]) {
    const side=x>7&&x<15
    iron.frame(x,z,side ? half : 0)
    iron.floor(0x493d30,0,-.008,0,1.07,.68)
    for(const sign of [-1,1]){
      iron.floor(0x30312c,0,-.004,sign*.364,1.18,.057)
      iron.floor(0x30312c,sign*.556,-.004,0,.069,.682)
      for(let j=0;j<4;j++)iron.floor(0x33302b,sign*(.28+.068*j),-.002,0,.028,.684)
    }
  }
  asphalt.draw(g,'asphalt and lane paint',pbr('street-road',0xffffff,1,1,.53,.96))
  pavement.draw(g,'sidewalks',pbr('street-stone',0xffffff,1,1,.56,.94))
  stone.draw(g,'curbstones',pbr('street-stone',0xffffff,1,1,.47))
  iron.draw(g,'drains and tree wells',mat(0xffffff,.62,.179))
}
