import * as T from 'three'
import {travelCup,grain} from './brand'
import {group,pbr,place,mat,lit,cyl,lathe,random,ball,batch,box,model,shade,shape,rod,plane,dispose} from './build'
import {saucer} from './shop'
import {environment} from './build'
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
 const linen=mat(0x937657,.97)
 linen.side=T.DoubleSide
 linen.bumpMap=grain(347);linen.bumpScale=.00022;linen.bumpMap.repeat.set(2,2)
 const geo=new T.PlaneGeometry(.32,.157,76,46)
 geo.rotateX(-Math.PI/2)
 const p=geo.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i),d=Math.min(1,Math.max(0,(.163-x)*18))
  const folds=Math.pow(.5+.48*Math.cos(x*71+z*36+Math.cos(z*47+x*13)),2)
  p.setY(i,.001+d*(.004+.019*folds+.0024*Math.sin(x*205+z*55)))
  p.setZ(i,z+.009*Math.sin(x*43))
 }
 geo.computeVertexNormals()
 const cloth=shape(g,geo,linen,-.269,0,-.015);cloth.rotation.y=-.45
 shade(g,-.27,-.0001,-.015,.442,.24,.68)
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
 lens.config.aperture.value=Math.min(36,1/lens.config.pixel.value.y*.026)
 lens.config.exposure.value=.89
}
export async function intro(lens:Lens,b:Brand){
 const g=lens.staticRoot
 const {root,relabel}=travelCup(b)
 g.add(root)
 const counter=pbr('timber',0xffdcaa,1.7,.68,.5,.86)
 counter.color.multiplyScalar(1.3)
 box(g,counter,0,-.017,0,1.32,.034,.629,.004)
 shade(g,0,0,0,.176,.175,.76,.33)
 shade(g,0,.00015,0,.094,.094,.88,.5)
 const dark=mat(0x411e0b,.42)
 dark.bumpMap=grain(243);dark.bumpScale=.000025
 const r=random(714)
 for(let i=0;i<12;i++){
   const x=-.099+r()*.068,z=.01+r()*.085
   bean(g,x,z,r()*Math.PI,r()*.98,dark)
 }
 napkin(g)
 const plate=mat(0xf4dab3,.31)
 saucer(g,plate,.139,.001,-.033,1.14)
 shade(g,.14,.001,-.033,.287,.262,.76,.53)
 const [env,bread]=await Promise.all([environment(),model('croissant')])
 if(!lens.staticRoot.parent)return relabel
 place(g,bread,.139,.014,-.029,.31).scale.setScalar(.837)
 shade(g,.139,.014,-.027,.172,.091,.64)
 // A second, shallower focus setup at the service bar. The shop behind it
 // has real distance, so the same optics also resolve the contour of the lid.
 const body=mat(0x281609,.76),frame=mat(0x392110,.56),bronze=mat(0x9b5332,.28,.78)
 const lamps=lit(0xff7e20,2.3),sky=lit(0xffdf99,1.2)
 const back=group(g)
 box(back,body,0,-.55,-2.44,5,.926,1.02)
 box(back,pbr('walnut',0xab663c),0,-.07,-2.33,5,.093,1.19)
 box(back,body,-.9,.26,-3.56,4.92,4,.14)
 box(back,frame,0,1.3,-1.8,6,.16,5)
 box(back,bronze,-.549,.115,-2.28,.859,.345,.5,.052)
 for(let i=0;i<7;i++){
  cyl(back,plate,-.85+i*.093,.334,-2.154,.043,.085,.037)
  cyl(back,bronze,-.85+i*.093,.411,-2.383,.04,.25)
 }
 for(let i=0;i<4;i++){
   box(back,frame,-.99,.057+i*.374,-3.29,2.66,.045,.41)
   for(let j=0;j<14;j++)cyl(back,j%4?bronze:plate,-2.15+j*.175,.174+i*.374,-3.28,.047,.195)
 }
 for(let i=0;i<9;i++){
   const x=.075-i*.102,z=-.71-i*.24,y=.237+r()*.092
   cyl(back,body,x,.8,z,.006,1.1)
   ball(back,lamps,x,y,z,.050+i*.005)
 }
 box(back,sky,.761,.89,-2.68,1.32,3,.064)
 for(let i=0;i<6;i++)box(back,frame,.097+.238*i,.572,-2.575,.047,2.7,.081)
 for(let i=0;i<4;i++)box(back,frame,.723,.131+.358*i,-2.577,1.29,.039,.081)
 const greens=[mat(0x6a7725),mat(0x95832d),mat(0x2e4609)]
 for(let i=0;i<44;i++){
   const x=.19+r()*.51,z=-.32-r()*.8
   const fl=ball(back,greens[i%3],x,r()*.83-.02,z,.057,14)
   fl.scale.set(.49,1.3,.19);fl.rotation.set(r(),r(),r()*2.1)
 }
 batch(back)
 back.traverse(o=>o.castShadow=false)
 lens.scene.environment=env;lens.scene.environmentIntensity=.74
 const sun=new T.DirectionalLight(0xffe1b4,5.65)
 sun.position.set(.948,.756,-.386)
 sun.castShadow=true;sun.shadow.mapSize.set(1024,1024)
 Object.assign(sun.shadow.camera,{left:-.31,right:.31,bottom:-.31,top:.31,near:.05,far:2})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00018;sun.shadow.normalBias=.00045;sun.shadow.radius=3
 const fill=new T.DirectionalLight(0xffe6cc,.85)
 fill.position.set(.37,.28,.8)
 lens.scene.add(sun,fill,new T.HemisphereLight(0xffedcc,0xd27d49,.46))
 const cutter=mat(0x26201b)
 cutter.colorWrite=false;cutter.depthWrite=false
 for(let i=0;i<3;i++){
   const beam=box(g,cutter,.66,.511,-.485+i*.27,.02,.81,.048)
   beam.rotation.x=.02
 }
 for(let i=0;i<18;i++){
  const leaf=ball(g,cutter,.68,.428+r()*.14,-.168+r()*.296,.028,8)
  leaf.scale.set(1,1.4,.45);leaf.rotation.x=r()*2
 }
 frameIntro(lens)
 return relabel
}
