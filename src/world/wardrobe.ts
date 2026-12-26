import * as T from 'three'
import {fieldJacket} from './outerwear'
import {headwear} from './headwear'
import {cutPanels} from './dyes'
export {dressGuest} from './dyes'

type Tartan = { colors:[number,number,number,number], length:number, width:number, pattern?:'check'|'stripe'|'silk', coat?:boolean }
const scarves:Record<string,Tartan>={
  guest0:{colors:[0x76272d,0xf3d1a9,0x34313b,0xc0895b],length:.393,width:.113},
  guest2:{colors:[0x3b483c,0xecab57,0x713020,0xaca278],length:.328,width:.108,pattern:'silk',coat:true},
  guest10:{colors:[0x22352f,0x9d734a,0x1d2225,0x883829],length:.416,width:.103,pattern:'stripe'},
  guest12:{colors:[0x512845,0xf6cab4,0x392438,0xa96566],length:.156,width:.07,pattern:'check'},
  guest14:{colors:[0x8c2338,0xe4a364,0x812834,0xbf6673],length:.253,width:.083,pattern:'silk'},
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
    const a=pattern==='stripe'?colors[0]:bands[i>>2],b=bands[(s&127)>>2]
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
  const tile=style.width*1.13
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
  // One twisted roll, with a few soft longitudinal ridges and a
  // slightly asymmetric droop over the ends of the scarf.
  panel(42,19,(u,v)=>{
    const a=2*PI*u,q=2*PI*v
    const fold=3*q+.84*sin(2*a)+a
    const crumple=.0036*sin(fold)+.0019*cos(2*fold)
    const radius=(small?.087:.108)+(male?.014:0)+.027*cos(q)+crumple
    const front=Math.pow(.5+.5*cos(a),3)
    const x=sin(a)*radius
    const sag=small?.029:.056
    const y=drape+(style.coat?.014:0)+(.06+(male?.004:0))*sin(q)+.012*sin(a+.5)+crumple
      -front*sag+.014*cos(2*a-.8)
    const z=(male?-.008:-.046)+cos(a)*(radius+.006)
      +front*((male?.018:style.coat?.063:.047)-.017*sin(q))
    return [x,y,z,.72*u,.302*v+.041*sin(a*2),.89+.13*cos(fold)+.085*sin(q)]
  })
  for(const sign of [-1,1]){
    const drop=style.length*(sign<0?.892:1)
    const span=style.width
    const edge=(u:number,v:number,fringe=0):ReturnType<Sample>=>{
      const s=u-.5
      const y=drape-v*drop-.014*s*sign-fringe
      const slant=style.pattern==='check'?.017:0
      const x=sign*(.08-.019*v+.007*sin(v*5.6+sign))+span*s+slant*v
      const ripple=sin(9*u+1.8*v+sign)
      const chest=male?.167-.017*smooth(y,1.23,1.39):style.coat?.155:.134
      const z=chest-(male?.012:.047)*smooth(y,drape-.119,drape+.005)
        -.012*s*sign+.006*ripple-.004*cos(9*v+sign)
        +.0045*(sign+1)+.009*Math.pow(v,4)+.20*fringe-.023*Math.abs(s)-.033*smooth(Math.abs(x),.086,.142)
      const border=1-.32*smooth(v,.974,1)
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
  if(key.startsWith('guest'))cutPanels(body.geometry,Number(key.slice(5)))
  if(key==='guest10'||key==='guest13')scene.add(headwear(body,key==='guest13'))
  if(!style)return
  if(style.coat)scene.add(fieldJacket(body))
  scene.add(scarf(body,style,key==='guest10'))
}
