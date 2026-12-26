import * as T from 'three'
import {travelCup,grain} from './brand'
import {group,pbr,place,mat,lit,cyl,lathe,random,ball,batch,box,model,shade,shape,rod,plane,dispose} from './build'
import {saucer} from './shop'
import {makeBar} from './bar'
import {ibl} from './probe'
import type {Lens} from './lens'
import type {Brand} from '../sim'

function bean(g:T.Group,x:number,z:number,angle:number,roll:number,m:T.Material){
 const b=group(g,x,.003,z,angle)
 b.rotation.z=roll
 const geo=new T.SphereGeometry(1,18,12),p=geo.attributes.position
 for(let i=0;i<p.count;i++){
  const [x,y,z]=[p.getX(i),p.getY(i),p.getZ(i)]
  const crease=Math.exp(-Math.pow((x+.076*Math.sin(5*z))/.128,2))
  p.setXYZ(i,.00415*x,.0034*(y>0?y*.67-crease*.38:y),z*.0068)
 }
 geo.computeVertexNormals()
 shape(b,geo,m);shade(g,x,.0001,z,.017,.017,.86)
}
function napkin(g:T.Group){
 const linen=pbr('linen',0xd2b28d,.61,.35,1.75,.95)
 linen.side=T.DoubleSide
 const geo=new T.PlaneGeometry(.254,.151,165,96)
 geo.rotateX(-Math.PI/2)
 const p=geo.attributes.position
 for(let j=0;j<p.count;j++){
  const u=p.getX(j),v=p.getZ(j)
  const x=u+.009*Math.sin(v*52+u*23)+.008*Math.cos(u*31+v*21)
  const z=v+.012*Math.sin(u*37)+.003*Math.sin(v*85+u*56)+.01*Math.sin(59*u+v*4.7)
  const billow=Math.exp(-(u**2*146+v**2*189))
  const edge=Math.min(1,Math.max(0,(.077-Math.abs(v))*128),Math.max(0,(.127-Math.abs(u))*82))
  const lift=.0008+(edge*.79+.21)*(.0055*Math.pow(Math.sin(x*93+z*36),2)+billow*(.005+.03*Math.pow(.5+.5*Math.cos(x*83+z*56+Math.cos(v*44+x*23)),2)))
  p.setXYZ(j,x,lift,z)
 }
 geo.computeVertexNormals()
 const cloth=shape(g,geo,linen,-.158,0,-.072)
 cloth.rotation.y=.43
 const fold=cloth.clone()
 fold.scale.y=.4;fold.position.z+=.004
 g.add(fold)
 shade(g,-.17,.0002,-.046,.29,.19,.92).rotation.set(-Math.PI/2,0,.44)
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
 lens.config.focus.value=.375
 lens.config.aperture.value=Math.min(36,1/lens.config.pixel.value.y*.018)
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
 const counter=pbr('timber',0xffe7bd,2.13,1.006,.95,.76)
 counter.color.multiplyScalar(1.45)
 box(g,counter,0,-.017,0,1.32,.034,.629,.004)
 shade(g,0,0,0,.176,.175,.76,.33)
 shade(g,-.061,.00021,.045,.245,.125,.64,.67).rotation.set(-Math.PI/2,0,.54)
 shade(g,0,.00015,0,.094,.094,.88,.5)
 const dark=mat(0x714131,.27)
 dark.bumpMap=grain(243);dark.bumpScale=.000025
 const r=random(714)
 for(let i=0;i<12;i++){
   const x=-.119+r()*.074,z=.021+r()*.047
   bean(g,x,z,r()*Math.PI,r()*.98,dark)
 }
 napkin(g)
 const plate=mat(0xbba27f,.36)
 saucer(g,plate,.151,.001,-.033,1.235)
 shade(g,.14,.001,-.033,.287,.262,.76,.53)
 const [env,bread]=await Promise.all([ibl(),model('croissant')])
 if(!lens.staticRoot.parent)return relabel
 place(g,bread,.158,.023,-.029,.382).scale.setScalar(.976)
 shade(g,.139,.014,-.027,.172,.091,.64)
 // A second, shallower focus setup at the service bar. The shop behind it
 // has real distance, so the same optics also resolve the contour of the lid.
 const body=mat(0x281609,.76),frame=mat(0x392110,.56),bronze=mat(0x9b5332,.28,.78)
 const lamps=lit(0xffab58,.95)
 const sky=lit(0xffedbd,.67)
 const back=group(g)
 box(back,body,-.48,-.64,-1.41,3.16,.95,.89)
 box(back,pbr('walnut',0x9f6e4f),-.48,-.136,-1.41,3.16,.077,.89)
 box(back,body,-1.14,.26,-3.01,2.98,4,.14)
 box(back,frame,0,1.3,-1.8,6,.16,5)
 const machine=place(back,makeBar(),-.49,-.129,-1.785,-.20)
 machine.scale.setScalar(.72)
 for(let i=0;i<4;i++){
   box(back,frame,-1.39,.057+i*.374,-2.84,2.66,.045,.41)
   for(let j=0;j<14;j++)cyl(back,j%5?frame:bronze,-2.56+j*.175,.174+i*.374,-2.86,.047,.195)
 }
 for(let i=0;i<7;i++){
   const x=-.189-i*.225,z=-.633-i*.344,y=.272+r()*.03
   cyl(back,body,x,.81,z,.004,1.1)
   ball(back,lamps,x,y,z,.029+i*.0031)
 }
 const window=group(back,.061,.162,-1.35,-.705)
 box(window,sky,.63,.85,-.384,2.47,3,.03)
 for(let i=0;i<7;i++)box(window,frame,-.25+.244*i,.572,-.02,.029,2.7,.057)
 for(let i=0;i<6;i++)box(window,frame,.52,-.31+.237*i,-.02,1.66,.025,.04)
 const greens=[lit(0x8a883d,.15),lit(0x9f842d,.24),mat(0x373c18)]
 for(let i=0;i<420;i++){
   const fl=ball(window,greens[i%3],-.31+r()*1.46,r()*.98-.28,-.26+r()*.16,.028+r()*.092,6)
   fl.scale.set(.34,1,.28);fl.rotation.set(r(),r(),r()*3.14)
 }
 batch(back)
 const plant=await model('potted_plant_04')
 place(g,plant,.213,.365,-.263,-.61).scale.set(.8,-.8,.8)
 back.traverse(o=>o.castShadow=false)
 lens.scene.environment=env;lens.scene.environmentIntensity=.33
 const sun=new T.DirectionalLight(0xffe4be,6.94)
 sun.position.set(.948,.532,-.438)
 sun.castShadow=true;sun.shadow.mapSize.set(1024,1024)
 Object.assign(sun.shadow.camera,{left:-.31,right:.31,bottom:-.31,top:.31,near:.05,far:2})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.00045;sun.shadow.radius=3
 const fill=new T.DirectionalLight(0xffe6cc,.77)
 fill.position.set(.37,.28,.8)
 lens.scene.add(sun,fill,new T.HemisphereLight(0xffedcc,0xd27d49,.34))
 const glint=new T.PointLight(0xffc792,.009,.17,1.9)
 glint.position.set(-.075,.066,.133);lens.scene.add(glint)
 const cutter=mat(0x26201b)
 cutter.colorWrite=false;cutter.depthWrite=false
 for(let i=0;i<3;i++){
   const beam=box(g,cutter,.66,.434,-.457+i*.204,.02,.81,.026)
   beam.rotation.x=.02
 }
 for(let i=0;i<12;i++){
  const leaf=ball(g,cutter,.68,.327+r()*.14,-.25+r()*.404,.021,8)
  leaf.scale.set(1,1.4,.45);leaf.rotation.x=r()*2
 }
 frameIntro(lens)
 if(backdrop){
   lens.camera.setViewOffset(1000*lens.camera.aspect,1000,-.198*1000*lens.camera.aspect,0,1000*lens.camera.aspect,1000)
   lens.camera.updateProjectionMatrix()
 }
 return relabel
}
