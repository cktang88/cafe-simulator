import * as T from 'three'
import {travelCup,grain} from './brand'
import {group,pbr,place,mat,lit,cyl,lathe,random,ball,batch,box,model,shade,shape,canvasTex,line,type Point} from './build'
import {makeBar} from './bar'
import {Leaflets} from './leaflets'
import {branchingVeins,translucentLeaves} from './plantDetails'
import {ibl} from './probe'
import type {Lens} from './lens'
import type {Brand} from '../sim'

function beans(g:T.Group){
 const r=random(239)
 const roast=mat(0x522719,.35),noise=grain(243)
 noise.repeat.set(.088,.046)
 roast.bumpMap=noise;roast.bumpScale=.00019;roast.vertexColors=true
 // Split along a wavy seam. Darken the walls of the fissure and the
 // underside, leaving a pair of thin ridges to catch the window light.
 for(const [x,z] of [[-86,12],[-96,25],[-102,14],[-76,28],[-86,36],[-72,8],
   [-113,10],[-108,33],[-65,17],[-122,29],[-127,16],[-104,53]]){
  const m=roast.clone()
  m.color.multiplyScalar(.65+r()*.65);m.roughness=.22+r()*.19
  const geo=new T.SphereGeometry(1,56,32),p=geo.attributes.position
  const color:number[]=[],seed=r()*7,width=.0037+r()*.0008
  for(let i=0;i<p.count;i++){
   const [x,y,z]=[p.getX(i),p.getY(i),p.getZ(i)]
   const u=x+.098*Math.sin(4*z+seed),split=Math.exp(-(u**2)*52)*Math.max(0,y)
   const skin=1+.027*Math.sin(19*x+seed)*Math.sin(24*z+9*y)+.022*Math.sin(7*x+11*y)
   p.setXYZ(i,width*x*skin,.003*skin*(y>0?y*.82-split*.44:y),z*.00625*skin)
   const value=(1-.81*split)*(.58+.42*y)*(skin**9)
   color.push(value,value,value)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.computeVertexNormals()
  const b=group(g,x/1000,0,z/1000,r()*Math.PI)
  const roll=(r()-.51)*1.64
  shape(b,geo,m,0,.00285+.001*Math.sin(roll)**2).rotation.z=roll
  shade(b,0,0,0,.018,.022,.93,.57)
 }
}

function napkin(g:T.Group){
 const linen=pbr('linen',0xe3aa76,.83,.526,2.74,.95)
 linen.side=T.DoubleSide;linen.vertexColors=true
 const cloth=group(g,-.166,0,-.073,.54)
 const thread=mat(0x81654c,.9)
 // Gather a folded bar towel along a diagonal, with a loose roll on the
 // near edge. Keep both hems on the same surface as the woven fabric.
 function drape(u:number,v:number,layer:number):Point{
  const a=u+.018*Math.sin(v*20+u*11)+.012*Math.sin(u*22+v*16)
  const b=v+.009*Math.sin(u*33)+.005*Math.cos(v*50+u*26)
  const ridge=(c:number,w:number)=>Math.exp(-(((b-c)/w)**2))
  const slack=.73+.27*Math.sin(a*47+b*16)
  const roll=ridge(.04+.022*Math.sin(44*a),.017)
  const fold=ridge(-.006-.018*Math.cos(36*a),.021)
  const lip=ridge(-.054+.013*Math.cos(24*a),.014)
  const wrinkles=.0022*Math.sin(104*a+55*b)**2+.0011*Math.sin(145*b+14*a)**2
  const tuck=1-.84*Math.exp(-(((v-.065)/.017)**2))
  const crest=Math.exp(-(((a-.024)/.033)**2+((v-.032)/.052)**2))
  const drape=slack*(.016*roll+.026*fold+.017*lip+wrinkles)+.031*crest
  const corner=Math.exp(-(((a+.042)/.018)**2+((v-.065)/.029)**2))
  const rollUnder=.009*corner+.0027*Math.exp(-(((v-.065)/.019)**2))*Math.sin(a*78)+.002*Math.sin(a*36+b*53)
  return [a+layer*.001,.0009+layer*.0013+Math.max(0,drape*tuck*(.82+.18*layer)+rollUnder),b-layer*.0014]
 }
 for(const layer of [0,1]){
  const geo=new T.PlaneGeometry(.238,.13,180,108)
  geo.rotateX(-Math.PI/2)
  const p=geo.attributes.position,color:number[]=[]
  for(let j=0;j<p.count;j++){
   const u=p.getX(j),v=p.getZ(j),xyz=drape(u,v,layer)
   p.setXYZ(j,...xyz)
   const dye=(.68+.32*layer)*(.63+Math.min(.47,xyz[1]*19))
   color.push(dye,dye,dye)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
  geo.computeVertexNormals()
  shape(cloth,geo,linen)
  for(const offset of [0,.003]){
   const points=Array.from({length:101},(_,i)=>drape((i/100-.5)*.238,.065-offset,layer))
   line(cloth,thread,points,offset?.00022:.0007,7,138)
  }
 }
 shade(cloth,0,0,.006,.344,.197,.87,.6)
}

function stoneware(g:T.Group){
 const glaze=canvasTex(2048,256,c=>{
  const r=random(457)
  c.fillStyle='#f5e2c6';c.fillRect(0,0,2048,256)
  for(let i=0;i<9000;i++){
   c.fillStyle=['#834423','#6f3b2185','#47230f90'][i%3]
   c.beginPath();c.ellipse(r()*2048,r()*256,.42+r()**5*2.2,.29+r()**4*1.7,0,0,2*Math.PI);c.fill()
  }
  for(let i=0;i<2048;i++){
   const y=255*(1-10/15)-4+Math.sin(i*.016)
   c.fillStyle='#804221';c.fillRect(i,y,1,10+r()*3)
   c.fillStyle='#562210d0';c.fillRect(i,y+2,1,2+r())
  }
 })
 const clay=new T.MeshPhysicalMaterial({map:glaze,roughness:.31,clearcoat:.84,clearcoatRoughness:.15,bumpMap:glaze,bumpScale:.000028})
 lathe(g,clay,[[0,.002],[.061,.002],[.062,0],[.069,0],[.07,.002],[.084,.004],
  [.095,.007],[.101,.011],[.104,.016],[.104,.0185],[.103,.02],[.101,.02],
  [.099,.018],[.092,.013],[.072,.009],[0,.008]],144)
 shade(g,0,0,0,.289,.27,.82,.6)
 shade(g,0,.009,0,.18,.106,.86)
}
// A runner overhangs the sill. Branching veins, slight twists in each blade
// and transmitted light give the window a natural break along the top.
function trailingVine(g:T.Group){
 const leaves=new Leaflets(12),r=random(935),stem=mat(0x524b17,.47)
 const vine:Point[]=[[.022,.243,-.067],[.043,.216,-.06],[.067,.2,-.064],
  [.109,.188,-.069],[.143,.159,-.07],[.147,.145,-.069],[.158,.11,-.069]]
 line(g,stem,vine,.0009,7)
 for(let i=1;i<vine.length;i++){
  const [x,y,z]=vine[i]
  for(const side of [-1,1]){
   const tip:Point=[x+side*(.008+r()*.012),y+.007*r(),z+.023*r()]
   line(g,stem,[[x,y,z],tip],.00046,6)
   const width=.011+r()*.004,length=.025+r()*.015
   const twist=side*r()*1.31,lean=side*r()*.72
   const tint=new T.Color(0x536421).multiplyScalar(.56+r()*.91)
   leaves.add(tint,(t,s)=>{
    const breadth=Math.sin(t*Math.PI)**.66*(1.26-.64*t)
    const u=width*breadth*s
    return new T.Vector3(tip[0]+u+lean*length*t,
      tip[1]-t*length+.008*breadth*Math.abs(s)+.003*Math.sin(t*Math.PI),
      tip[2]+t*.01+twist*u-.002*Math.abs(s)*breadth+.004*Math.sin(t*Math.PI))
   })
  }
 }
 const plant=leaves.draw(g,'Golden pothos',branchingVeins())
 translucentLeaves(plant.material)
}
export function frameIntro(lens:Lens){
 const a=lens.camera.aspect
 lens.camera.fov=a<1.15?33:32.8
 lens.camera.near=.008
 lens.config.clip.value.set(.008,70)
 const distance=.407
 lens.camera.position.set(0,.123,distance)
 lens.camera.lookAt(0,.0805,0)
 lens.camera.setViewOffset(1000*a,1000, a<1.15?0:-Math.min(.213*a,.43)*1000,0,1000*a,1000)
 lens.camera.updateProjectionMatrix()
 lens.config.focus.value=.405
 lens.config.aperture.value=Math.min(36,1/lens.config.pixel.value.y*.016)
 lens.config.exposure.value=.89
}
export async function intro(lens:Lens,b:Brand,backdrop=false,blank=false){
 const g=lens.staticRoot
 const {root,relabel}=travelCup(b,blank)
 g.add(root)
 if(backdrop)root.traverse(o=>{
   if(o instanceof T.Mesh){
    o.material.colorWrite=false
    o.material.depthWrite=false
   }
 })

 const counter=pbr('timber',0xfff5d9,1.81,.91,1.48,.58)
 counter.color.multiplyScalar(.84)
 box(g,counter,0,-.017,0,1.32,.034,.629,.004)
 shade(g,0,0,0,.166,.17,.69,.33)
 shade(g,0,.00015,0,.094,.094,.88,.5)
 beans(g)
 napkin(g)
 const plate=group(g,.148,0,-.069)
 stoneware(plate)
 const [env,bread]=await Promise.all([ibl(),model('croissant')])
 if(!lens.staticRoot.parent)return relabel
 bread.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  o.material=o.material.clone()
  o.material.roughness=.623
  o.material.normalScale.set(1.47,1.47)
  o.material.color.setRGB(1.49,1.46,1.08)
 })
 place(plate,bread,.004,.01,-.003,.452).scale.setScalar(.948)
 const r=random(714)
 // A second, shallower focus setup at the service bar. The shop behind it
 // has real distance, so the same optics also resolve the contour of the lid.
 const body=mat(0x211107,.76),frame=mat(0x211006,.56),bronze=mat(0x502e1c,.28,.78)
 const lamps=lit(0xffae62,.66)
 const sky=lit(0xffedcd,1.42)
 const back=group(g)
 box(back,body,-.48,-.616,-1.41,3.16,.95,.89)
 for(let i=0;i<21;i++)box(back,frame,-1.25+i*.094,-.261,-.951,.088,.25,.04,.004)
 box(back,pbr('walnut',0x532b12),-.48,-.142,-1.396,3.16,.027,.937,.007)
 box(back,body,-1.14,.26,-3.01,2.98,4,.14)
 box(back,frame,0,1.3,-1.8,6,.16,5)
 const machine=place(back,makeBar(),-.564,-.142,-1.726,.3)
 machine.scale.setScalar(.61)
 machine.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  const material=o.material
  o.material=material.clone()
  o.material.onBeforeCompile=material.onBeforeCompile
  if(material.isMeshBasicMaterial)o.material.color.multiplyScalar(.061)
  else o.material.color.multiply(new T.Color(0xeec4a6)).multiplyScalar(.51)
 })
 for(let i=0;i<4;i++){
   box(back,frame,-1.39,.057+i*.374,-2.84,2.66,.045,.41)
   for(let j=0;j<14;j++)if(r()<.72){
     const h=.134+r()*.141
     cyl(back,j%5?frame:bronze,-2.56+j*.175,.084+i*.374+h/2,-2.86,.047,h)
   }
 }
 for(let i=0;i<4;i++){
   const x=-.152-i*.258,z=-.633-i*.347,y=.266+r()*.004
   cyl(back,body,x,.81,z,.004,1.1)
   ball(back,lamps,x,y,z,.029+i*.0006)
 }
 const window=group(back,-.082,.176,-1.562,-.835)
 box(window,sky,.41,.85,-.384,2.47,3,.03)
 for(let i=0;i<7;i++)box(window,frame,-.25+.212*i,.572,-.02,.029,2.7,.057)
 for(let i=0;i<6;i++)box(window,frame,.52,-.31+.237*i,-.02,1.66,.025,.04)
 const greens=[lit(0xbaa251,.46),lit(0xe7c669,.52),mat(0x526122)]
 for(let i=0;i<1260;i++){
   const fl=ball(window,greens[i%3],-.44+r()*1.61,r()*.98-.28,-.36+r()*.17,.012+r()*.052,6)
   fl.scale.set(.34,1,.28);fl.rotation.set(r(),r(),r()*3.14)
 }
 batch(back)
 trailingVine(g)
 back.traverse(o=>o.castShadow=false)
 lens.scene.environment=env;lens.scene.environmentIntensity=.33
 const sun=new T.DirectionalLight(0xffe8be,8.88)
 sun.position.set(.72,.45,-.936)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-.31,right:.31,bottom:-.31,top:.31,near:.05,far:2})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.00021;sun.shadow.radius=5
 const fill=new T.DirectionalLight(0xffe7d7,.84)
 fill.position.set(.49,.34,.8)
 lens.scene.add(sun,fill,new T.HemisphereLight(0xffedcc,0xd27d49,.34))
 const glint=new T.PointLight(0xffc792,.006,.17,1.9)
 glint.position.set(-.075,.066,.133);lens.scene.add(glint)
 const edge=new T.PointLight(0xffdfb6,.134,.95)
 edge.position.set(.132,.182,-.34);lens.scene.add(edge)
 const cutter=mat(0x26201b)
 cutter.colorWrite=false;cutter.depthWrite=false
 for(let i=0;i<3;i++){
   const beam=box(g,cutter,.55,.334,-.908+i*.17,.02,.69,.036)
   beam.rotation.x=.02
 }
 for(let i=0;i<31;i++){
  const leaf=ball(g,cutter,.58,.322+r()*.114,-.83+r()*.267,.008+r()*.012,8)
  leaf.scale.set(1,1.4,.47);leaf.rotation.x=r()*2
 }
 frameIntro(lens)
 if(backdrop){
   lens.camera.setViewOffset(1000*lens.camera.aspect,1000,-.198*1000*lens.camera.aspect,0,1000*lens.camera.aspect,1000)
   lens.camera.updateProjectionMatrix()
 }
 return relabel
}
