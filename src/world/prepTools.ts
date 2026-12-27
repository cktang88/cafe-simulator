// The moving tools share the counter's measured profiles and PBR finishes.
// Build each prop just once, and move an independent group for each step.
import * as T from 'three'
import {Fixture,origin,right,turn,silver,steel,brass,walnut,vanilla,spin} from './barGeometry'
import {bowl,whiskBrush,sieve,scoop as bambooScoop,teaTin} from './barMatcha'
import {pourKettle,iceScoop} from './barTea'
import {pitcher,scale} from './barTools'
import {blenderJar} from './barBlend'
import {seeded} from './barMaterials'

function basket(k:Fixture) {
  // A bottomless portafilter on the grinder fork. Socket at the back, a
  // rolled rim, two locking tabs, espresso screen and turned timber handle.
  k.lathe('chrome',steel,origin,[
    [0,0],[31,0],[35,1],[36,3],[36,6],[35,7],[35,15],[37,16],
    [37,19],[36,20],[31,20],[30,19],[29,17],[29,3],[0,3],
  ],52)
  k.ring('nickel',silver,[0,20,0],31.5,1.25,48)
  k.ring('copper',brass,[0,7,0],35,.64,48)
  for(const side of [-1,1])k.box('chrome',silver,[side*38,14,0],[11,6,17],1.2)
  k.cylinder('satin',0x383532,[0,3,0],28.8,.4,44)
  for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
    if(i*i+j*j>74)continue
    k.cylinder('dry',0x151413,[i*3,3.22,j*3],.45,.12,5)
  }
  k.at([0,11,31],[right+.046,.765,0],()=>{
    k.lathe('chrome',silver,origin,[[11,0],[12,4],[12,19],[14,21],[14,26],[12,28]],22)
    k.lathe('wood',walnut,origin,[
      [12,27],[13,31],[11,49],[10,62],[12.5,111],[16,148],[17.6,156],
      [16,164],[14,167],[10,169],[2,171],[0,171],
    ],32)
    k.ring('copper',brass,[0,32,0],12.6,.86,32)
  })
}

function filterCone(k:Fixture) {
  // Fluted porcelain cone and an unbleached paper filter resting on a mug.
  k.lathe('glaze',vanilla,origin,[[13,0],[53,0],[54,1],[54,4],[52,5],[13,5]],52)
  const ribs=spin([[13,5],[15,7],[54,78],[57,83],[58,86],[57,88],[53,88],[10,4]],96,(p,a,i)=>{
    if(i!==2&&i!==3)return
    const d=1+.011*Math.sin(24*a)
    p.x*=d;p.z*=d
  })
  k.put('glaze',vanilla,ribs)
  k.tube('glaze',vanilla,[[51,76,0],[70,77,0],[77,67,0],[73,47,0],[57,35,0],[30,32,0]],5,22,8)
  k.put('dry',0xe8c698,spin([[14,11],[55,91],[53,91],[50,85],[43,72],[37,61],[12,11]],96,(p,a,i)=>{
    if(i===1||i===2)p.y+=1.3*Math.sin(9*a)+2.6*Math.cos(4*a+.31)
    if(i>=2){
      const crease=1+.007*Math.cos(16*a+.8*p.y/100)
      p.x*=crease;p.z*=crease
    }
  }))
  k.lathe('powder',0x502b16,origin,[[39,63],[34,61],[24,59],[17,58],[0,56]],48)
}

// Water carries a dark line up the paper by capillary action. Keep a
// strip of dry fibres above it. The cone can stay in the cached frame
// while only its small paper insert follows the current pour.
export function filterPaper(cone:T.Group,animated=cone){
  const paper=cone.getObjectByName('prep-filterCone / dry') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  if(animated!==cone)animated.attach(paper)
  const wet={value:0}
  const material=paper.material=paper.material.clone()
  paper.userData.localPaint=true
  material.onBeforeCompile=shader=>{
    shader.uniforms.wetting=wet
    shader.vertexShader='varying vec3 filterPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nfilterPosition=position;')
    shader.fragmentShader='varying vec3 filterPosition;uniform float wetting;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        float angle=atan(filterPosition.z,filterPosition.x);
        float groove=.5+.5*cos(angle*16.+filterPosition.y*5.);
        float capillary=.0019*sin(7.*angle)+.0023*cos(11.*angle)+.0009*sin(36.*angle);
        float height=.057+.021*wetting+capillary+.0024*groove;
        float y=filterPosition.y-height;
        float water=(1.-smoothstep(-.003,.003,y))*smoothstep(.0,.14,wetting);
        float tide=(1.-smoothstep(.0004,.0029,abs(y+.0018)))*wetting;
        float fibre=.93+.072*sin(29321.*filterPosition.y+17.*angle);
        outgoingLight*=mix(vec3(.96+.04*groove),vec3(.43,.281,.135)*(.76+.44*groove),water)
          *fibre*(1.-tide*.39);
        #include <opaque_fragment>
      `)
  }
  material.customProgramCacheKey=()=>'brewing-paper'
  return (t:number)=>{wet.value=T.MathUtils.clamp(t,0,1)}
}

function infusion(k:Fixture) {
  const random=seeded(631)
  // Fine vertical screen, rolled edges and a hinged lifting handle.
  k.lathe('glass',0xe7c698,origin,[[0,0],[22,0],[24,2],[29,58]],36)
  for(let i=0;i<84;i++)k.at(origin,[0,i*turn/84,0],()=>{
    k.rod('nickel',steel,[24,2,0],[29,58,0],.3,5)
  })
  for(let i=1;i<15;i++)k.ring('nickel',silver,[0,4*i,0],24+i*.36,.24,36)
  k.ring('copper',brass,[0,2,0],24,1.5,42)
  k.ring('chrome',silver,[0,58,0],29,1.62,42)
  k.tube('copper',brass,[[-29,58,0],[-26,86,0],[-10,96,0],[0,98,0],[10,96,0],[26,86,0],[29,58,0]],1.6,26)
  const leaf=new T.OctahedronGeometry(1)
  for(let i=0;i<130;i++){
    const a=random()*turn, r=21*Math.sqrt(random())
    const color=new T.Color(0x464119).multiplyScalar(.45+random()*1.35)
    k.put('satin',color,leaf.clone().scale(2+random()*3,1.2,1.54),
      [r*Math.sin(a),2+random()*19,r*Math.cos(a)],[random(),random()*turn,random()])
  }
}

function citrus(k:Fixture) {
  k.lathe('glaze',0xf3e3ce,origin,[
    [0,0],[39,0],[43,3],[50,15],[52,23],[51,25],[48,25],[47,17],[40,8],[17,8],
  ],44)
  k.put('glaze',0xffeedb,spin([[17,8],[21,16],[19,30],[12,44],[5,48],[0,49]],60,(p,a)=>{
    const rib=1+.11*Math.sin(a*12)
    p.x*=rib;p.z*=rib
  }))
  for(let i=0;i<24;i++)k.at(origin,[0,i*turn/24,0],()=>{
    k.rod('glaze',0xffeedb,[29,6,0],[31,14,0],1.43,8)
  })
}

function teaTray(k:Fixture) {
  k.shadow([0,-13.6,0],481,325,true)
  k.box('wood',0x56321e,[0,-9,0],[413,9,297],3)
  for(let i=-8;i<=8;i++)k.box('wood',i%2?0x75442d:0x7c492d,[0,-3,i*16.42],[397,6,16],1.2)
  for(const sign of [-1,1]){
    k.box('wood',0x592e19,[sign*201,-.8,0],[9,21,288],2.6)
    k.box('wood',0x744220,[0,-.8,sign*144],[411,21,9],2.7)
    k.rod('copper',brass,[-198,9,sign*144],[198,9,sign*144],.86,8)
  }
}

const tools={
  basket,filterCone,infusion,citrus,sieve,teaTray,bambooScoop,teaTin,whisk:whiskBrush,scoop:iceScoop,kettle:pourKettle,
  bowl:(k:Fixture)=>bowl(k,false),
  pitcher:(k:Fixture)=>pitcher(k,origin,0,false,false),
  scale:(k:Fixture)=>scale(k,origin),
  blender:(k:Fixture)=>blenderJar(k,false),
}
export type Tool=keyof typeof tools
const templates=new Map<Tool,T.Group>()

export function instrument(name:Tool) {
  if(!templates.has(name)){
    const kit=new Fixture()
    tools[name](kit)
    const fixture=kit.finish('prep-'+name)
    for(const child of fixture.children)child.userData.shared=true
    templates.set(name,fixture)
  }
  return templates.get(name)!.clone()
}
