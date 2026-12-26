// Chasen, chawan, chashaku and a sieve. Dimensions in millimeters.
import * as THREE from 'three'
import { Fixture, origin, patch, silver, spin, steel, turn, type XYZ } from './barGeometry.ts'
import { seeded } from './barMaterials.ts'
import { cloth, powder } from './barTools.ts'

const bamboo = 0xe7af5f
const clay = 0xe9d3b1

function whisk(k:Fixture) {
  // The narrower top of the ceramic holder rests between the two rows of
  // tines, maintaining the splayed form of the whisk while it dries.
  k.shadow([0,.32,0],103,103)
  k.lathe('glaze',0xadb490,origin,[
    [0,4],[26,2],[26,0],[31,0],[33,3],[39,9],[43,19],[43,25],
    [40,35],[33,42],[27,45],[21,51],[17,66],[15,77],[10,77],[9,49],[0,46],
  ],36)
  k.ring('satin',0xb38f6b,[0,2,0],31,1.5,32)
  k.portable('whisk',()=>whiskBrush(k))
}

export function whiskBrush(k:Fixture) {
  k.lathe('wood',bamboo,origin,[
    [15,108],[16,111],[16.2,121],[17.7,123],[17.8,126],[17,127],[17.3,153],[17.6,160],
    [17,162],[14.2,162],[13.6,161],[13.4,126],[0,125],
  ],32)
  k.ring('satin',0xb46e34,[0,123,0],17,.95)
  const random = seeded(373)
  for(let i=0;i<60;i++) {
    const a = turn*(i+random()*.095)/60
    const spread = 38+random()*1.9
    const tint = new THREE.Color(bamboo).multiplyScalar(.69+random()*.58)
    k.at(origin,[0,a,0],()=>{
      // Outer splints bend inward at their feathered ends.
      k.tube('satin',tint,[
        [15,114,0],[16,107,0],[21,94,.2],[32,73,.6],[spread,57,.8],[36,49,1.1],[30,44,1.2],
      ],.77,14,5)
      if (!(i%2)) k.tube('satin',0xeac065,[
        [12,112,0],[11,104,.3],[8,97,.4],[5,91,.6],[5,70,.7],
      ],.75,6,4)
    })
  }
  // Black cotton binding.
  for(let i=0;i<4;i++) k.ring('dry',0x2b1c12,[0,108+i*.85,0],16.4-i*.19,.79,32)
}

export function bowl(k:Fixture,filled=true) {
  k.shadow([0,.25,0],161,161)
  k.ring('satin',0xc29875,[0,2,0],39,2)
  const deform = (p:THREE.Vector3,a:number)=>{
    const pour = Math.max(0,Math.sin(a))**42
    const neck = THREE.MathUtils.smoothstep(p.y,50,81)
    const ripple = .64*Math.sin(7*a+.28)+.51*Math.cos(3*a-.2)
    const thumb = 1 + .012*Math.cos(3*a+p.y*.043)
    p.z *= thumb
    p.x = p.x*thumb + neck*pour*17
    p.y += neck*(ripple-6.2*pour)
  }
  const body = spin([
    [0,4],[35,4],[38,2],[41,2],[44,7],[54,12],[62,19],[67,28],[70,39],
    [71,52],[72,72],[73,78],[72,81],[69,82],[67,81],[66,78],[65,61],
    [64,42],[61,31],[54,20],[47,15],[39,12],[0,12],
  ],64,deform)
  k.put('glaze',clay,body)
  // Iron slip gathers on the exposed ridge of the pouring lip.
  k.put('glaze',0xb78858,spin([[72.8,79],[72.2,81.2],[69,82.3],[66.8,81.2]],64,deform))

  if(!filled)return
  // A shallow pool below the rim, a thin meniscus and a fringe of bubbles.
  k.lathe('glossy',0x809445,[0,32,0],[[62,1.6],[57,.75],[48,0],[0,0]],40)
  const random = seeded(7199)
  const bead = new THREE.OctahedronGeometry(1)
  for (let i=0; i<216; i++) {
    const a = turn*random()
    const d = 59*(1-.63*random()**5)
    const r = .37+random()*1.22
    k.put('ceramic',0xb3bc6b,bead.clone().scale(r,r*.5,r),
      [d*Math.sin(a),31.95+Math.max(0,d-47)*.09,d*Math.cos(a)])
  }
}

// A curved bamboo scoop cut from the wall of a tube. Two thin surfaces
// and rolled edges preserve its hollow section from both sides.
export function scoop(k:Fixture) {
  const point = (u:number,v:number):XYZ => {
    const tip = Math.max(0,(u-.785)/.215)
    const w = 3.9 + 1.9*tip
    const bend = .64*Math.sin(turn*u) + 1.45*Math.exp(-(((u-.51)/.035)**2))
    const y = 1.9 + 25*tip**2 + bend + .07*(2*v-1)**2*w
    return [(u-.5)*169-tip**3*(4+4*(2*v-1)**2),y,(.5-v)*w*2]
  }
  k.put('wood',bamboo,patch(36,5,point))
  k.put('wood',0xd39847,patch(36,4,(u,v)=>{
    const [x,y,z] = point(u,1-v)
    return [x,y-1.25,z]
  }))
  for(const v of [0,1]) {
    const edge = Array.from({length:20},(_,i)=>point(i/19,v))
    k.tube('satin',bamboo,edge,.65,24,5)
  }
  k.shadow([0,.25,0],174,16,true)
}

export function teaTin(k:Fixture) {
  k.shadow([0,.3,0],119,119)
  k.lathe('steel',0xe6d1bd,origin,[
    [0,2],[37,1],[40,1],[41,4],[41,44],[40,46],[40,49],[40,55],
    [39,56],[38,55],[38,43],[36,42],[0,42],
  ],38)
  for(const y of [2,44,55]) k.ring('chrome',silver,[0,y,0],y===55?39:41,1.3,34)
  k.cylinder('dry',0x78841e,[0,44,0],38.8,6,36)
  powder(k,[0,47,0],38.6,0x8a9c1f)
  const rand = seeded(8889)
  for(let i=0;i<106;i++) {
    const d = 43+rand()**2*17, a = .55+rand()*1.93
    const r = .23+rand()*.61
    k.put('dry',0x778720,new THREE.OctahedronGeometry(r).scale(1,.5,1),[d*Math.sin(a),r*.5,d*Math.cos(a)])
  }
  // Lid resting against the tin with one edge touching the worktop.
  k.at([-75,26.2,17],[0,.18,.67],()=>{
    k.lathe('steel',0xe4ccb9,origin,[
      [40,.6],[41,.1],[42,.8],[42,13],[40,15],[36,15],[35,14],[0,14],
    ],32)
    k.ring('chrome',silver,[0,1,0],41.7,.94)
    k.ring('gloss',0xf0d9ae,[0,14,0],38,.63,32)
  })
  k.shadow([-107,.28,23],39,83)
}

export function sieve(k:Fixture) {
  k.ring('steel',silver,origin,32,2.25,40,origin)
  k.ring('chrome',steel,[0,0,2.1],32,.85,36,origin)
  k.tube('chrome',silver,[[-5,-31,0],[-4,-66,0],[-3.5,-149,0],[0,-154,0],[4,-149,0],[5,-31,0]],1.87,23)
  k.tube('chrome',silver,[[-6,31,0],[-5,41,0],[4,41,0],[6,31,0]],1.44,9)
  // Fine crossing wires follow two offset domes to form the mesh.
  for(let axis=0;axis<2;axis++) for(let i=-17;i<=17;i++) {
    const x = i*1.79, span=Math.sqrt(32**2-x**2)
    const p = Array.from({length:8},(_,j):XYZ=>{
      const y = (j/7-.5)*2*span, depth=(32**2-x**2-y**2)*.016
      return axis ? [x,y,depth+.17] : [y,x,depth-.17]
    })
    k.tube('nickel',0xc5b396,p,.25,8,4)
  }
}

function utensilCup(k:Fixture) {
  k.shadow([0,.25,0],102,102)
  k.lathe('glaze',clay,origin,[
    [0,3],[32,1],[34,0],[36,2],[39,7],[41,13],[41,91],[40,97],
    [39,99],[36,99],[35,97],[35,13],[0,11],
  ],26)
  k.ring('glaze',0xc29c73,[0,98,0],38,1.43)
  for(const [x,z,a,h] of [[3,6,.36,152],[-9,-15,.095,169],[11,-6,-.14,147]]) {
    k.at([x,15,z],[.05,.24,a],()=>{
      k.rod('wood',bamboo,origin,[0,h,0],3.6)
      k.put('wood',0xf6bf70,spin([
        [3,h-19],[6,h-8],[9,h+7],[10,h+18],[8,h+27],[5,h+31],[0,h+32],
      ],15,(p)=>{
        p.z = p.z*.34 + .013*p.x**2
      }))
    })
  }
  k.at([42,148,12],[-.16,-.23,-.31],()=>sieve(k))
}

export function matchaTools(k:Fixture) {
  k.at([-327,0,106],origin,()=>whisk(k))
  k.at([-476,0,102],[0,-.79,0],()=>bowl(k))
  k.at([-384,0,269],[0,.57,0],()=>scoop(k))
  k.at([-426,0,211],origin,()=>teaTin(k))
  k.at([-567,0,-43],[0,-.087,0],()=>utensilCup(k))
  cloth(k,[-617,0,176],.016)
}
