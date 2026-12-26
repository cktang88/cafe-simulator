import * as T from 'three'
import type {Brand} from '../sim'
import type {InteriorDesign} from '../sim/design'
import {readable} from '../design/contrast'
import {batch,box,canvasTex,cyl,group,plane,rod,shape,texture} from './build'
import type {Palette} from './interior'
import {stamp} from './brand'

const sill=.785,tau=2*Math.PI
const {sin,cos}=Math
// The three-sided sill is 228 mm deep on its room side. The hardware and
// curtain get the rear 119 mm. Leave an unbroken strip for lamps and cups.
export const dressed=(d:InteriorDesign)=>d.dressing!=='open'

function curtainMaterial(d:InteriorDesign) {
  const map=canvasTex(512,512,c=>{
    c.fillStyle=d.curtain;c.fillRect(0,0,512,512)
    // Two rows of narrow woven tape, with a deep turn-up at the hem.
    for(const y of [10,18,454,462]){
      c.fillStyle=d.accent;c.fillRect(0,y,512,3)
      c.fillStyle=d.metal;c.fillRect(0,y+3,512,1)
    }
    c.fillStyle='rgba(78,51,18,.075)';c.fillRect(0,464,512,48)
    c.fillStyle='rgba(31,21,13,.27)'
    for(let i=0;i<512;i+=6)for(const y of [29,469,506])c.fillRect(i,y,4,1)
  })
  const woven=new T.MeshStandardMaterial({map,roughness:.92,side:T.DoubleSide,normalMap:texture('linen-n',4.3,1.18),
    normalScale:new T.Vector2(.33,.33)})
  // Forward scattering from the sun behind the fabric. Fold valleys and
  // the stitched hem pass less light than the single thickness in between.
  woven.onBeforeCompile=program=>{
    program.fragmentShader=program.fragmentShader.replace('#include <opaque_fragment>',`
      #if NUM_DIR_LIGHTS > 0 || defined(CAFE_SUN)
        float litFold=clamp(-dot(normal,directionalLights[0].direction),0.,1.);
        float fabricPass=.25+.75*smoothstep(.085,.135,vMapUv.y)*(1.-smoothstep(.936,.979,vMapUv.y));
        outgoingLight+=diffuseColor.rgb*directionalLights[0].color*litFold*fabricPass*.057;
      #endif
      #include <opaque_fragment>`)
  }
  return woven
}

function curtain(parent:T.Group,m:Palette,cloth:T.Material,w:number,top:number,seed:number){
  const length=w+.095,z=.094
  rod(parent,m.brass,[-length/2,top,z],[length/2,top,z],.009,.009,8)
  for(const sign of [-1,1]){
    const x=(w*.5+.029)*sign
    rod(parent,m.brass,[x,top,.024],[x,top,z],.011,.011,8)
    rod(parent,m.brass,[x,top,.044],[x,top,.055],.025,.022,12)
    cyl(parent,m.brass,sign*length*.5,top,z,.016,.019,.016,10).rotation.z=Math.PI/2
  }
  const count=17,cols=count*6,rows=8
  const panel=new T.PlaneGeometry(1,1,cols,rows)
  const {position:p,uv}=panel.attributes
  for(let i=0;i<p.count;i++){
    const u=uv.getX(i),v=uv.getY(i),a=tau*count*u
    const fall=1-v
    const reach=fall**1.55
    const fold=a+.395*reach*sin(3*a/count+seed)+fall*.18*sin(a*.36+2*seed)
    const loose=.54+.46*sin(5*tau*u+seed)
    const ripple=.0021*sin(fall*12+a*.45+seed)
    const x=(u-.5)*(w-.049*fall)+.0035*sin(2*fold)*fall+.009*reach*sin(tau*u+seed)
    const y=top-.033-fall*(top-sill-.072)-(.008+.006*reach)*(1-cos(fold))*.5+ripple
    const depth=z+(.016+loose*.006)*sin(fold)+ripple
    p.setXYZ(i,x,y,depth)
  }
  panel.computeVertexNormals()
  const clothMesh=shape(parent,panel,cloth)
  clothMesh.name='Café curtain'
  const ring=new T.TorusGeometry(.014,.0025,3,8)
  for(let i=0;i<=count;i++){
    const x=w*(i/count-.5)
    shape(parent,ring,m.brass,x,top-.005,z).rotation.y=Math.PI/2
    box(parent,m.brass,x,top-.031,z,.012,.027,.006)
  }
}

function shutters(parent:T.Group,m:Palette,w:number,top:number){
  // A matched pair of hinged panels. Angle the louvres toward the street.
  const depth=.081,h=top-sill,mid=sill+h*.5
  const slats=Math.round((h-.088)/.053)
  for(const s of [-1,1]){
    const side=group(parent,w*.25*s,0,depth)
    const half=w*.5-.007
    for(const sign of [-1,1]){
      box(side,m.trim,sign*(half-.049)*.5,mid,0,.049,h,.051)
      box(side,m.trim,0,mid+sign*(h-.046)*.5,0,half-.098,.046,.051)
      cyl(side,m.brass,s*half*.5,mid+sign*h*.308,0,.011,.064,.011,9)
    }
    for(let i=0;i<slats;i++){
      const y=sill+.046+(h-.092)*(i+.5)/slats
      const leaf=box(side,m.wood,0,y,0,half-.098,.008,.064)
      leaf.rotation.x=.582
      const uv=leaf.geometry.attributes.uv
      for(let k=0;k<uv.count;k++)uv.setY(k,(i+uv.getY(k))/slats)
    }
    box(side,m.trim,0,mid,.024,.018,h-.072,.011)
    cyl(side,m.brass,-s*(half*.5-.024),mid,.032,.011,.017,.008,10).rotation.x=Math.PI/2
  }
}

function screen(d:InteriorDesign,brand:Brand){
  const map=canvasTex(1536,384,c=>{
    const ink=readable(d.curtain,d.ink)
    c.fillStyle=d.curtain;c.globalAlpha=.46;c.fillRect(0,0,1536,384)
    c.globalAlpha=1
    c.fillStyle=d.curtain
    for(const y of [12,25,349,366])c.fillRect(0,y,1536,y===25||y===349?9:3)
    // An acid-etched band with a clear knockout behind the shop's mark.
    c.save()
    c.translate(768,192);c.scale(.476,1);c.translate(-768,-192)
    c.beginPath();c.arc(768,192,154,0,tau);c.fill()
    c.strokeStyle=ink;c.lineWidth=3;c.beginPath();c.arc(768,192,146,0,tau);c.stroke()
    stamp(c,{...brand,color:ink},768,192,133,d.curtain)
    c.restore()
    for(const sign of [-1,1]){
      c.save();c.translate(768,192);c.scale(sign,1)
      c.fillStyle=d.curtain
      c.fillRect(193,-2,512,4)
      for(let i=0;i<10;i++){
        const x=201+i*55
        if(d.motif==='grain'||d.motif==='botanical'){
          for(const side of [-1,1]){
            c.beginPath();c.ellipse(x,side*17,d.motif==='grain'?22:16,7,side*.65,0,tau);c.fill()
          }
        }else if(d.motif==='check'){
          c.fillRect(x,-22,22,22);c.fillRect(x+22,0,22,22)
        }else{
          for(const y of [-13,13]){c.beginPath();c.arc(x,y,4,0,tau);c.fill()}
        }
      }
      c.restore()
    }
  })
  return new T.MeshStandardMaterial({map,roughness:.75,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true})
}

export function windowDressing(m:Palette,brand:Brand={name:'Coffee House',logo:'sun',color:'#213c33'}){
  const set=new T.Group(),d=m.design
  set.name='Window dressing'
  if(!dressed(d))return set
  const top=sill+d.privacy*.001
  const fabric=d.dressing==='linen'?curtainMaterial(d):null
  const film=d.dressing==='etched'?screen(d,brand):null
  // Dress the dining windows, leaving the two hatches beside the service
  // well clear of loose fabric, hinges and items that need frequent wiping.
  for(let i=0;i<4;i++){
    const front=i<2,w=(front?2.4:2.54)-.243
    const bay=front?group(set,i?2.9:-2.9,0,-8):group(set,5,0,-6.49+(i-2)*3.08,-Math.PI/2)
    if(fabric)curtain(bay,m,fabric,w,top,i*2.36)
    else if(film){
      // Mount a narrow etched glass screen *inside* the sash so the
      // casement grid never crosses the house stamp at any chosen height.
      const panel=plane(bay,film,0,top-.137,.069,w,.274)
      panel.castShadow=false
      for(const s of [-1,1])for(const h of [.023,.251]){
        const x=s*(w/2-.016)
        box(bay,m.iron,x+s*.024,top-h,.054,.065,.029,.019)
        rod(bay,m.brass,[x,top-h,.056],[x,top-h,.078],.012,.012,8)
      }
    }else shutters(bay,m,w,top)
  }
  batch(set)
  set.traverse(o=>o.userData.noBake=true)
  return set
}
