import {underprint} from '../identity/paper'
import * as T from 'three'
import type {Brand} from '../sim'
import {canvasTex,lathe,mat,group,cyl,random,ball} from './build'

const paths:Record<string,string>={
 sun:'M5.5 15a6.5 6.5 0 0 1 13 0M2 15h20M5 18h14M9 21h6M12 2v3M5 4.4l1.8 2.1M19 4.4l-1.8 2.1M2 9l1.8.8M22 9l-1.8.8',
 cup:'M4 9h14v7q0 5-4 5H8q-4 0-4-5z M18 9h1a3.5 3.5 0 0 1 0 7h-1M7 2v3M11 2v3M15 2v3',
 leaf:'M20 3C17 7 7 3 4 12a7 7 0 0 0 10 8C22 17 22 7 20 3ZM2 22l13-11',
 peak:'M3 20 11 4l4 8 3-4 5 12ZM8 10l2 2 2-2 3 2',
 flower:'M9 8a3.5 3.5 0 1 1 6 0a3.5 3.5 0 1 1 2 6a3.5 3.5 0 1 1-5 3a3.5 3.5 0 1 1-5-3a3.5 3.5 0 1 1 2-6ZM9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0',
 cat:'M4 10Q2 6 3 3L9 6Q12 5 15 6L21 3Q22 6 20 10C26 25-2 25 4 10ZM8 12v1M16 12v1M11 16h2',
 wheat:'M2 22 19 5 M7 17q-5-2-4-8 6 2 4 8 6-2 8 4-6 1-8-4M12 12q-5-2-4-8 6 2 4 8 6-2 8 4-6 1-8-4 M16 8q-1-6 6-6 0 7-6 6',
 pastry:'M3 18Q0 5 12 5T21 18Q20 20 18 17Q12 11 6 17Q3 20 3 18ZM7 6l3 8M17 6l-3 8 M3 10l4 6M21 10l-4 6'
}
export function stamp(c:CanvasRenderingContext2D,b:Brand,x:number,y:number,r:number,paper?:string){
 c.save();c.translate(x,y);c.scale(r/100,r/100)
 const base=underprint(paper,b.color)
 if(base){c.fillStyle=base;c.beginPath();c.arc(0,0,100,0,Math.PI*2);c.fill()}
 c.fillStyle=c.strokeStyle=b.color;c.lineCap=c.lineJoin='round'
 for(const [rad,line] of [[96,3.5],[89,1.25]]){
   c.beginPath();c.lineWidth=line;c.arc(0,0,rad,0,Math.PI*2);c.stroke()
 }
 function arc(text:string,d:number,fs:number,letter:number){
   c.font='800 '+fs+'px "DM Sans Variable", sans-serif'
   const letters=Array.from(text),sum=letters.reduce((a,ch)=>a+c.measureText(ch).width+letter,0)
   const center=Math.abs(d),scale=Math.min(1,center*2.95/sum)
   c.save();c.rotate(-scale*sum/(d*2));c.textAlign='center'
   for(const ch of letters){
     const k=(c.measureText(ch).width+letter)*scale/(d*2)
     c.rotate(k);c.save();c.translate(0,-d);c.scale(scale,1);c.fillText(ch,0,0);c.restore();c.rotate(k)
   }
   c.restore()
 }
 arc(b.name.trim().toUpperCase()||'YOUR CAFÉ',67,20,2.4)
 arc('COFFEE HOUSE',-78,14,2.7)
 for(const i of [-72,72]){c.beginPath();c.moveTo(i,1);c.lineTo(i+4,7);c.lineTo(i,13);c.lineTo(i-4,7);c.fill()}
 c.translate(-45,-45);c.scale(90/24,90/24);c.lineWidth=1.65;c.stroke(new Path2D(paths[b.logo]||paths.sun))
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
