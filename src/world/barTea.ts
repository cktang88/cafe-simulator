import * as THREE from 'three'
import {
  Fixture, bakelite, brass, origin, patch, path, right, rubber, silver, spin,
  steel, turn, vanilla, warm, walnut, type XYZ,
} from './barGeometry.ts'
import { chilledRail } from './barRail.ts'
import { tumbler } from './barMachine.ts'
import { seeded } from './barMaterials.ts'
import { glassJar, paperCups, scale, syrups } from './barTools.ts'

function kettle(k:Fixture) {
  // Low induction base, power switch and indicator.
  k.shadow([0,.24,0],201,201)
  k.lathe('enamel',bakelite,origin,[
    [0,0],[65,0],[69,3],[75,4],[76,6],[76,19],[75,21],[72,22],[0,22],
  ],44)
  k.ring('rubber',rubber,[0,3,0],67,2,32)
  k.cylinder('rubber',rubber,[0,23,0],62,6,36)
  k.at([-20,13,72],[0,-.26,0],()=>{
    k.put('enamel',0x39312d,new THREE.CapsuleGeometry(3.8,15,3,10),[0,0,2],[0,0,right])
    k.cylinder('light',warm(3.1),[5,0,5.7],1.54,.73,12,[right,0,0])
  })
  k.portable('kettle',()=>pourKettle(k))
}

export function pourKettle(k:Fixture) {
  // Stamped stainless body, rolled bottom, neck and vented lid.
  k.lathe('steel',0xdfdcd6,origin,[
    [61,24],[67,24],[70,25],[71,27],[71,31],[69.8,32],[68,32.5],
    [68,33],[71,34],[72,37],[71,47],[57,103],[48,146],[47,153],[46,155],[43,155],[43,151],
  ],56)
  k.ring('nickel',silver,[0,32,0],69.3,1.24,48)
  k.ring('rubber',rubber,[0,155,0],45,1.33,48)
  k.lathe('gloss',0xf0e8dc,origin,[
    [44,156],[46,156],[47,157],[47,159],[46,160],[26,163],[9,164],[0,164],
  ],48)
  for (let i=0;i<3;i++) {
    const a = i*.16+.75
    k.cylinder('rubber',rubber,[33*Math.sin(a),162.1,33*Math.cos(a)],1.39,1.04,10)
  }
  k.cylinder('chrome',brass,[0,166,0],10,6,22)
  k.lathe('wood',walnut,origin,[
    [10,168],[12,171],[17,174],[19,178],[19,182],[17,184],[0,185],
  ],26)
  // Rolled lip at the end of the formed tube.
  const neck:XYZ[]=[
    [-64,54,0],[-80,59,0],[-94,73,0],[-99,91,0],[-103,131,0],[-110,146,0],[-119,153,0],[-129,156,0],[-136,156,0],
  ]
  k.tube('gloss',silver,neck,6.17,34,14)
  k.lathe('nickel',steel,[-136,156,0],[[6.18,-3],[6.31,-.7],[5.98,.13],[5.1,.1],[4.7,-.6],[4.68,-6]],24,[0,0,right])
  k.cylinder('rubber',0x171312,[-132,156,0],4.9,1,16,[0,0,right])
  k.lathe('chrome',silver,[-66,54,0],[[13,-5],[11,0],[9,3],[6,6]],18,[0,0,1.28])
  k.at([52,128,0],[0,0,.2],()=>{
    k.box('chrome',steel,origin,[8,38,24],3)
    k.rod('gloss',steel,[0,4,0],[25,-1,0],9.8,22)
  })
  k.put('wood',walnut,path([
    [76,132,0],[86,132,0],[92,127,0],[100,104,0],[119,52,0],[123,39,0],
  ],13.1,23,16).scale(1,1,.87))
  k.cylinder('gloss',0xc9b39a,[77,132,0],12.8,5,22,[0,0,right])
  k.put('wood',walnut,new THREE.SphereGeometry(13.1,18,10).scale(1,.84,.87),[123,39,0])
}

function towelDish(k:Fixture) {
  k.shadow([0,.31,0],92,92)
  k.lathe('glaze',0xd3b58f,origin,[
    [0,3],[23,0],[26,1],[29,5],[36,11],[40,19],[42,31],[41,34],
    [39,34],[38,31],[35,20],[28,12],[20,8],[0,8],
  ],26)
  // Loose towel folds bunch up against the inside of the dish.
  const fold = (u:number,v:number):XYZ=>{
    const h = Math.sin(7*u+v*4)+Math.cos(15*v-3*u)
    const seam = Math.cos(v*39+u*6+1.3*h)
    const lift = Math.sin(u*Math.PI)*Math.sin(v*Math.PI)
    return [(u-.5)*57+2*h,22+(25+7*h)*lift+seam*6,(.5-v)*54+h*2+seam*1.6]
  }
  k.put('cloth',vanilla,patch(27,39,fold))
  for (const v of [.14,.19]) {
    k.put('cloth',0x8f7552,patch(28,4,(i,j)=>{
      const [x,y,z]=fold(i,v+.019*j)
      return [x,y+.46,z]
    }))
  }
  for (const v of [0,1]) {
    k.put('cloth',0xd9bf9b,patch(17,4,(i,j)=>{
      const [x,y,z]=fold(v===1?1-i:i,v)
      return [x,y-.4+1.8*j,z+(1-2*v)*j]
    }))
  }
}

export function iceScoop(k:Fixture) {
  const shell = (u:number,v:number,r:number):XYZ=>{
    const a = Math.PI*(v-.5)
    return [(u-.5)*95+(1-u)*6*Math.cos(a),-r*Math.cos(a),r*Math.sin(a)]
  }
  k.put('gloss',steel,patch(8,20,(u,v)=>shell(u,v,26.5)))
  k.put('steel',steel,patch(8,20,(u,v)=>shell(u,1-v,25)))
  for(const v of [0,1]) k.rod('chrome',silver,shell(0,v,26),shell(1,v,26),1.3)
  for(const u of [0,1]) {
    const rim = Array.from({length:14},(_,i)=>shell(u,i/13,26))
    k.tube('chrome',silver,rim,1.25,14,6)
  }
  for(const side of [-1,1]) {
    k.put('steel',steel,patch(2,20,(u,v)=>shell(1,side===1?v:1-v,26*u)))
  }
  k.lathe('gloss',silver,[47,-10,0],[
    [11,-1],[12,2],[10,6],[7,9],[8,26],[9,70],[10,77],[8,82],[0,82],
  ],20,[0,0,-right])
  k.ring('nickel',steel,[117,-10,0],9,.72,16,[0,0,right])
}

function iceWell(k:Fixture,raised:boolean) {
  if(!raised)k.shadow([0,.22,0],272,204,true)
  const bin = spin([
    [70,0],[77,1],[79,4],[80,8],[82,66],[83,67],[84,69],[84,70],[83,72],[81,72],[79,71],[77,67],[76,39],[0,37],
  ],72,(p,a)=>{
    const rounded = (Math.sin(a)**12+Math.cos(a)**12)**(-1/12)
    p.z *= rounded
    p.x *= rounded*1.5
  })
  k.put('steel',steel,bin)
  k.box('crystal',0xd6e4eb,[0,44,0],[212,9,141],3)
  const random = seeded(7445)
  // Two loose layers of hand-cut ice. A few trapped cloudy inclusions
  // stay visible through their glossier transparent shells.
  for(let layer=0;layer<2;layer++) for(let i=-4;i<=4;i++) for(let j=-2;j<=2;j++) {
    const h = 21+random()*7
    const pos:XYZ = [i*24.3+(random()-.5)*6,57+layer*19+random()*6,26.1*j+(random()-.5)*6]
    if(layer && pos[0]>45 && pos[2]<18) continue
    const tint = new THREE.Color(0xe3f2ff).multiplyScalar(.77+.41*random())
    const angles:XYZ = [.32-random()*.59,random()*1.53,.45-random()*.9]
    k.box('ice',tint,pos,[23,h,24],3.1,angles)
    if(random()<.32) k.put('crystal',0xe4eeef,new THREE.IcosahedronGeometry(h*.39),pos,angles)
  }
  k.at([19,108,-3],[0,.14,.66],()=>k.portable('scoop',()=>iceScoop(k)))
}

function cutCrystal(k:Fixture,base:XYZ) {
  const bands = Array.from({length:7},(_,i):[number,number]=>[33+i*1.14,8+i*11])
  const glass = spin([[31,0],[33,1],...bands,[41,76],[41,82],[40,83],[39,82]],44,(p,a,i)=>{
    if (i<2 || i>8) return
    const d = 1+.047*Math.cos(a*11+Math.PI*(i%2))
    p.x *= d
    p.z *= d
  })
  k.put('glass',silver,glass,base)
  k.lathe('crystal',silver,base,[[0,1],[32,1],[33,4],[33,9],[0,9]],26)
  k.ring('crystal',silver,[base[0],base[1]+82,base[2]],40,1.28,28)
  k.shadow([base[0],.24,base[2]],83,83)
}

function glassware(k:Fixture) {
  for(let i=0;i<4;i++) {
    const x = -513-i*86
    const z = -243-(i%2)*14
    k.shadow([x,.27,z],90,90)
    for (let level=0;level<(i===0 || i===3 ? 2 : 3);level++)
      tumbler(k,[x,.15+32*level,z],81,36)
    cutCrystal(k,[x-4,0,z+94])
  }
}

function teaShelf(k:Fixture) {
  for(let i=0;i<4;i++) {
    const x = -919-i*122
    const z = -215-(i%2)*17
    glassJar(k,[x,0,z],i,'leaves')
    // Spring clips and folded wire catches on the tea jars.
    k.ring('chrome',steel,[x,122,z],43,1.52,28)
    k.ring('gloss',brass,[x,145,z],40.4,1.35)
    k.tube('chrome',steel,[
      [x-12,145,z+38],[x-10,118,z+47],[x-11,103,z+50],[x,102,z+50],
      [x+11,103,z+50],[x+10,118,z+47],[x+12,145,z+38],
    ],1.24,14)
    k.rod('nickel',silver,[x-13,115,z+50],[x+13,115,z+50],2.2)
  }
  paperCups(k,[-1287,0,51],16)
  paperCups(k,[-1172,0,52],11,false)
  paperCups(k,[-1232,0,153],8)
}

export function teaTools(k:Fixture,level=0) {
  k.at([436,0,124],[0,-.19,0],()=>kettle(k))
  k.at([309,0,24],[0,.43,0],()=>towelDish(k))
  syrups(k,[533,0,-213],6)
  if(level)chilledRail(k,level===2)
  k.at([-318,level?45:0,-226],origin,()=>iceWell(k,!!level))
  scale(k,[-819,0,118],-.073)
  glassware(k)
  teaShelf(k)
}
