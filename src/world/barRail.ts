// A recessed ice bin and two removable ninth-size pans. The first rail
// keeps a free-standing kettle. The longer unit adds paired metered fonts
// with their feeds and boilers under the counter, clear of the working mat.
import * as T from 'three'
import {Fixture,brass,origin,plate,right,rubber,silver,spin,steel,turn,warm} from './barGeometry'
import {seeded} from './barMaterials'

function pan(k:Fixture,berry:boolean){
  // Drawn pan with the rolled sealing rim folded over the support ledge.
  const profile=spin([[45,18],[48,22],[51,110],[55,114],[55,117],[54,118],[50,117],
    [48,115],[46,109],[44,83],[0,81]],48,(p,a)=>{
    const factor=(Math.sin(a)**10+Math.cos(a)**10)**(-.1)
    p.x*=factor
    p.z*=factor*1.46
  })
  k.put('gloss',silver,profile)
  if(berry){
    const random=seeded(562)
    const seed=new T.IcosahedronGeometry(.86)
    for(let layer=0;layer<2;layer++)for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++){
      if(layer&&random()<.46)continue
      const r=10+random()*4
      k.at([i*28+random()*2,93+19*layer+random()*2,j*23+random()*3],[random()*2,random()*turn,random()],()=>{
        const color=new T.Color(0xb0212a).multiplyScalar(.5+random()*.58)
        k.put('glossy',color,new T.SphereGeometry(r,9,6).scale(.93,1.21,.92))
        for(let s=0;s<5;s++){
          const a=turn*s/5
          k.put('dry',0xf9c171,seed.clone().scale(.79,1.42,.78),[r*.84*Math.sin(a),r*.22,r*.84*Math.cos(a)])
        }
        if(i===1||j===-1)k.put('satin',0x63753c,new T.OctahedronGeometry(r*.68).scale(1,.27,.7),[0,r*1.15,0])
      })
    }
  }else{
    // Thin, slightly overlapping lemon wheels for tea. Leave an uncovered
    // pith ring and visible gaps between the translucent pulp segments.
    for(let i=0;i<7;i++)k.at([i%2?12:-10,94+i*3,-48+i*15],[.34+.015*i,i*.167,i%2?.08:-.14],()=>{
      k.cylinder('glaze',0xd8a11d,origin,24.5,6,24)
      k.cylinder('dry',0xffeda8,[0,3,0],22,.7,22)
      for(let j=0;j<8;j++){
        const pulp=new T.RingGeometry(2,20,4,1,turn*j/8,turn/8-.06)
        k.put('glossy',j%2?0xffc82e:0xffd551,pulp,[0,3.5,0],[-right,0,0])
      }
    })
  }
}

function tower(k:Fixture,hot:boolean){
  k.lathe('chrome',silver,origin,[[21,111],[25,114],[25,120],[23,123],[20,124]],28)
  k.ring('nickel',brass,[0,121,0],24,1,24)
  k.tube('steel',silver,[[0,122,0],[0,330,0],[0,377,0],[0,404,4],[0,416,19],
    [0,420,35],[0,420,62],[0,420,118]],19,23,20)
  k.lathe('chrome',silver,[0,420,117],[[19,-4],[20,0],[20,6],[19,7],[16,8],[0,8]],26,[right,0,0])
  k.cylinder('satin',rubber,[0,420,125],14,2,24,[right,0,0])
  k.ring('nickel',brass,[0,420,126],13,1,24,origin)
  k.cylinder('light',hot?warm(2.9):0x8addf4,[0,420,126.4],4,.8,15,[right,0,0])
  for(let i=0;i<3;i++){
    const z=49+i*24
    k.cylinder('rubber',rubber,[0,440,z],10,6,16)
    k.cylinder('satin',0x272620,[0,443,z],8,2,16)
    k.ring('light',hot?warm(i===1?2.9:1):0x8addf4,[0,444,z],3+i,1,14)
  }
  k.lathe('chrome',silver,[0,0,99],[[7,375],[10,378],[10,385],[13,388],[13,407]],20)
  k.cylinder('rubber',rubber,[0,375,99],5,1,14)
  k.ring('rubber',rubber,[0,388,99],12,1,16)
  k.cylinder('steel',steel,[0,114,92],50,4,30)
  k.cylinder('rubber',rubber,[0,116,92],47,2,28)
  for(let i=-5;i<=5;i++){
    const d=Math.sqrt(46**2-(i*8)**2)
    k.rod('chrome',silver,[i*8,119,92-d],[i*8,119,92+d],1.8,7)
  }
  k.ring('nickel',silver,[0,119,92],48,2,32)
}

export function chilledRail(k:Fixture,integrated:boolean){
  const left=-454,rightEdge=integrated?305:68
  const center=(left+rightEdge)*.5,width=rightEdge-left
  // The plinth is lower than the floor of all three wells. Each pan
  // drops into its own opening rather than resting on top of a solid box.
  k.shadow([center,.2,-222],width+57,236,true)
  k.box('rubber',rubber,[center,7,-223],[width-28,14,174],3)
  k.box('steel',steel,[center,16,-223],[width,8,191],3)
  for(const z of [-314,-132])k.box('steel',steel,[center,64,z],[width,94,9],3)
  for(const x of [left+5,-186,-66,60,...(integrated?[rightEdge-4]:[])]){
    k.box('steel',steel,[x,64,-223],[9,94,181],2)
  }
  k.box('chrome',silver,[center,109,-131],[width,6,10],2)
  k.box('nickel',silver,[center,105,-132],[width,2,11])
  k.box('steel',steel,[center,117,-319],[width,37,5],2)
  k.rod('chrome',silver,[left,135,-319],[rightEdge,135,-319],3)
  for(let i=0;i<15;i++)k.box('satin',0x181717,[-339+8*i,60,-127],[3,41,1])
  for(const x of [left+18,rightEdge-18]){
    k.cylinder('chrome',silver,[x,62,-126],4,5,12,[right,0,0])
    k.box('rubber',rubber,[x,62,-123.3],[5,1,.8],0,[0,0,.58])
  }
  k.put('rubber',rubber,plate(76,41,8,5),[-150,64,-126])
  k.put('chiller',0xffffff,new T.PlaneGeometry(66,32),[-150,64,-121.6])
  for(let i=0;i<2;i++)k.at([-126+i*122,0,-224],origin,()=>pan(k,!!i))
  if(integrated){
    k.put('steel',steel,plate(242,188,8,7),[184,108,-223],[-right,0,0])
    for(let i=0;i<2;i++)k.at([122+i*120,0,-284],origin,()=>tower(k,!!i))
    for(let i=0;i<7;i++)k.box('rubber',rubber,[178,41+i*7,-127],[157,3,2])
  }
}
