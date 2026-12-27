import * as T from 'three'
import {fieldJacket} from './outerwear'
import {rollNeck} from './rollNeck'
import {headwear} from './headwear'
import {cutPanels} from './dyes'
import {wrapPanel,trimFringe,drapeBack} from './headscarf'
import {sidePanels} from './drape'
export {dressGuest} from './dyes'

type Tartan = { colors:[number,number,number,number], length:number, width:number, pattern?:'check'|'stripe'|'silk'|'dot', coat?:boolean }
const scarves:Record<string,Tartan>={
  guest0:{colors:[0x76272d,0xf3d1a9,0x34313b,0xc0895b],length:.393,width:.113},
  guest2:{colors:[0x3b483c,0xecab57,0x713020,0xaca278],length:.328,width:.108,pattern:'silk',coat:true},
  guest10:{colors:[0x22352f,0x9d734a,0x1d2225,0x883829],length:.416,width:.103,pattern:'stripe'},
  guest12:{colors:[0x512845,0xf6cab4,0x392438,0xa96566],length:.156,width:.07,pattern:'check'},
  guest14:{colors:[0x782b3a,0xf7d9b6,0x4e2432,0x9b5a58],length:.157,width:.078,pattern:'dot'},
}

// Interlaced warp and weft with a two-over-two twill. Fine threads
// disappear into the colored bands under the texture's own mipmaps.
function weave({colors,pattern}:Tartan){
  const size=128,rgba=new Uint8Array(size*size*4)
  const threads=[0,0,0,0,0,2,3,3,0,2,1,2,0,3,2,2,2,2,2,2,1,0,0,0,3,0,2,0,0,0,1,0]
  const bands=threads.map((i,j)=>colors[pattern==='check'?(j>>2)%3:i])
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const k=(j*size+i)*4
    const s=pattern==='silk'?j+Math.round(18*Math.sin(i*.09817477)):j
    let a=pattern==='stripe'?colors[0]:bands[i>>2],b=bands[(s&127)>>2]
    if(pattern==='dot'){
      // Staggered seed dots on a muted two-colour ground.
      const x=(i+16*(j>>5))%32-16,y=j%32-16
      a=x*x+y*y<19?colors[1]:colors[0]
      b=x*x+y*y<13?colors[1]:colors[2]
    }
    const mix=(i+j)%4<2?.82:.18
    const lint=.906+((i*17+j*43+Math.imul(i*j,29))&31)*.006
    for(let c=0;c<3;c++){
      const shift=16-c*8
      rgba[k+c]=Math.min(255,lint*((a>>shift&255)*mix+(b>>shift&255)*(1-mix)))
    }
    rgba[k+3]=255
  }
  const map=new T.DataTexture(rgba,size,size)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipMapLinearFilter
  map.magFilter=T.LinearFilter
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=2
  map.needsUpdate=true
  return map
}

type Sample=(u:number,v:number)=>[number,number,number,number,number,number]

// Pattern coordinates are independent of deformation. The two tails
// therefore bend at the waist without the pattern sliding over the cloth.
function scarf(skin:T.SkinnedMesh,style:Tartan,male:boolean) {
  const xyz:number[]=[],uv:number[]=[],rgb:number[]=[],idx:number[]=[]
  const joints:number[]=[],weights:number[]=[]
  const bone=(name:string)=>skin.skeleton.bones.findIndex(b=>b.name===name)
  const waist=bone('Spine'),mid=bone('Spine1'),chest=bone('Spine2'),neck=bone('Neck')
  const {sin,cos,PI}=Math,smooth=T.MathUtils.smoothstep
  const drape=male?1.497:1.428,small=style.width<.09
  const tied=style.pattern==='dot'
  const tile=style.width*(tied?1.42:1.13)
  function panel(w:number,h:number,sample:Sample){
    const begin=xyz.length/3
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const [x,y,z,s,t,light]=sample(i/w,j/h)
      xyz.push(x,y,z)
      uv.push(s/tile,t/tile)
      rgb.push(light,light,light)
      const upper=y>drape-.052,lower=y<1.226
      const blend=upper?.23*smooth(y,drape-.052,drape+.054)
        :lower?smooth(y,1.117,1.225):smooth(y,1.23,drape-.053)
      joints.push(upper?chest:lower?waist:mid,upper?neck:lower?mid:chest,0,0)
      weights.push(1-blend,blend,0,0)
      if(i&&j){
        const k=begin+j*(w+1)+i
        idx.push(k-w-2,k-w-1,k,k-w-2,k,k-1)
      }
    }
  }
  // The inner turn follows the throat. The outer fold hangs lower in
  // front, over the two loose ends, and bunches up over the shoulders.
  // Keeping the back narrow stops it from floating behind the collar.
  panel(42,19,(u,v)=>{
    const a=2*PI*u,q=2*PI*v
    const front=Math.pow(.5+.5*cos(a),3)
    if(tied){
      const fold=3*q+.84*sin(2*a)+a
      const crumple=.0036*sin(fold)+.0019*cos(2*fold)
      const radius=.073+.018*cos(q)+crumple
      const y=drape+.036*sin(q)+.012*sin(a+.5)+crumple-front*.029+.014*cos(2*a-.8)+.032*(1-front)
      const z=-.038+cos(a)*(radius+.006)+front*(.028-.017*sin(q))
      return [sin(a)*radius,y,z,.72*u,.302*v+.041*sin(a*2),.89+.13*cos(fold)+.085*sin(q)]
    }
    const rise=sin(q),roll=cos(q),side=sin(a),outer=.5+.5*roll
    const bulk=small?.84:1
    const pleat=3*q+.93*side+.56*sin(3*a+.41)+a
    const tuck=Math.pow(.5+.5*sin(pleat),3)
    const ridge=.003*cos(5*a+2*q)-.011*tuck+.003*sin(4*q-2*a+.6)
    const width=(male?.107:small?.084:.093)+.033*bulk*roll+ridge
    const x=side*width
    const y=drape+(male?.007:.027)+.055*bulk*rise+.016*side+.009*cos(2*a+.23)
      -front*(.047+.043*outer)+.54*ridge
    const depth=(male?.112:.097)+.024*roll+ridge
    const z=(male?-.009:-.054)+cos(a)*depth
      +front*((male?.027:style.coat?.054:.041)-.022*rise+.038*roll)
    const shade=(.62+.36*outer+.092*rise-.223*tuck+.048*cos(5*a+2*q))
    return [x,y,z,.65*u+.019*rise,.3*v+.023*sin(a*2)+.034*side,shade]
  })
  // Narrow silk tied just off centre. A gathered square knot overlaps
  // both bias-cut ends, which widen as the cloth falls over the lapel.
  if(tied)panel(14,8,(u,v)=>{
    const a=2*PI*u,t=v-.5
    const radius=.029+.003*cos(3*a+v*4)-.032*t*t
    return [.031+.014*t+radius*sin(a),drape-.044+.055*t+.008*sin(a),
      .084+radius*cos(a),.194*u,.061*v,.78+.18*cos(a)]
  })
  for(const sign of [-1,1]){
    const drop=style.length*(sign<0?(tied?.7:.892):1)
    if(tied){
      panel(12,17,(u,v)=>{
        const s=u-.5,ripple=sin(7*u+2*v+sign)
        const x=.031+sign*(.009+.046*v)+s*style.width*(.48+.57*v)-.019*v
        const y=drape-.05-v*drop-.021*s*sign*v
        const z=.084+.039*smooth(v,0,.65)+.005*ripple-.021*s*s+.005*sign
        return [x,y,z,style.width*u,v*drop,(.86+.11*ripple)*(1-.3*smooth(v,.946,1))]
      })
      continue
    }
    const span=style.width
    const edge=(u:number,v:number,fringe=0):ReturnType<Sample>=>{
      const s=u-.5
      const y=drape-v*drop-.014*s*sign-fringe
      const slant=style.pattern==='check'?.017:0
      // The gathered ends emerge from under the wrap, then widen.
      // Follow the profile of each coat through the chest and waist.
      const tucked=smooth(y,drape-.116,drape-.005)
      const x=sign*(.071-.012*v+.009*sin(v*5.6+sign)-.022*tucked)
        +span*s*(1-.54*tucked)+slant*v
      const ripple=sin(9*u+1.8*v+sign)
      const center=1-smooth(Math.abs(x),.021,.123)
      const chest=male?.151+.016*center-.012*smooth(y,1.23,1.39)
        :style.coat?.1+.045*center+.021*smooth(y,1.22,1.32)*(1-center)
        :small?.114+.018*center:.076+.046*center+.031*smooth(y,1.184,1.265)*(1-center)
      const z=chest-(male?.054:style.coat?.071:.082)*tucked
        -.004*s*sign+.005*ripple-.003*cos(9*v+sign)
        +.0025*(sign+1)+.004*Math.pow(v,4)+.15*fringe-.011*Math.abs(s)
      const border=(1-.32*smooth(v,.974,1))*(1-.47*smooth(y,drape-.162,drape-.08))
      return [x,y,z,u*span,v*drop+fringe,border*(.87+.116*ripple+.047*cos(14*v))]
    }
    panel(12,17,edge)
    for(let j=0;j<17;j++){
      const drop=.028+.006*cos(j*3.87+sign)
      panel(1,2,(u,t)=>edge((j+.15+.61*u+.36*sin(4*j)*t)/17,1,t*drop))
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,map:weave(style),roughness:.925})
  material.name='twill'
  const mesh=new T.SkinnedMesh(geometry,material)
  mesh.name='woven scarf'
  mesh.bind(skin.skeleton,skin.bindMatrix)
  return mesh
}

// The base scans extend the wrist under the shirt. On a highly pronated
// hand the exposed palm can poke through the cuff. Taper only the hidden
// section of the wrist in bind space, leaving all fingers untouched.
function fitCuffs(body:T.SkinnedMesh,reach:number){
  const {position,uv}=body.geometry.attributes
  if(!position||!uv)return
  const point=new T.Vector3()
  for(const side of ['L','R']){
    const joint=body.skeleton.bones.findIndex(b=>b.name===side+'Hand')
    if(joint<0)continue
    const inverse=body.skeleton.boneInverses[joint],bind=inverse.clone().invert()
    for(let i=0;i<position.count;i++){
      if(uv.getY(i)>.247||Math.abs(uv.getX(i)-.5)<.312)continue
      point.fromBufferAttribute(position,i).applyMatrix4(inverse)
      if(point.x<-.012||point.x>reach||Math.abs(point.z)>.069)continue
      const shrink=.32*(1-T.MathUtils.smoothstep(point.x,reach-.021,reach))
      point.y+=(.006-point.y)*shrink
      point.z*=1-shrink
      point.applyMatrix4(bind)
      position.setXYZ(i,point.x,point.y,point.z)
    }
  }
}

export function wardrobe(scene:T.Group,key:string) {
  const style=scarves[key]
  const body=scene.getObjectByName('actor_body') as T.SkinnedMesh
  if(key==='guest1'||key==='guest12'||key==='guest14')fitCuffs(body,key==='guest12'?.032:.038)
  if(key==='guest3'){
    const head=scene.getObjectByName('actor_head') as T.SkinnedMesh
    const fringe=scene.getObjectByName('actor_opacity') as T.SkinnedMesh
    wrapPanel(head.geometry)
    drapeBack(head.geometry)
    drapeBack(fringe.geometry)
    trimFringe(fringe)
    sidePanels(body)
  }
  if(key.startsWith('guest'))cutPanels(body.geometry,Number(key.slice(5)))
  if(key==='guest10'||key==='guest13')scene.add(headwear(body,key==='guest13'))
  if(!style)return
  if(style.coat)scene.add(fieldJacket(body))
  scene.add(scarf(body,style,key==='guest10'))
  if(key==='guest0'||key==='guest2')scene.add(rollNeck(body,!!style.coat))
}
