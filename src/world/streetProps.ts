import * as T from 'three'
import {lit,mat,random,vec,type Point} from './build'
import {StreetMesh} from './streetMesh'
import {curbTrees,distant,spray} from './streetTrees'

const iron=0x263032,metal=0x8c9192,brass=0xcca36f
const {PI,cos,sin}=Math

function cycle(b:StreetMesh,x:number,z:number) {
  b.frame(x,z,.114)
  // A three-speed commuter locked to a U rack. Both 700C wheels sit
  // on the paving, with the fork swept forward from the head tube.
  const enamel=0x4a7a72, leather=0x844628, tire=0x241e1c
  b.tube(iron,[[-.359,-.017,-.16],[-.359,.703,-.16],[-.327,.776,-.16],[-.26,.799,-.16],
    [.227,.799,-.16],[.301,.77,-.16],[.339,.702,-.16],[.339,-.017,-.16]],[.026],7)
  const rim=(x:number,y:number,r:number,steps:number)=>{
    return Array.from({length:steps+1},(_,i):Point=>{
      const angle=i*2*PI/steps
      return [x+r*cos(angle),y+r*sin(angle),0]
    })
  }
  const height=.334
  for(const x of [-.52,.52]) {
    b.tube(tire,rim(x,height,.327,32),[.023],6)
    b.tube(metal,rim(x,height,.299,26),[.009],4)
    b.rod(metal,[x,height,-.072],[x,height,.072],.028,.028,8)
    for(let i=0;i<16;i++){
      const a=i/8*PI
      b.rod(metal,[x,height,i%2?.047:-.047],[x+.306*cos(a),height+.306*sin(a),0],.003,.002,3)
    }
  }
  const crank:Point=[-.086,.279,0],stem:Point=[-.256,.868,0],head:Point=[.327,.78,0]
  b.rod(enamel,crank,stem,.023,.018)
  b.rod(enamel,crank,head,.024,.021)
  b.rod(enamel,[-.219,.733,0],head,.018)
  b.rod(metal,stem,[-.279,.945,0],.018,.018)
  b.tube(leather,[[-.384,.966,0],[-.307,.964,0],[-.215,.955,0],[-.126,.964,0]],[.034,.068,.038,.018],8)
  for(const side of [-1,1]){
    const rear:Point=[-.52,height,side*.061]
    b.rod(enamel,rear,[-.114,.279,side*.032],.014,.017)
    b.rod(enamel,rear,[-.228,.769,side*.017],.015,.012)
    b.tube(enamel,[[.52,height,side*.064],[.464,.39,side*.054],[.35,.696,side*.021],head],[.011,.016,.017,.021])
    const a:Point=[crank[0]+side*.102,.279+side*.118,side*.067]
    b.rod(metal,crank,a,.013)
    b.box(tire,a[0],a[1],a[2]*1.44,.084,.027,.087,true)
    b.rod(metal,[.317,1.039,0],[.327,1.056,side*.201],.012)
    b.rod(leather,[.327,1.056,side*.201],[.202,1.027,side*.262],.021)
  }
  b.tube(metal,[head,[.28,.961,0],[.317,1.039,0]],[.016])
  b.tube(metal,rim(-.086,.279,.095,14).map(([u,v])=>[u,v,.048]),[.012],4)
  b.rod(tire,[-.524,.283,.053],[-.086,.184,.048],.008)
  b.rod(tire,[-.524,.388,.053],[-.086,.374,.048],.008)
  b.box(leather,-.536,.733,0,.409,.026,.181,true)
  b.rod(metal,[-.538,height,.057],[-.709,.731,.079],.012)
  b.rod(metal,[-.538,height,.057],[-.361,.731,.079],.012)
}

function lantern(b:StreetMesh,glow:StreetMesh,x:number,z:number) {
  b.frame(x,z)
  glow.frame(x,z)
  // Molded base, flared neck, frosted glass and a rain hood.
  const column=(mesh:StreetMesh,color:number,profile:number[][],n=9)=>{
    mesh.tube(color,profile.map(([y])=>[0,y,0]),profile.map(([,r])=>r),n)
  }
  column(b,iron,[[-.019,.157],[.052,.157],[.079,.113],[.52,.097],[.604,.074],[.645,.051],
    [2.57,.046],[2.69,.091],[2.742,.148],[2.805,.156]])
  column(b,brass,[[.573,.119],[.613,.12],[.638,.075]])
  column(glow,0xffeabc,[[2.802,.14],[3.187,.215]],6)
  column(b,iron,[[3.167,.229],[3.204,.244],[3.35,.071],[3.357,.094],[3.39,.048],[3.481,.001]],8)
  for(let j=0;j<6;j++){
    const a=j*PI/3
    b.rod(iron,[.14*cos(a),2.793,.14*sin(a)],[.215*cos(a),3.176,.215*sin(a)],.012,.012,4)
  }
}

function treeGuard(b:StreetMesh,vines:StreetMesh,x:number,z:number,i:number) {
  const rotation=(x>7&&x<15) ? PI/2 : 0
  b.frame(x,z,rotation)
  vines.frame(x,z,rotation)
  const r=random(21+i*13),h=.405+r()*.155
  for(const side of [-1,1]){
    for(const y of [.073,h]){
      b.rod(iron,[-.632,y,side*.386],[.632,y,side*.386],.016,.016,4)
      b.rod(iron,[side*.61,y,-.397],[side*.61,y,.397],.016,.016,4)
    }
    for(let j=-4;j<=4;j++){
      const u=j*.153
      b.rod(iron,[u,.064,side*.386],[u,h,side*.386],.012,.011,4)
    }
    for(let j=-1;j<=1;j++)b.rod(iron,[side*.61,.064,j*.19],[side*.61,h,j*.19],.012,.011,4)
    for(const sign of [-1,1]){
      const a=side*.61, c=sign*.386
      b.tube(iron,[[a,-.015,c],[a,h,c],[a,h+.047,c],[a,h+.07,c]],[.022,.022,.032,.002],5)
    }
    spray(vines,r,[.38*side,.185,z>0?.055:-.055],.218,49,[0x465633,0x657645,0x97a04f],.173,1.29)
  }
}

function contacts(g:T.Group) {
  // Most of this curb lies outside the high-resolution sun shadow map.
  // A single soft decal batch seats each fitting against the stone.
  const b=new StreetMesh(),n=64,rgba=new Uint8Array(n*n*4)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const r=Math.hypot(i+.5-n*.5,j+.5-n*.5)/(n*.5)
    rgba.set([255,255,255,Math.floor(255*Math.max(0,1-r*r)**2)],4*(j*n+i))
  }
  const map=new T.DataTexture(rgba,n,n)
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  for(const [x,,z] of [...curbTrees,...distant]){
    b.frame(x,z,x>7&&x<15 ? PI/2 : 0)
    b.patch(0,-.009,0,2.18,1.26)
  }
  b.frame(0,0)
  for(const [x,z] of [[-1.64,-16.52],[14.55,-5.76],[7.45,-.68],[5.437,-10.37]])b.patch(x,-.008,z,.89,.77)
  b.frame(-.559,-16.57,.114)
  b.patch(0,-.008,0,2.03,.68)
  for(const u of [-.52,.52])b.patch(u,-.008,0,.526,.164)
  const m=new T.MeshLambertMaterial({map,color:0x211b18,transparent:true,depthWrite:false,opacity:.59})
  b.draw(g,'pavement contacts',m)
}

export function streetProps(g:T.Group) {
  contacts(g)
  const b=new StreetMesh(),glow=new StreetMesh(),vines=new StreetMesh()
  const shrubs=new T.MeshLambertMaterial({side:T.DoubleSide})
  cycle(b,-.559,-16.57)
  lantern(b,glow,-1.64,-16.52)
  lantern(b,glow,14.55,-5.76)
  lantern(b,glow,7.45,-.68)
  lantern(b,glow,5.437,-10.37)
  const r=random(362)
  const up=vec(0,1,0),colors=[0xab7044,0xd18845,0xbc6039,0xd4a655]
  for(const [i,[x,,z]] of [...curbTrees,...distant].entries()){
    treeGuard(b,vines,x,z,i)
    // A few fallen leaves on the pavers and the gutter side of each well.
    const sign=x>7&&x<15 ? (x>10?1:-1) : (z< -12?-1:1)
    for(let j=0;j<36;j++){
      const u=r()*3.84-1.92, v=(r()*1.78-.64)*sign
      const h=sign*v<-.53?-.135:-.005
      const a=r()*2*PI,l=.056+.077*r(),dx=l*sin(a),dz=l*cos(a)
      vines.leaf(colors[j%4],[u,h,v],[u+dx*.46+dz*.32,h+.012,v+dz*.46-dx*.32],
        [u+dx,h+.009,v+dz],[u+dx*.47-dz*.376,h+.011,v+dz*.47+dx*.376],up,.83+r()*.55)
    }
  }
  b.draw(g,'cycle, lanterns and ironwork',mat(0xffffff,.476,.329),true)
  glow.draw(g,'street lamps',lit(0xffdf9f,2.56))
  vines.draw(g,'pavement foliage',shrubs)
}
