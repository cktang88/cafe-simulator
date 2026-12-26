import * as THREE from 'three'
import {
  bakelite, brass, copper, Fixture, origin, plate, right, rubber, silver, spin, steel, turn, vanilla, walnut,
  type XYZ,
} from './barGeometry.ts'
import { seeded } from './barMaterials.ts'
import { cloth, glassJar, paperCups, pitcher, scale, syrups } from './barTools.ts'

function hopper(k:Fixture) {
  k.lathe('glass',0xd6c6aa,origin,[
    [44,345],[48,353],[81,413],[85,424],[87,438],[90,543],[89,547],
  ],40)
  k.ring('crystal',0xe5d7c1,[0,535,0],89.5,1.7)
  k.ring('glass',silver,[0,428,0],85,1,40)
  k.lathe('enamel',0x1c1916,origin,[
    [0,542],[91,542],[92,543],[92,553],[90,555],[84,556],[0,556],
  ],44)
  k.ring('nickel',0x897659,[0,544,0],92.2,.65,40)
  // Only the visible layer of beans is individually modeled. A dark tapered
  // core closes the gaps in the pile without spending triangles on its center.
  k.lathe('satin',0x331a12,origin,[
    [37,350],[72,411],[78,430],[79,462],[55,466],[0,467],
  ],28)
  const rand = seeded(98123)
  const bean = spin([
    [0,-6.1],[4.1,-3.6],[4.6,0],[3.8,3.9],[0,6.2],
  ],8,(p,a)=>{
    p.z *= .73
    if (a===0 || a===turn) p.z *= .48
    p.x += Math.sin(p.y*.38)*.44
  })
  const addBean = (pos:XYZ,rotation:XYZ)=>{
    const r=.86+rand()*.31
    const tint = new THREE.Color(0x643119).multiplyScalar(.36+rand()*1.08)
    k.put('satin',tint,bean.clone().scale(r,r,r),pos,rotation)
  }
  for(let row=0;row<14;row++) {
    const y=355+8.13*row
    const r=Math.min(81,40+(y-350)*.53)
    const count = Math.floor(turn*r/10.4)
    for(let i=0;i<count;i++) {
      const a=turn*(i+rand()*.21+.44*row)/count
      const d=r+rand()*2-1
      addBean([Math.sin(a)*d,y+rand()*1.6,Math.cos(a)*d],[-.38*rand(),a,rand()*Math.PI])
    }
  }
  for(let i=0;i<82;i++) {
    const a=turn*rand(),d=77*Math.sqrt(rand())
    addBean([d*Math.sin(a),469+rand()*3-d*.052,d*Math.cos(a)],[right,.45+turn*rand(),rand()*2])
  }
}

function grinder(k:Fixture) {
  k.at([-486,0,-66],[0,.04,0],()=>{
    k.shadow([0,.2,23],260,326,true)
    for (const x of [-66,66]) for(const z of [-75,119])
      k.cylinder('rubber',rubber,[x,7,z],13,14,14)
    k.put('enamel',bakelite,plate(191,258,47,26,4),[0,31,22],[-right,0,0])
    k.put('rubber',rubber,plate(167,113,5,15,1),[0,54,92],[-right,0,0])
    k.put('enamel',0x221f1d,plate(173,196,249,39,6),[0,174,-4],[-right,0,0])
    k.put('rubber',rubber,plate(175,197,4,39,1),[0,293,-4],[-right,0,0])
    k.put('enamel',bakelite,plate(175,198,28,39,5),[0,309,-4],[-right,0,0])
    // Ground coffee chute with a sight glass and a portafilter fork.
    k.lathe('steel',steel,[0,0,96],[
      [14,154],[17,157],[17,163],[32,171],[41,182],[42,189],[42,269],[39,279],[0,280],
    ],30)
    k.ring('chrome',silver,[0,186,96],41,1.2)
    k.put('glossy',0x171516,plate(52,35,4,6,1),[0,218,136])
    k.cylinder('chrome',steel,[0,151,96],14,14,20)
    k.cylinder('rubber',rubber,[0,143.8,96],12,.5,20)
    for(let side of [-1,1]) {
      k.tube('chrome',steel,[[side*12,109,77],[side*22,109,104],[side*28,111,125],[side*29,115,141]],3.2,8,8)
    }
    k.box('satin',0x0f1110,[0,108,99],[46,12,17],3)
    k.cylinder('nickel',steel,[0,325,0],66,7,36)
    k.cylinder('markings',0xffffff,[0,333,0],61,12,44)
    k.ring('chrome',silver,[0,341,0],60,2,32)
    k.cylinder('enamel',0x1c1916,[0,351,0],50,21,32)
    k.rod('rubber',rubber,[-82,350,2],[-44,350,2],3)
    k.box('satin',rubber,[-84,350,2],[12,5,8],1)
    hopper(k)
  })
}

function tampingStation(k:Fixture) {
  k.at([-495,0,217],[0,-.075,0],()=>{
    k.shadow([0,.25,0],214,207,true)
    k.put('rubber',rubber,plate(177,166,10,12,2),[0,5,0],[-right,0,0])
    for(let z=-6;z<=6;z++) for(let x=-7;x<=7;x++) {
      const point: XYZ = [x*11,10.7,z*11]
      if (Math.hypot(x*11,z*11)<38) continue
      k.cylinder('rubber',0x2a2723,point,3.4,1.4,6)
    }
    k.cylinder('satin',0x11100e,[0,12,0],38,4,32)
    k.lathe('gloss',silver,origin,[
      [0,14],[32,14],[33,15],[33,25],[32,27],[23,30],[17,37],[14,46],[0,46],
    ],32)
    k.ring('chrome',steel,[0,26,0],32,.8)
    k.lathe('wood',walnut,origin,[
      [13,46],[15,48],[15.7,56],[14,75],[17,87],[22,98],[23,106],[21,111],[17,115],[9,118],[0,119],
    ],26)
    k.ring('gloss',brass,[0,47,0],14.5,.85)
    const rand=seeded(882)
    const grain = new THREE.OctahedronGeometry(1)
    for(let i=0;i<55;i++) {
      const x=35+rand()*45,z=8+rand()*58,r=rand()*1.8+.24
      k.put('dry',0x793719,grain.clone().scale(r,.5*r,r),[x,11.4,z])
    }
  })
}

function bag(k:Fixture,pos:XYZ,angle:number,tint:number) {
  k.at(pos,[0,angle,0],()=>{
    k.shadow([0,.25,0],213,149,true)
    k.put('dry',tint,spin([
      [70,0],[76,8],[78,27],[81,124],[76,167],[72,201],[68,216],[65,229],[65,244],
    ],32,(p,a)=>{
      const top=THREE.MathUtils.smoothstep(p.y,129,230)
      const taper = 1-.9*top
      const shape = Math.pow(Math.abs(Math.sin(a))**7+Math.abs(Math.cos(a))**7,-1/7)
      const folds = (.7+top*2.3)*Math.sin(9*a+p.y*.013)
      p.x *= shape
      p.z = p.z*shape*.69*taper+folds
      p.z *= 1-.54*Math.abs(Math.sin(a))**15
    }))
    k.box('dry',tint,[0,243,0],[135,13,14],2)
    k.box('dry',tint,[0,230,5],[132,16,9],1.8)
    k.put('sack',0xffffff,new THREE.PlaneGeometry(89,118),[0,102,56.5])
    k.cylinder('satin',0x513425,[0,180,42],6,2,14,[right,0,0])
  })
}

function knockBox(k:Fixture) {
  k.at([-812,0,110],[0,-.085,0],()=>{
    k.shadow([0,.2,0],219,210,true)
    k.lathe('enamel',0x302c28,origin,[
      [0,0],[70,0],[74,4],[86,122],[86,129],[84,132],[80,132],[79,128],[68,14],[0,14],
    ],32)
    k.ring('nickel',steel,[0,127,0],86,1.5,32)
    k.rod('rubber',rubber,[-85,118,0],[85,118,0],10,14)
    for(const x of [-85,85]) k.cylinder('chrome',steel,[x,117,0],8,6,12,[0,0,right])
    k.cylinder('dry',0x331f15,[0,24,0],66,13)
    k.cylinder('dry',0x422117,[19,35,9],29,9,18,[.1,.2,.1])
    k.cylinder('dry',0x4b281a,[-22,42,25],29,14,18,[.15,.3,.22])
  })
}

function rinser(k:Fixture) {
  k.at([855,0,26],origin,()=>{
    k.put('steel',steel,plate(193,338,8,13,1.8),[0,4.6,0],[-right,0,0])
    k.put('rubber',0x1f201f,plate(174,318,2,9,.35),[0,8.9,0],[-right,0,0])
    k.shadow([0,.4,0],211,378,true)
    for(let i=-6;i<=6;i++) {
      k.rod('chrome',silver,[i*12,12,-123],[i*12,12,5],2.1,8)
    }
    k.rod('chrome',silver,[-79,12,-121],[79,12,-121],2.4,8)
    k.rod('chrome',silver,[-79,12,3],[79,12,3],2.4,8)
    k.cylinder('steel',steel,[0,16,84],41,12)
    k.ring('chrome',silver,[0,23,84],35,1.4)
    for(let i=0;i<8;i++) {
      const a=turn*i/8
      k.box('rubber',rubber,[30*Math.sin(a),25,84+30*Math.cos(a)],[10,6,56],2,[0,a,0])
    }
    k.cylinder('chrome',silver,[0,30,84],15,11,16)
    k.cylinder('rubber',rubber,[0,35.6,84],3,.5,8)
  })
}

export function coffeeTools(k:Fixture) {
  grinder(k)
  tampingStation(k)
  knockBox(k)
  syrupStation(k)
  scale(k,[-1220,0,127],.016)
  k.lathe('steel',steel,[-1223,28,109],[[27,0],[28,1],[34,71],[33,74],[32,71],[26,3],[0,3]],22)
  cloth(k,[-1030,0,109],-.06)
  bag(k,[-1287,0,-194],.12,0xc39766)
  bag(k,[-1092,0,-197],-.18,0xb28452)
  paperCups(k,[-887,0,-151],12)
  paperCups(k,[-786,0,-188],18,false)
  paperCups(k,[-699,0,-142],9)
  rinser(k)
  glassJar(k,[1049,0,-161],3,'cocoa')
  glassJar(k,[1173,0,-190],4,'sugar')
  glassJar(k,[1297,0,-160],4,'sugar')
  pitcher(k,[1036,0,85],-.62)
  cloth(k,[1250,0,166],-.18,0x9ba799)
}

function syrupStation(k:Fixture) {
  syrups(k,[552,0,-168],4)
  pitcher(k,[460,0,171],.43)
  pitcher(k,[628,0,41],.38,true)
}
