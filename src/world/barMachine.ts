import * as THREE from 'three'
import { barLayout, coffeeAnchors } from './barLayout.ts'
import {
  bakelite, bone, brass, copper, Fixture, origin, patch, plate, right, rubber, silver, spin,
  steel, turn, vanilla, walnut, warm, type XYZ,
} from './barGeometry.ts'

export const espressoSpout = new THREE.Vector3(coffeeAnchors().group,.212,.127)
export const espressoTrayY = .08

// Rolled steel tray with individual bevels around each open drain slot.
// An actual air gap above the black pan lets the chrome catch light in profile.
function drainTray(offset:number) {
  const xyz:number[] = [], uv:number[] = [], indices:number[] = []
  const cols=13+offset/27, rows=14, w=(674+2*offset)/cols, d=264/rows
  const arc=5
  for (let row=0; row<rows; row++) for(let col=0;col<cols;col++) {
    const x = (col-(cols-1)*.5)*w, z = (row+.5)*d+1
    const start = xyz.length/3
    for (let ring=0;ring<3;ring++) for (let sign of [1,-1]) for(let i=0;i<=arc;i++) {
      const a = Math.PI*i/arc-right
      const r = ring===0 ? 6.0 : 5.3
      const dx = sign * (ring===0 || ring===1 ?
        w*.5-8.4 + Math.cos(a)*r : w*.5)
      const dz = sign * (ring===0 || ring===1 ?
        Math.sin(a)*r : (i/arc-.5)*d)
      xyz.push(x+dx,ring===0 ? 80 : ring===1 ? 78.65 : 80,z+dz)
      uv.push((x+dx)/180,(z+dz)/120)
    }
    const n=2*(arc+1)
    for (let i=0; i<n; i++) {
      const a=start+i, b=start+(i+1)%n
      indices.push(a,b,a+2*n, b,b+2*n,a+2*n)
      indices.push(a,a+n,b, b,a+n,b+n)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.computeVertexNormals()
  return g
}

// Broad sheet faces are sampled more densely than a simple box so the
// offline ray bake catches occlusion around switches, dials and fasteners.
function panel(width:number,height:number,spacing:number) {
  const n = Math.ceil((width-4)/spacing)
  const m = Math.ceil((height-4)/spacing)
  function component(t:number,size:number,count:number) {
    const at = t*(count+6)-3
    const flat = THREE.MathUtils.clamp(at,0,count)
    const angle = (at-flat)*right/3
    return [(flat/count-.5)*(size-4)+2*Math.sin(angle),2*(Math.cos(angle)-1)]
  }
  return patch(n+6,m+6,(u,v)=>{
    const [x,dx]=component(u,width,n)
    const [y,dy]=component(v,height,m)
    return [x,y,dx+dy]
  })
}

function chassis(k:Fixture,offset:number) {
  const span=2*offset, foot=312+offset
  k.shadow([0,.2,-4],835+span,664,true)
  for (const x of [-foot,foot]) for (const z of [-245,236]) {
    k.cylinder('rubber',rubber,[x,5,z],25,10)
    k.lathe('steel',steel,[x,8,z],[[24,0],[24,2],[23,3],[23,18],[25,20],[25,24]])
    k.shadow([x,.4,z],77,77)
  }
  k.box('rubber',rubber,[0,29,-8],[697+span,9,534],3)
  k.box('steel',steel,[0,52,-5],[724+span,49,575],12)
  k.put('gloss',silver,plate(719+span,570,5,13,1),[0,76,-5],[-right,0,0])
  k.put('rubber',0x050302,plate(685+span,273,3,7),[0,77.2,133],[-right,0,0])
  k.put('gloss',silver,drainTray(offset))
  for(const side of [-1,1]) {
    k.box('chrome',steel,[(347+offset)*side,79,133],[6,5,282],2)
    k.cylinder('nickel',silver,[(347+offset)*side,81.7,258],2.5,1,8)
  }
  k.box('chrome',silver,[0,79,275],[696+span,5,5],2)
  // Squared lower water tank and the recessed splash panel.
  k.box('rubber',0x251e1a,[0,251,-151],[688+span,363,289],13)
  k.box('steel',steel,[0,204,-8],[669+span,250,4],1.5)
  k.put('steel',steel,panel(670+span,251,offset>0?6.5:5.7),[0,204,-4])
  k.box('gloss',silver,[0,84,-1],[673+span,9,11],3)
  k.box('steel',steel,[0,247,-296],[662+span,311,6],2)
  for(let i=-9-offset/36;i<=9+offset/36;i++) k.box('rubber',rubber,[i*30,322,-299.5],[14,61,1])
  for(const side of [-1,1]) {
    for(const y of [105,297]) screw(k,[side*(313+offset),y,-2],4)
    k.rod('chrome',steel,[side*(332+offset),82,1],[side*(332+offset),323,1],4)
  }
  k.box('enamel',bakelite,[0,374,-67],[694+span,106,456],16)
  k.box('steel',steel,[0,321,-39],[677+span,8,447],4)
  k.box('gloss',silver,[0,426,-53],[693+span,11,466],5)
  k.box('rubber',rubber,[0,432,-44],[673+span,5,435],2)
  k.box('steel',steel,[0,435,-44],[668+span,5,431],2)
  for (let i=0;i<25;i++) {
    const z = i*16-231
    k.box('rubber',0x332b26,[0,437.55,z],[631+span,.5,4])
  }

  // Copper side skins wrap the cantilevered control panel.
  for(const side of [-1,1]) {
    const p = new THREE.Shape()
    p.moveTo(292,48)
    p.lineTo(292,388)
    p.quadraticCurveTo(293,432,251,433)
    p.lineTo(-137,433)
    p.quadraticCurveTo(-169,433,-174,406)
    p.lineTo(-190,339)
    p.quadraticCurveTo(-195,316,-170,314)
    p.lineTo(-31,314)
    p.quadraticCurveTo(-7,314,-7,285)
    p.lineTo(-7,54)
    p.lineTo(292,48)
    const panel = new THREE.ExtrudeGeometry(p,{depth:11,bevelSize:5,bevelThickness:5,bevelSegments:5,curveSegments:9})
    const uv=panel.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/410,uv.getY(i)/274)
    k.put('copper',copper,panel,[side*(343+offset)-5.5,0,0],[0,right,0])
    k.tube('gloss',brass,[
      [side*(356+offset),84,-10],[side*(356+offset),260,-10],[side*(356+offset),302,-4],
      [side*(356+offset),324,13],[side*(356+offset),332,55],[side*(356+offset),332,164],
      [side*(356+offset),341,176],[side*(356+offset),401,162],[side*(356+offset),416,142],
      [side*(356+offset),418,106],[side*(356+offset),418,-226],[side*(356+offset),410,-259],[side*(356+offset),384,-277],
      [side*(356+offset),331,-278],[side*(356+offset),73,-278],
    ],2,50)
  }

  // Tubular cup guard, with four small rail supports on the warming rack.
  for (const x of [-foot,foot]) for(const z of [-230,152]) {
    k.cylinder('chrome',silver,[x,451,z],3,28,10)
    k.cylinder('nickel',steel,[x,440,z],6,5,16)
  }
  for(const z of [-230,152]) k.rod('chrome',silver,[-foot,463,z],[foot,463,z],3.5,12)
  for(const x of [-foot,foot]) k.rod('chrome',silver,[x,463,-230],[x,463,152],3.5,12)
}

function screw(k:Fixture,pos:XYZ,r:number) {
  k.at(pos,origin,()=>{
    k.cylinder('nickel',silver,origin,r,1.8,12,[right,0,0])
    k.box('rubber',0x1b1715,[0,0,1],[r*1.4,.85,.3],0,[0,0,.64])
  })
}

function gauge(k:Fixture,steam:boolean) {
  k.cylinder('rubber',rubber,origin,30,5,44,[right,0,0])
  k.lathe('chrome',silver,origin,[[29,2],[29,6],[28,8],[27,9],[25,9],[24,8],[24,5]],48,[right,0,0])
  const face=new THREE.CircleGeometry(24.6,48)
  const uv=face.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+Number(steam))*.5)
  k.put('gauge',0xffffff,face,[0,0,5.9])
  k.cylinder('gloss',brass,[0,0,6.5],2,1.2,16,[right,0,0])
  k.lathe('glass',0xccd6cf,origin,[[24,7.2],[19,7.92],[10,8.26],[0,8.32]],36,[right,0,0])
}

function dial(k:Fixture) {
  k.cylinder('rubber',rubber,[0,0,3],31,6,40,[right,0,0])
  k.lathe('gloss',bakelite,origin,[
    [28,5],[29,8],[30,11],[30,28],[29,32],[27,34],[25,35],[21,35],
  ],40,[right,0,0])
  k.lathe('steel',steel,origin,[[30,26],[30.5,27],[30.5,29],[29,31],[26,32]],40,[right,0,0])
  k.cylinder('enamel',0x211e1a,[0,0,32],24,8,40,[right,0,0])
  k.ring('nickel',silver,[0,0,35],23.5,.75,40,origin)
  for(let i=0;i<36;i++) {
    const a = turn*i/36
    k.box('satin',0x34302b,[29.94*Math.sin(a),29.94*Math.cos(a),18],[1.8,1.5,14],0,[0,0,-a])
  }
  k.box('nickel',brass,[0,19,36.3],[1.35,6,1])
}

function keypad(k:Fixture) {
  k.put('rubber',rubber,plate(132,49,9,7,1),[0,0,3])
  k.put('enamel',0x2b2521,plate(127,45,5,5),[0,0,6])
  for(const x of [-43.5,-14.5,14.5,43.5]) {
    k.put('gloss',0x181614,plate(23,32,9,4,1),[x,0,10])
    k.put('nickel',brass,plate(16.5,24.5,3,3,1),[x,0,14.2])
    k.put('light',warm(x===-14.5?2.45:1.3),plate(13,21,1.5,2,.3),[x,0,16])
    k.put('ceramic',x===-14.5?bone:0xdbcebc,plate(10.7,18.7,1.5,2,.35),[x,0,16.7])
  }
}

function controls(k:Fixture,level:number) {
  const {offset,groups}=barLayout(level),span=2*offset
  k.at([0,373,182],[-.158,0,0],()=>{
    k.box('rubber',0x221d19,[0,0,0],[671+span,99,17],5)
    k.box('steel',steel,[0,0,8],[667+span,90,3],1.4)
    k.put('steel',0xe5e1d9,panel(668+span,91,offset>0?4.25:3.3),[0,0,11.5])
    k.box('chrome',silver,[0,-49,3],[671+span,6,22],2.5)
    k.box('gloss',silver,[0,48,3],[670+span,7,18],3)
    for(const x of level===2?[-124,124]:[level?0:-99]) k.at([x,0,12],origin,()=>gauge(k,x>0))
    for(const x of groups) k.at([x,0,11],origin,()=>keypad(k))
    for(const side of [-1,1]) k.at([side*(271+offset),0,12],origin,()=>dial(k))
    if(level===0){
      // A guarded rocker and boiler pilot beside the single pressure dial.
      k.put('rubber',rubber,plate(28,38,7,4,1),[99,0,14])
      k.box('satin',0x302b24,[99,0,18],[21,31,8],2,[-.14,0,0])
      k.box('nickel',silver,[99,8,23],[2,7,1])
      k.cylinder('chrome',silver,[122,0,14],6,5,14,[right,0,0])
      k.cylinder('light',warm(4),[122,0,17],4,2,14,[right,0,0])
    }
  })
}

function groupHead(k:Fixture,x:number) {
  const side=x>0?1:-1
  k.at([x,0,127],origin,()=>{
    // Housing, shower screen collar, basket and split brass pour spout.
    k.lathe('chrome',silver,origin,[
      [0,277],[53,277],[58,278],[60,279],[60,281],[58,282],[58,311],[60,314],[65,315],[66,320],
    ],44)
    k.ring('nickel',steel,[0,281,0],59,1.55,40)
    k.ring('rubber',rubber,[0,276,0],49,2.2,32)
    k.lathe('gloss',silver,origin,[
      [0,252],[13,252],[28,253],[40,257],[45,262],[46,264],[46,274],[47,275],
    ],36)
    k.lathe('chrome',steel,origin,[[0,236],[10,236],[12,239],[12,251],[18,253]],24)
    for(const dir of [-1,1]) {
      k.tube('chrome',silver,[
        [0,225,5],[dir*10,224,5],[dir*20,218,5],[dir*23,213,5],
      ],1.12,14,6)
      k.ring('nickel',steel,[dir*25,212,0],3.7,.7,12)
      k.cylinder('rubber',0x0f0b08,[dir*25,212.1,0],3.2,.3,12)
    }
    k.put('gloss',silver,splitSpout())
    // Portafilter grip extends slightly outboard to leave both shots visible.
    k.at([side*2,265,33],[right+.195,side*(x===0?.39:.25),0],()=>{
      k.lathe('chrome',silver,origin,[[11,0],[12,9],[12,19],[14,20],[14,28],[12,31]],24)
      k.ring('rubber',rubber,[0,31,0],11.5,1.3,20)
      k.lathe('wood',walnut,origin,[
        [10,32],[12,33],[12,38],[10.6,52],[10.5,65],[12,97],[15,143],[18,162],
        [18.7,170],[18.3,176],[16,182],[12,186],[7,188],[0,189],
      ],26)
      k.ring('copper',brass,[0,38,0],11.7,.75,24)
    })
  })
}

function splitSpout() {
  const lip = new THREE.Shape()
  lip.moveTo(0,238)
  lip.bezierCurveTo(16,238,28,227,28,213)
  lip.lineTo(23,213)
  lip.bezierCurveTo(19,221,10,225,0,225)
  lip.bezierCurveTo(-10,225,-19,221,-23,213)
  lip.lineTo(-28,213)
  lip.bezierCurveTo(-28,227,-16,238,0,238)
  const g = new THREE.ExtrudeGeometry(lip,{depth:9,bevelSize:.9,bevelThickness:1,bevelSegments:2,curveSegments:14})
  g.translate(0,0,-4.5)
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)/65,uv.getY(i)/30)
  return g
}

function wands(k:Fixture,level:number) {
  const {offset,lights}=barLayout(level)
  for(const sign of [-1,1]) {
    const x = sign*(278+offset)
    k.lathe('chrome',steel,[x,0,92],[[9,290],[12,294],[15,301],[15,318]],20)
  }
  const tap=level===0?-170:level===1?0:124
  if(level)k.lathe('chrome',steel,[tap,0,92],[[9,290],[12,294],[15,301],[15,318]],20)
  k.rod('chrome',steel,[tap,303,92],[tap,175,92],5.8)
  k.cylinder('rubber',rubber,[tap,275,92],8,38,16)
  k.lathe('chrome',silver,[tap,0,92],[[4,161],[8,164],[8,175],[6,181]],18)
  // A steam circuit at each end of the two- and three-group machines.
  for(const side of level?[-1,1]:[1]) {
    const x=(v:number)=>side*(offset+v)
    k.tube('chrome',silver,[[x(278),305,92],[x(278),279,95],[x(285),268,110],[x(308),263,135],[x(323),246,153],[x(339),132,200]],5.2,24,12)
    k.tube('rubber',0x191716,[[x(296),265,123],[x(311),261,138],[x(322),247,153],[x(325),232,161]],8,12,12)
    for(let i=0;i<7;i++) k.ring('satin',0x292421,[x(324+.8*i),239-4*i,158+1.6*i],7.3,.95,12,[-.4,0,side*.14])
    k.lathe('chrome',silver,[x(339),132,200],[[3,-19],[6,-18],[9,-9],[6,6],[5,9]],18,[-.375,0,side*.14])
  }
  // Recessed warm task lights on the underside of the cantilever.
  for (const x of new Set([-lights[1],-lights[0],...lights])) {
    k.cylinder('chrome',silver,[x,316,121],15,4,16)
    k.cylinder('light',warm(13),[x,312.5,121],12,3,16)
  }
}

export function tumbler(k:Fixture,base:XYZ,height=85, radius=33) {
  // Facet the low ribs by physically varying the radius of each flute.
  k.put('glass',silver,spin([
    [radius-2,1],[radius-.5,0],[radius,.8],[radius,5],
    [radius*.85,height-9],[radius*.84,height-3],[radius*.83,height-1],
  ],42,(p,a,i)=>{
    const rib = i===4 || i===3 ? 1 + .041*Math.cos(14*a) : 1
    p.x *= rib
    p.z *= rib
  }),base)
  k.ring('crystal',silver,[base[0],base[1]+1,base[2]],radius-1,1.3)
  k.lathe('crystal',silver,base,[[radius*.845,height-7],[radius*.83,height-2],[radius*.79,height],[0,height]],24)
}

function warmer(k:Fixture,level:number) {
  const {columns,offset}=barLayout(level)
  const y = 437.8
  for (let row=0;row<2;row++) for (let col=0;col<columns;col++) {
    const x = 9+col*102+row*10
    const z = 92 - row*94
    const angle = [.02,.35,-.16,.45,-.27,.26][(row*columns+col)%6]
    k.at([x,y,z],[0,angle,0],()=>{
      k.lathe('ceramic',row===0 ? vanilla : bone,origin,[
        [34,8],[35,1],[36,0],[38,1],[39,8],[38,21],[33,34],[26,41],[22,43],
        [21,46],[19,46],[18,44],[0,44],
      ],24)
      k.tube('ceramic',vanilla,[[34,8,0],[51,8,0],[57,14,0],[56,23,0],[48,31,0],[33,31,0]],3.8,12)
      k.lathe('ceramic',row?0x8c6d47:0x536551,origin,[[38.65,4],[38.89,5.7]],24)
      k.lathe('ceramic',0xc9bea7,origin,[[20.3,46.1],[19.1,46.1]],24)
    })
    const xGlass=-252-offset+col*84
    const jitter=Math.sin(col*4.1+row*2.8)*3
    tumbler(k,[xGlass+jitter,y,z+3*col-jitter],row?92:62+(col%2)*10,34)
  }
}

export function espressoMachine(k:Fixture,level=1) {
  const {offset,groups}=barLayout(level)
  chassis(k,offset)
  controls(k,level)
  for (const x of groups) groupHead(k,x)
  wands(k,level)
  warmer(k,level)
}
