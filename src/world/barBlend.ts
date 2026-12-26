// Cold station and blender. All measurements in millimeters.
import * as THREE from 'three'
import {
  Fixture, bakelite, brass, origin, patch, plate, right, rubber, silver, spin,
  steel, turn, warm, type XYZ, type Profile,
} from './barGeometry.ts'
import { seeded } from './barMaterials.ts'

function blenderBase(k:Fixture) {
  for(const x of [-66,66]) for(const z of [-76,76]) k.cylinder('rubber',rubber,[x,8,z],12,16,14)
  k.shadow([0,.28,0],235,252,true)
  k.put('rubber',rubber,plate(183,209,27,21,4),[0,24,0],[-right,0,0])
  k.put('enamel',0x2c302c,plate(189,217,131,23,7),[0,98,0],[-right,0,0])
  k.put('steel',steel,plate(180,206,4,25,1),[0,163,0],[-right,0,0])
  k.put('rubber',rubber,plate(174,198,9,25,2),[0,168,0],[-right,0,0])
  // Cooling slots, rubber jug guides and motor coupling.
  for (const side of [-1,1]) {
    for(let i=0;i<8;i++) {
      k.box('rubber',0x0c0c0b,[94.4*side,53+i*8,0],[1,5,142],.4)
      k.box('satin',0x2c2d2b,[95*side,56+i*8,0],[2,1.8,142],.7)
    }
    for(const z of [-54,54]) {
      k.box('rubber',0x171718,[side*56,182,z],[22,32,24],4)
      k.box('rubber',0x282724,[side*56,194,z],[21,12,23],3)
    }
  }
  k.cylinder('rubber',0x191919,[0,176,0],49,12,36)
  k.cylinder('nickel',steel,[0,184,0],32,11)
  k.at([0,101,115],[-.165,0,0],()=>{
    k.put('enamel',0x171716,plate(161,83,18,10,3))
    k.put('controls',0xffffff,new THREE.PlaneGeometry(155,75),[0,0,9.32])
    k.lathe('chrome',silver,[0,-4,7],[[20,0],[22,3],[22,6],[20,7],[18,7]],28,[right,0,0])
    k.lathe('enamel',0x232322,[0,-4,7],[[19,2],[18,24],[17,25],[0,25]],34,[right,0,0])
    for(let i=0;i<28;i++) {
      const a = turn*i/28
      k.box('satin',0x383838,[18.2*Math.sin(a),-4+18.2*Math.cos(a),22],[1.3,1.3,17],0,[0,0,-a])
    }
    k.box('nickel',silver,[-7,3,32],[2,15,1],0,[0,0,.76])
    for(const x of [-56,56]) {
      k.cylinder('nickel',steel,[x,-3,12],10,5,6,[right,0,0])
      k.ring('rubber',rubber,[x,-3,14.5],5,1.3,15,origin)
      const y = .22*x-3
      k.rod('chrome',silver,[x,-3,14],[x,y,34],3.85)
      k.put('chrome',silver,new THREE.SphereGeometry(4.8,10,6),[x,y,34])
    }
    k.cylinder('light',warm(2),[-42,-3,10],1.68,1.25,10,[right,0,0])
  })
}

function blade(k:Fixture) {
  k.cylinder('chrome',silver,[0,37,0],12,16,20)
  k.cylinder('steel',steel,[0,47,0],6,7,6)
  for(let i=0;i<4;i++) {
    const y = i%2 ? 3 : 17
    k.at([0,42,0],[0,i*right,0],()=>{
      k.box('steel',steel,[16,y*.19,0],[28,1.6,12],.42,[.11,0,.036*y])
      k.box('chrome',silver,[33,y*.6,0],[15,1.1,9],.3,[.22,.11,.066*y])
    })
  }
}

export function blenderJar(k:Fixture,closed:boolean) {
  const wall=(p:THREE.Vector3,a:number)=>{
    // A rounded square section resists spinning. Four ridges lead liquids
    // toward the blade. Draw the pouring lip out of one edge of the jar.
    const factor = (Math.sin(a)**8 + Math.cos(a)**8)**(-1/8)
    const lip = Math.max(0,-Math.sin(a))**34 * THREE.MathUtils.smoothstep(p.y,210,254)
    p.x = p.x*factor - 14*lip
    p.z *= factor
  }
  const section=(profile:Profile)=>spin(profile,48,wall)
  k.put('rubber',rubber,section([[41,1],[44,2],[45,6],[46,22],[45,25],[0,25]]))
  k.put('steel',steel,section([[46,20],[47,21],[47,25],[46,27],[39,28]]))
  k.put('glass',0xecf4f0,section([
    [0,25],[42,25],[46,27],[48,36],[50,58],[71,226],[73,249],[74,255],[73,257],
    [70,257],[69,255],[68,230],[47,55],[44,38],[38,29],[0,29],
  ]))
  k.put('crystal',silver,section([[73,247],[75,248],[75,252],[73,254],[70,254]]))
  for (let i=0;i<4;i++) k.at(origin,[0,right*i,0],()=>{
    k.tube('crystal',steel,[[36,34,40],[39,70,46],[50,193,63],[56,227,65]],3.3,9,6)
  })
  k.put('graduation',0xffffff,patch(8,16,(u,v)=>{
    const x = (u-.5)*37
    return [x,57+v*165,50.8+v*20.635]
  }))
  blade(k)
  k.tube('crystal',silver,[[67,224,0],[90,224,0],[110,217,0],[114,195,0],
    [114,97,0],[107,81,0],[92,78,0],[53,86,0]],11.1,26,12)
  k.lathe('enamel',0x252523,[114,0,0],[[10,94],[13,99],[13,117],[12,179],[14,197],[10,202]],18)
  if (closed) {
    k.put('rubber',0x242424,section([
      [58,248],[69,249],[71,257],[76,259],[77,264],[77,273],[74,276],[70,277],[66,281],[30,281],[27,280],
    ]))
    k.put('satin',0x30302e,section([[76,265],[78,266],[78,270],[76,271]]))
    k.cylinder('enamel',rubber,[0,282,0],31,8)
    k.lathe('crystal',silver,[0,283,0],[[25,0],[25,21],[28,23],[28,27],[25,30],[0,30]],22)
    k.box('glass',silver,[0,315,0],[43,9,9],3)
  }
}

function shaker(k:Fixture,pos:XYZ,closed:boolean) {
  k.at(pos,origin,()=>{
    k.shadow([0,.24,0],113,113)
    k.lathe('steel',steel,origin,[
      [0,2],[28,0],[32,1],[34,5],[45,151],[45,157],[44,158],[43,157],[43,152],[32,7],[0,6],
    ],34)
    k.ring('chrome',silver,[0,156,0],44.6,1.1,32)
    if (closed) {
      k.lathe('gloss',silver,origin,[
        [41,152],[43,157],[45,159],[46,162],[46,171],[44,177],[37,184],[28,188],[25,193],[25,207],
      ],34)
      k.ring('nickel',steel,[0,166,0],46,.82,28)
      k.lathe('steel',silver,origin,[[25,199],[28,201],[28,225],[25,229],[0,230]],26)
    }
  })
}

function citrusBoard(k:Fixture) {
  k.put('wood',0xc48a55,plate(270,153,16,13,2),[0,8,0],[-right,0,0])
  k.shadow([0,.21,0],315,174,true)
  // Slices with a soft white pith ring and inset radial fruit segments.
  for(let i=0;i<4;i++) k.at([-83+i*19,20+i*3.6,12-i*6],[.03,.28*i,.084*i],()=>{
    k.cylinder('glaze',0x709340,origin,28,6.5,30)
    k.cylinder('dry',0xedebb5,[0,3.36,0],26.2,.72,30)
    for(let j=0;j<9;j++) {
      k.put('glossy',j%2?0xbfd96b:0xd2e579,new THREE.RingGeometry(2,24.3,5,1,turn*j/9+.02,turn/9-.047),[0,3.9,0],[-right,0,0])
    }
  })
  for(const [x,z,a,r] of [[44,-7,1.15,32],[86,24,.48,27]]) {
    k.put('glaze',0x699942,new THREE.SphereGeometry(r,25,16).scale(1,1.21,1),[x,r+17,z],[right,a,0])
  }
}

function mint(k:Fixture) {
  k.shadow([0,.2,0],101,101)
  k.lathe('glaze',0xe2cbaa,origin,[
    [0,1],[29,0],[33,3],[36,32],[42,81],[42,85],[40,87],[37,86],[36,79],[32,45],[0,42],
  ],28)
  const random = seeded(6633)
  for(let i=0;i<16;i++) {
    const angle=turn*i/16
    const extent=24+random()*39, h=121+random()*56
    k.at(origin,[0,angle,0],()=>{
      k.tube('satin',0x769234,[[1,44,0],[extent*.33,93,1],[extent,h,0]],1.27,7,5)
      for(let j=0;j<3;j++) {
        const a = j*2.09+random()*.27
        const size=17+random()*26
        k.at([extent*(1-j*.17),h-14*j,0],[0,a,.48-random()*.96],()=>{
          const leaf = (u:number,v:number):XYZ=>{
            const width = .347*Math.sin(Math.PI*u)**.76
            const z = (1-2*v)*width*size*(1-.047*Math.cos(u*63))
            return [size*u,8*Math.sin(u*3.94)+.15*Math.abs(z),z]
          }
          k.put('satin',i%3?0x487b31:0x7e9b31,patch(16,4,leaf))
          k.put('dry',0x8da749,patch(10,2,(u,v)=>leaf(1-u,v)))
          k.tube('dry',0x94b84c,[0,.2,.4,.6,.78,.96].map(u=>leaf(u,.5)),.43,7,4)
        })
      }
    })
  }
}

export function blendTools(k:Fixture) {
  k.at([961,0,-88],[0,-.04,0],()=>{
    blenderBase(k)
    k.at([0,181,0],origin,()=>k.portable('blender',()=>blenderJar(k,true)))
  })
  k.at([1212,0,-146],[0,.11,0],()=>{
    k.shadow([0,.25,0],164,164,true)
    k.put('rubber',0x302f2c,plate(133,139,7,9,2),[0,3.5,0],[-right,0,0])
    k.at([0,6,0],origin,()=>blenderJar(k,false))
  })
  shaker(k,[680,0,-8],true)
  shaker(k,[793,0,49],false)
  k.shadow([675,.31,165],67,67)
  k.lathe('copper',brass,[675,0,165],[
    [23,0],[25,0],[24,5],[13,39],[12,43],[15,46],[14,48],
    [12,49],[29,107],[28,110],[26,109],[10,52],[0,52],
  ],25)
  k.ring('chrome',silver,[675,108,165],28,1.35)
  k.at([990,0,180],[0,.08,0],()=>citrusBoard(k))
  k.at([1248,0,136],origin,()=>mint(k))
}
