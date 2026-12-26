import * as T from 'three'
import {mat,random,type Point} from './build'
import type {StreetMesh} from './streetMesh'

const {PI,sin,cos}=Math

// A thin blade passes light from the opposite face. The ambient term
// keeps its outline visible under cloudy skies. The walking renderer
// recognizes the same shader in walkRender/surfaces and quick/surfaces.h.
export function translucentLeaves<M extends T.Material>(m:M){
  m.side=m.shadowSide=T.DoubleSide
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      #if defined(CAFE_SUN) || NUM_DIR_LIGHTS > 0
        float through = max(0., -dot(normal,directionalLights[0].direction));
        outgoingLight += diffuseColor.rgb * (.15 + .15*through*directionalLights[0].color);
      #endif
      #include <opaque_fragment>
    `)
  }
  return m
}

let veins:T.DataTexture|undefined
export function parallelVeins(){
  if(veins)return veins
  const w=96,h=224,rgba=new Uint8ClampedArray(w*h*4),rng=random(167)
  // Parallel veins on a 2–4 cm leaflet, with a lighter central rib.
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=Math.abs(i-(w-1)/2),rise=j/h
    const fiber=sin(x*1.637+rise*2.7)*11+cos(x*.866-rise*3.7)*9
    const fleck=rng()<.038?44*rng():0
    const l=162+fiber+20*rng()+(x<=1?76:x<=3?-23:x>46?19:0)+fleck
    const wear=x<=1?34:x>43?9:0
    rgba.set([l+wear,l,l-wear*2,255],(j*w+i)*4)
  }
  veins=new T.DataTexture(new Uint8Array(rgba.buffer),w,h)
  veins.generateMipmaps=true
  veins.minFilter=T.LinearMipmapLinearFilter
  veins.magFilter=T.LinearFilter
  veins.needsUpdate=true
  return veins
}

let map:T.DataTexture|undefined
export function branchingVeins(){
  if(map)return map
  const n=128,pixels=new Uint8ClampedArray(n*n*4),r=random(752)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const t=j/n,u=Math.abs(i/n-.5)
    const bands=sin((t-.11*u-.38*u*u)*43+(i<n/2?.28:0))
    const vein=u<.012?78:bands>.991?39:bands<-.93?-13:0
    const patina=sin(84*u+sin(18*t+41*u)*1.25)+sin(25*t+u*17)+sin(42*t-14*u)
    const variegation=patina+r()*.61>2.32
    const light=166+16*r()+6*patina+vein
    pixels.set([light+(variegation?68:0),light+(variegation?16:0),light-(variegation?46:0),255],(j*n+i)*4)
  }
  map=new T.DataTexture(new Uint8Array(pixels.buffer),n,n)
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

export function compost(stems:StreetMesh,soil:number,variant:number,rnd:()=>number,radius=.191){
  const bark=[0x3f291c,0x614422,0x271e16,0x41331f,0x8b7960,0x392112]
  const earth=random(4829+variant)
  // The soil surface has coarse, irregular grains that darken near the rim.
  let prev:Point[]=[]
  for(let j=0;j<=8;j++){
    const row:Point[]=[]
    for(let i=0;i<35;i++){
      const angle=(i+earth()*.72)*2*PI/35
      const r=.0001+radius*j/8+(!j||j===8?0:(earth()-.5)*.017)
      row.push([sin(angle)*r,soil+.007*earth()-.006*j/8,r*cos(angle)])
    }
    if(j)for(let i=0;i<35;i++){
      const k=(i+1)%35,tone=.81-.29*(j/8)**5
      stems.quad(earth()<.5?0x432e1e:0x322317,prev[i],row[i],row[k],prev[k],tone*(.47+earth()*.52),tone)
    }
    prev=row
  }
  for(let i=0;i<70;i++){
    const a=rnd()*2*PI,r=(radius-.009)*Math.sqrt(rnd()),d=.0026+.008*rnd()
    const p:Point=[r*sin(a),soil+.0015,r*cos(a)]
    stems.rod(bark[Math.floor(rnd()*bark.length)],p,[p[0]+d,p[1]+d*.7,p[2]],d,.001,3)
  }
}

export function drawStems(parent:T.Group,stems:StreetMesh,name:string){
  const barkFinish=mat(0xffffff,.81)
  stems.draw(parent,name,barkFinish,true)
  barkFinish.envMapIntensity=1
  barkFinish.fog=true
}
