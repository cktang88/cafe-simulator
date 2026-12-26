import * as T from 'three'
import {mat,pbr,random} from './build'
import {hue,StreetMesh} from './streetMesh'
import {curbTrees,distant} from './streetTrees'

const half=Math.PI/2
const sidewalk=-.015, road=-.154

// Local +z faces out to the street, away from the shops. At each turn
// the adjacent sidewalks meet under the curb instead of overlapping.
export function paving(g:T.Group) {
  const pavement=new StreetMesh(2.3),stone=new StreetMesh(1.85)
  const asphalt=new StreetMesh(3.2),iron=new StreetMesh()
  const r=random(961)
  const gray=hue(0xdde5f3).clone().multiplyScalar(1.87)
  function walk(x:number,z:number,yaw:number,w:number,d:number) {
    pavement.frame(x,z,yaw)
    pavement.floor(gray,0,sidewalk,d*.5,w,d,1.15,.32)
  }
  walk(-7.55,-8,Math.PI,31,3.1)
  walk(5,8,half,32,2.95)
  walk(-7.55,-18.78,0,31,2.68)
  walk(5,-29.39,half,21.22,2.95)
  walk(16.72,6.45,-half,35.1,2.54)
  walk(28.36,-8,Math.PI,23.28,3.1)
  walk(16.72,-28.05,-half,23.9,2.54)
  walk(28.36,-18.78,0,23.28,2.68)

  function curb(x:number,z:number,yaw:number,span:number) {
    stone.frame(x,z,yaw)
    iron.frame(x,z,yaw)
    const count=Math.ceil(span/1.49), pitch=span/count
    for(let i=0;i<count;i++) {
      const u=(i+.5)*pitch-span*.5,p=pitch*.5-.007
      const tint=gray.clone().multiplyScalar(.783+.44*r())
      stone.face(tint,u,-.083,.017,p*2,.125,.46,.91)
      stone.quad(tint,[u-p,-.021,.017],[u+p,-.021,.017],[u+p,-.006,0],[u-p,-.006,0])
      stone.floor(tint,u,-.006,-.087,p*2,.174)
      if(i%6===1) {
        iron.floor(0x181c1e,u,road+.012,.221,.577,.337)
        for(let j=-4;j<=4;j++) iron.floor(0x494745,u+j*.063,road+.018,.221,.019,.31)
      }
    }
    iron.face(0x423d36,0,-.081,0,span,.142)
    // Damp gutter with a soft transition into the lane surface.
    asphalt.frame(x,z,yaw)
    asphalt.floor(0xb3b7bb,0,road+.008,.242,span,.485,1.12,.47)
  }
  curb(-7.55,-11.1,Math.PI,31)
  curb(-7.55,-16.1,0,31)
  curb(7.95,6.45,half,35.1)
  curb(7.95,-28.05,half,23.9)
  curb(14.18,6.45,-half,35.1)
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
