// Reusable counter tools. Coordinates and profile radii are in millimeters.
import * as THREE from 'three'
import {
  bakelite, brass, Fixture, origin, patch, path, plate, right, rubber, silver, spin,
  steel, turn, vanilla, type XYZ,
} from './barGeometry.ts'
import { seeded } from './barMaterials.ts'

export function pitcher(k:Fixture,pos:XYZ,angle=0,large=false,grounded=true) {
  k.at(pos,[0,angle,0],()=>{
    const h = large?133:109, width=large?49:42
    // The pouring lip is drawn out of the upper wall, then the profile folds
    // back through the mouth and down to the inside floor of the jug.
    const profile = spin([
      [0,0],[width-6,0],[width-3,1],[width,4],[width,13],[width-2,h*.4],[width-7,h*.77],
      [width-8,h-5],[width-7,h-1],[width-7.5,h],[width-8.5,h],[width-9,h-1],[width-9.3,h-6],
      [width-8,h*.77],[width-3.2,h*.4],[width-1.2,13],[width-2,6],[width-6,2],[0,2],
    ],44,(p,a)=>{
      const spout = Math.max(0,-Math.sin(a))**14
      const pull = THREE.MathUtils.smoothstep(p.y,.57*h,h)
      p.x -= 17*spout*pull
      p.y += 2.7*spout*pull
    })
    k.put('gloss',0xe4dbcd,profile)
    const handle = path([
      [width-8,h-10,0],[width+12,h-10,0],[width+21,h-17,0],
      [width+19,h*.59,0],[width+14,h*.32,0],[width+8,h*.25,0],[width-2,h*.22,0],
    ],1.65,23,8)
    handle.scale(1,1,4.6)
    k.put('steel',silver,handle)
    if(grounded)k.shadow([0,.4,0],width*2.8,width*2.8)
    if (large) {
      k.cylinder('ceramic',0xfcf2e3,[0,28,0],width-2,29,32)
      k.ring('ceramic',vanilla,[0,42,0],width-3.5,.85,32)
    }
  })
}

export function syrups(k:Fixture,pos:XYZ,count=4) {
  const colors = [0xa85a12,0x52240f,0xc18825,0x752420,0x9e5d29,0xe8be73]
  const random = seeded(8910+count)
  k.at(pos,origin,()=>{
    const length = count*68+15
    k.put('copper',brass,plate(length,88,12,8,1.4),[0,6,0],[-right,0,0])
    k.put('satin',0x543628,plate(length-8,79,3,6),[0,12.2,0],[-right,0,0])
    k.shadow([0,.2,0],length*1.23,109,true)
    for(const side of [-1,1]) {
      k.box('gloss',brass,[0,24,side*42],[length-11,26,3],1)
      k.box('gloss',brass,[side*(length/2-2),24,0],[3,26,76],1)
    }
    for(let i=0;i<count;i++) {
      k.at([(i-(count-1)*.5)*68,13.5,0],[0,(random()-.5)*.54,0],()=>{
        k.lathe('glass',0xf9f3d6,origin,[
          [25,1],[28,1],[30,6],[30,126],[29.5,134],[28,139],[25,144],[18,149],
          [14,154],[12,158],[12,176],[13,178],
        ],22)
        k.ring('crystal',0xd8c4a0,[0,6,0],28,2,20)
        k.ring('glass',silver,[0,131,0],29,1,24)
        // A paper band wraps the bottle, its side edges following the
        // cylinder. Each flavour uses one cell of the same printed sheet.
        const label=patch(10,2,(u,v)=>{
          const a=(u-.5)*1.7
          return [30.24*Math.sin(a),54+v*43,30.24*Math.cos(a)]
        })
        const uv=label.attributes.uv
        for(let j=0;j<uv.count;j++)uv.setXY(j,(i%3+.002+uv.getX(j)*.996)/3,
          (1-Math.floor(i/3)+.002+uv.getY(j)*.996)/2)
        k.put('labels',0xffffff,label)
        const liquid = 82 + 49*random()
        k.lathe('syrup',colors[i%colors.length],origin,[
          [0,7],[23,7],[27,10],[28,14],[28,liquid-1],[27,liquid],[0,liquid],
        ],22)
        k.ring('syrup',colors[i%colors.length],[0,liquid,0],27.4,1,20)
        k.cylinder('crystal',0xf3d590,[0,(liquid+182)/2,0],3.5,182-liquid,10)
        k.lathe('copper',brass,origin,[
          [12,174],[16,174],[16,177],[15,178],[15,201],[14,202],[8,202],[7,205],[5,207],
        ],22)
        k.rod('gloss',brass,[0,205,0],[0,245,0],4.2,10)
        k.ring('nickel',brass,[0,242,0],9,1.3,16)
        k.cylinder('steel',brass,[0,248.5,0],11,13,18)
        k.tube('copper',brass,[[5,249,0],[16,249,0],[33,248,1],[39,246,2],[41,241,2]],3.1,10)
        k.cylinder('rubber',rubber,[41,241,2],2.2,1,10)
      })
    }
  })
}

export function scale(k:Fixture,pos:XYZ,yaw=0) {
  k.at(pos,[0,yaw,0],()=>{
    k.shadow([0,.25,0],191,200,true)
    k.put('rubber',rubber,plate(147,159,15,12,2.2),[0,9,0],[-right,0,0])
    k.put('enamel',0x282728,plate(145,155,4,12,1.2),[0,17.6,0],[-right,0,0])
    k.put('rubber',0x171615,plate(137,117,8,7,1.65),[0,23,-15],[-right,0,0])
    for (let i=0;i<19;i++) k.box('rubber',0x292725,[0,27,-65+5.6*i],[121,1.3,3.4])
    k.put('display',0xffffff,new THREE.PlaneGeometry(115,24),[0,19.85,59],[-right,0,0])
  })
}

export function cloth(k:Fixture,pos:XYZ,angle=0,tint=0xd9c6a6) {
  k.at(pos,[0,angle,0],()=>{
    const warp=(u:number,v:number):XYZ=> {
      const fold = Math.sin(v*22+u*4)*1.7 + Math.sin(v*37-u*7)*.85
      return [(u-.5)*111 + .5*Math.sin(v*21), 22.5+fold+Math.sin(u*7+v*3), (v-.5)*204]
    }
    k.shadow([0,.2,0],141,249,true)
    k.box('cloth',tint,[0,8.7,0],[107,17.2,202],8)
    // The weave runs across the fold, with a pair of colored selvage bands.
    for(const [a,b,c] of [[0,.13,tint],[.13,.145,0x564c40],[.145,.165,tint],[.165,.193,0x605042],[.193,1,tint]]) {
      k.put('cloth',c,patch(a===.193?16:3,38,(u,v)=>warp(a+(b-a)*u,1-v)))
      k.put('cloth',c,patch(6,2,(u,v)=>{
        const [x,y,z] = warp(a+(b-a)*u,1)
        return [x,y+v*8-8,z]
      }))
    }
    for(const side of [0,1]) {
      k.put('cloth',tint,patch(38,5,(u,v)=>{
        const [x,y,z] = warp(side,side===0?u:1-u)
        return [x+(2*side-1)*(Math.sin(Math.PI*v)*2.25-3*(1-v)), y+(v-1)*9, z]
      }))
      if (!side) k.put('cloth',tint,patch(16,3,(u,v)=>{
        const [x,y,z] = warp(1-u,0)
        return [x,y+(v-1)*9,z]
      }))
    }
    for(let i=0;i<3;i++) k.box('cloth',i===1?0xbca98e:tint,[1,3.8+i*5.8,98],[108,6.1,10],2.9)
  })
}

export function glassJar(k:Fixture,pos:XYZ,kind:number,contents:'leaves'|'cocoa'|'sugar') {
  k.at(pos,origin,()=>{
    // The two sugar canisters have independent fill levels. Preserve
    // their identities when a different size espresso machine is fitted.
    const rand = seeded(kind*838+44+(contents==='sugar'?pos[0]*11:0))
    const color = [0x7d7934,0x973038,0xe3b655,0x753619,0xfbead1][kind%5]
    const level = 72+rand()*39
    k.lathe('glass',silver,origin,[
      [40,0],[44,.6],[47,8],[47,112],[46,119],[42,126],[37,129],[36,139],
    ],25)
    k.ring('crystal',silver,[0,6,0],44,2.7)
    k.ring('crystal',silver,[0,130,0],38,2.2)
    k.lathe('steel',brass,origin,[[35,133],[38,133],[40,135],[40,147],[39,149],[35,150],[0,150]],24)
    k.ring('gloss',brass,[0,146,0],40,.9,24)
    // Let daylight fall off beyond the 47 mm glass rim, including the
    // shadow seen through the heavy transparent foot.
    k.shadow([0,.45,0],158,158)
    const radius = contents==='leaves'?39:43.5
    k.lathe('dry',color,origin,[[0,6],[37,6],[radius,9],[radius,level],[0,level]],24)
    if (contents==='leaves') {
      const leaf = new THREE.OctahedronGeometry(1)
      for(let i=0;i<196;i++) {
        const a = turn*rand(), r = 40+1.3*rand()
        const tone = new THREE.Color(color).multiplyScalar(.38+rand()*1.28)
        const h = 4+rand()*5
        k.put('dry',tone,leaf.clone().scale(h,1.2+rand()*2,2.7),
          [r*Math.sin(a),10+level*rand(),r*Math.cos(a)],[0,a,.5-rand()*2])
      }
    }
  })
}

export function paperCups(k:Fixture,pos:XYZ,count:number,white=true) {
  k.at(pos,origin,()=>{
    const tint = white?0xf2e6ce:0xba8652
    k.shadow([0,.4,0],103,103)
    k.lathe('dry',tint,origin,[[29,0],[31,0],[43,110],[42,110+(count-1)*8],[39,110+(count-1)*8],[31,41],[0,41]],24)
    for (let i=0;i<count;i++) {
      k.ring('satin',vanilla,[0,110+i*8,0],42.6,1.65,18)
    }
  })
}

export function powder(k:Fixture,pos:XYZ,r:number,color:number,seed=278) {
  const random = seeded(seed)
  const height = (a:number,d:number) => {
    const x = d*Math.cos(a), z = d*Math.sin(a)
    const ridge = Math.sqrt((x+.15)**2 + (z-.17)**2)
    const swell = 2.3*Math.sin(x*10+z)+1.13*Math.cos(5*z-3*x)+.8*Math.cos(z*21-x*4)
    return Math.max(.35,(1-d)*4 + 7.5*Math.exp(-2.35*ridge**2) + swell*(1-.68*d))
  }
  const mound = patch(64,24,(u,v)=>{
    const a = u*turn, d = 1-v
    return [d*r*Math.sin(a),height(a,d)+random()*.64*d,d*r*Math.cos(a)]
  })
  const uv = mound.getAttribute('uv'), xyz=mound.getAttribute('position')
  for(let i=0;i<uv.count;i++) uv.setXY(i,xyz.getX(i)/45,xyz.getZ(i)/45)
  k.put('powder',color,mound,pos)
  const speck= new THREE.OctahedronGeometry(1)
  for(let i=0;i<295;i++) {
    const a=turn*random(), d=Math.sqrt(random())
    const s=.1+random()*.66
    k.put('dry',new THREE.Color(color).multiplyScalar(.43+random()*.62),
      speck.clone().scale(s,s,.72*s),[pos[0]+d*r*Math.sin(a),pos[1]+height(a,d)+.09,pos[2]+d*r*Math.cos(a)])
  }
}
