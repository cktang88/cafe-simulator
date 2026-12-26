import {imprint,type Impression} from '../identity/print'
import {underprint} from '../identity/paper'
import * as T from 'three'
import type {Brand} from '../sim'
import {canvasTex,lathe,mat,group,cyl,random,ball} from './build'

export function stamp(c:CanvasRenderingContext2D,b:Brand,x:number,y:number,r:number,paper?:string){
 c.save();c.translate(x,y);c.scale(r/100,r/100)
 const base=underprint(paper,b.color)
 if(base){c.fillStyle=base;c.beginPath();c.arc(0,0,100,0,Math.PI*2);c.fill()}
 impressions(c,b.color,imprint(b))
 c.restore()
}

export function impressions(c:CanvasRenderingContext2D,ink:string,layers:Impression[]){
 c.save()
 c.fillStyle=c.strokeStyle=ink;c.lineCap=c.lineJoin='round'
 c.textAlign='center';c.textBaseline='alphabetic'
 for(const p of layers){
   c.save();c.translate(p.x,p.y)
   if('d' in p){
     c.scale(p.scale,p.scale)
     const shape=new Path2D(p.d)
     if(p.stroke){c.lineWidth=p.stroke;c.stroke(shape)}
     else c.fill(shape,'evenodd')
   }else{
     c.rotate(p.angle);c.scale(p.scale,1)
     c.font=p.weight+' '+p.size+'px '+p.family
     c.fillText(p.text,0,0)
   }
   c.restore()
 }
 c.restore()
}
export function grain(seed=0){
 const r=random(seed)
 const map=canvasTex(512,512,c=>{
  const data=c.createImageData(512,512)
  for(let i=0;i<data.data.length;i+=4){
   const a=r()*240
   data.data.set([a,a,a,255],i)
  }
  c.putImageData(data,0,0)
 })
 map.colorSpace=T.NoColorSpace
 map.wrapS=map.wrapT=T.RepeatWrapping
 return map
}
export function travelCup(brand:Brand,blank=false){
 const g=new T.Group(),noise=grain(123)
 noise.repeat.set(3.6,1.75)
 const wrap=canvasTex(2048,1024,()=>{})
 function relabel(b:Brand){
  const c=(wrap.image as HTMLCanvasElement).getContext('2d')!
  c.fillStyle='#fff6e8';c.fillRect(0,0,2048,1024)
  if(!blank){
    c.save();c.translate(1024,510);c.scale(1.02,1);stamp(c,b,0,0,226,'#fff6e8');c.restore()
  }
  wrap.needsUpdate=true
 }
 relabel(brand)
 const paper=new T.MeshStandardMaterial({map:wrap,roughness:.79,bumpMap:noise,bumpScale:.000034})
 // Printed, uncoated stock. The lip and the folded seam cast very short
 // occlusion gradients which remain visible on small WebGL displays.
 paper.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 uvPaper=vMapUv;
   float edge=(1.-smoothstep(0.,.074,uvPaper.y))*.38+
     .68*pow(smoothstep(.92,1.,uvPaper.y),3.);
   float fibre=texture2D(bumpMap,uvPaper*vec2(2.1,1.2)).r-.5;
   float dust=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))-.5;
   float side=1.-smoothstep(.015,.205,abs(uvPaper.x-.5));
   diffuseColor.rgb*=vec3(1.,.987,.97)*(1.-edge)*(.80+side*.2+fibre*.175+dust*.091);
  `)
 }
 const fiber=mat(0xaa8872,.72)
 const wall=new T.CylinderGeometry(.046,.0318,.128,128,4,true)
 const body=new T.Mesh(wall,paper);body.position.y=.066;body.rotation.y=Math.PI;body.castShadow=body.receiveShadow=true;g.add(body)
 lathe(g,fiber,[[0,.002],[.0307,.002],[.031,.0003],[.03135,0],[.0317,.0004],[.03187,.0026],[.0314,.003]],96)
 const lid=mat(0x1a1918,.55)
 lid.bumpMap=noise;lid.bumpScale=.000016
 const top=lathe(g,lid,[[0,.145],[.029,.145],[.03,.1451],[.032,.146],[.0328,.149],[.033,.150],[.0336,.1505],[.038,.1505],[.0386,.1503],[.039,.1498],[.0394,.149],[.041,.1385],[.0416,.1375],[.0448,.137],[.046,.1365],[.0466,.1359],[.0469,.135],[.0475,.133],[.048,.1326],[.0484,.132],[.0484,.130],[.0481,.1296],[.048,.1294],[.0475,.127],[.0471,.1269],[.0468,.127],[.046,.129],[.043,.131],[0,.131]].reverse(),128)
 const attr=top.geometry.attributes.position
 for(let i=0;i<attr.count;i++){
  const y=attr.getY(i),z=attr.getZ(i),x=attr.getX(i)
  const k=Math.min(1,Math.max(0,(y-.137)/.012))
  const raised=Math.exp(-(x*x/.00016+(z-.036)**2/.00008))
  attr.setY(i,y+k*(.024*z+.005*raised))
 }
 top.geometry.computeVertexNormals()
 const spout=group(g,0,0,0,.865)
 spout.add(top)
 const slot=ball(spout,mat(0x070402),0,.15595,.036,.002)
 slot.scale.set(2.1,.18,.79)
 const vent=cyl(spout,mat(0x050403),0,.1456,-.024,.00087,.0004)
 vent.position.y=.145
 return {root:g,relabel}
}
