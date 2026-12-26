// Geometry is sculpted in millimeters. All returned meshes are in meters.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { origin, patch, path, spin, turn, type Paint, type Profile, type XYZ } from './barGeometry.ts'
import { seeded } from './barMaterials.ts'
import type { Brand, ProductDesign } from '../sim/types.ts'

export const tau = turn
export type V = XYZ
export const tint = (color:Paint,factor:number)=>new T.Color(color).multiplyScalar(factor)
export const mix = (a:Paint,b:Paint,t:number)=>new T.Color(a).lerp(new T.Color(b),T.MathUtils.clamp(t,0,1))
export const smooth = T.MathUtils.smoothstep

// Layered continuous noise keeps torn surfaces consistent along UV seams.
function hash(x:number,y:number,z:number) {
  const h = Math.imul(Math.imul(x,32719)^Math.imul(y,12401)^Math.imul(z,46507),0x4d0caa21)
  return ((Math.imul(h ^ (h>>>15),0xb2847eb5)>>>0)/2147483648)-1
}
export function grain(x:number,y:number,z:number) {
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z)
  const u=smooth(x-i,0,1),v=smooth(y-j,0,1),w=smooth(z-k,0,1)
  function sheet(l:number) {
    return (hash(i,j,l)*(1-u)+hash(i+1,j,l)*u)*(1-v) +
      (hash(i,j+1,l)*(1-u)+hash(i+1,j+1,l)*u)*v
  }
  return sheet(k)*(1-w)+sheet(k+1)*w
}

type Surface = 'sponge'|'crust'|'skin'|'kettle'|'crumb'|'cream'|'chocolate'|'fruit'|'icing'|'paper'
type Grain = 'sponge'|'crust'|'skin'
const surfaces: Record<Surface, [roughness:number,grain?:Grain,depth?:number]> = {
  sponge:[.91,'sponge',.0016], crust:[.64,'crust',.0013], skin:[.365,'skin',.00071],
  kettle:[.506,'crust',.00056], crumb:[.84], cream:[.49,'skin',.00021], chocolate:[.48], fruit:[.22,'skin',.00011], icing:[.24], paper:[.93],
}

const maps = new Map<Grain,T.DataTexture>()
function flecks(kind:Grain) {
  if (!maps.has(kind)) {
    const n = 256, rand = seeded(3624)
    const values = new Float32Array(n*n)
    for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
      const variation = grain(i*.0625,j*.0625,7)*.18+grain(i*.125,j*.125,19)*.15
      values[i+n*j]=.81+(rand()-.5)*.36+variation
    }
    const density = kind==='sponge'?1900:670
    // Distinct alveoli in a sliced sponge, smaller ruptured bubbles in crust.
    for(let i=0;i<density;i++) {
      const x = n*rand(), y=n*rand(), r=.55+rand()**2*(kind==='sponge'?3.6:1.6)
      const aspect = .41+rand()*.76
      const low=.03+.35*rand()
      for(let iy=Math.floor(y-6);iy<=y+6;iy++) for(let ix=Math.floor(x-6);ix<=x+6;ix++) {
        const d=Math.hypot((ix-x)/r,(iy-y)/(r*aspect))
        const p=(ix&255)+n*(iy&255)
        if(d<=1) values[p] *= low + (1-low)*smooth(d,.64,1)
        else if(d<1.22 && y>iy) values[p] += .17
      }
    }
    const data = new Uint8Array(n*n*4)
    for(let i=0;i<values.length;i++) {
      const v = Math.min(1,kind==='skin'?.78+.22*values[i]:values[i])
      data[4*i]=Math.round(v*255)
      data[4*i+1]=Math.round(v**1.19*255)
      data[4*i+2]=Math.round(v**1.34*255)
      data[4*i+3]=255
    }
    const tex = new T.DataTexture(data,n,n)
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.magFilter = T.LinearFilter
    tex.generateMipmaps = true
    tex.anisotropy = 4
    tex.needsUpdate = true
    maps.set(kind,tex)
  }
  return maps.get(kind)!
}

export function pastryMaterial(surface:Surface,detail:boolean) {
  const [roughness,grain,depth] = surfaces[surface]
  const m = new T.MeshStandardMaterial({roughness,vertexColors:true})
  if (grain) {
    m.map=flecks(grain).clone()
    if(detail) {
      m.bumpMap=m.map
      m.bumpScale=depth!
    }
  }
  return m
}

export const swatches:Record<string,number>={
  vanilla:0xffe3a6, caramel:0xb95819, hazelnut:0xab6835, rose:0xde7d85, cinnamon:0x96461b,
  chocolate:0x572718, berry:0x8a1845, matcha:0x749238, citrus:0xf5b92f,
}
export type Shade = Paint | ((x:number,y:number,z:number,i:number)=>Paint)

export class Dough {
  private pieces = new Map<Surface,T.BufferGeometry[]>()
  readonly rand:()=>number
  readonly flavor:number
  constructor(readonly design:ProductDesign,readonly detail:boolean,readonly tray=false,readonly brand?:Brand) {
    const seed = Array.from(design.base).reduce((n,c)=>31*n+c.charCodeAt(0),1021)
    this.rand=seeded(seed)
    this.flavor=swatches[design.flavor]??0xffdda0
  }

  count(close:number,shelf:number,tray=shelf) { return this.tray ? tray : this.detail ? close : shelf }

  bake(plain:number,accent=.32) {
    if(!this.design.flavor) return new T.Color(plain)
    const strength = this.design.flavor==='matcha' ? .923 : this.design.flavor==='chocolate' ? .964 : accent
    return mix(plain,this.flavor,strength)
  }

  add(surface:Surface,geo:T.BufferGeometry,shade:Shade,pos:V=origin,rot:V=origin) {
    const xyz=geo.attributes.position
    const color = new T.Color(), rgb=new Float32Array(3*xyz.count)
    const fn=typeof shade==='function'?shade:undefined
    if(typeof shade!=='function') color.set(shade)
    for(let i=0;i<xyz.count;i++) {
      if(fn) color.set(fn(xyz.getX(i),xyz.getY(i),xyz.getZ(i),i))
      color.toArray(rgb,3*i)
    }
    geo.setAttribute('color',new T.BufferAttribute(rgb,3))
    if(rot!==origin) geo.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rot,'YXZ')))
    if(pos!==origin) geo.translate(...pos)
    if(!geo.index) geo.setIndex(new T.BufferAttribute(Uint16Array.from({length:xyz.count},(_,i)=>i),1))
    if(!this.pieces.has(surface)) this.pieces.set(surface,[])
    this.pieces.get(surface)!.push(geo)
  }

  ball(surface:Surface,paint:Shade,at:V,size:V,n=10,rotation:V=origin) {
    const geo = new T.SphereGeometry(1,n,Math.max(4,Math.round(.6*n))).scale(...size)
    this.add(surface,geo,paint,at,rotation)
  }

  pipe(surface:Surface,paint:Shade,points:V[],radius:number,facets=6) {
    if(points.length<2) return
    this.add(surface,path(points,radius,points.length+2,facets),paint)
  }

  lathe(surface:Surface,profile:Profile,steps:number,shade:Shade,
      deform?:(p:T.Vector3,a:number,i:number)=>void,pos:V=origin) {
    const geo=spin(profile,steps,deform)
    const lengths=[0]
    for(let i=1;i<profile.length;i++) {
      const [r,y]=profile[i], [r0,y0]=profile[i-1]
      lengths.push(lengths[i-1]+Math.hypot(r-r0,y-y0))
    }
    const radius=Math.max(...profile.map(p=>p[0])), crown=Math.max(...profile.map(p=>p[1]))
    const repeats=Math.max(1,Math.round(radius*tau/54))
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++) {
      if(surface==='sponge' || surface==='paper') {
        uv.setXY(i,uv.getX(i)*repeats,lengths[i%profile.length]/52)
      } else {
        // Project over the crown and let the grain fan out down the rim.
        // Uniform lathe UVs would pinch the crumbs into a pinwheel.
        const p=geo.attributes.position
        const spread=(1+Math.max(0,crown-p.getY(i))/radius)/52
        uv.setXY(i,p.getX(i)*spread,p.getZ(i)*spread)
      }
    }
    this.add(surface,geo,shade,pos)
  }

  sheet(surface:Surface,cols:number,rows:number,at:(u:number,v:number)=>V,shade:Shade,tex:[number,number]=[1.6,1.6]) {
    const geo=patch(cols,rows,at)
    const uv = geo.attributes.uv
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*tex[0],uv.getY(i)*tex[1])
    this.add(surface,geo,shade)
  }

  // The measured top surface lets sauce hug a spiral, dome or scanned
  // croissant and keeps chips, fruit and crumbs seated on uneven dough.
  piecesForTray() { return [...this.pieces.values()].flat() }

  survey() {
    return new SurfaceMap(this.piecesForTray(),this.count(112,55,41))
  }

  finish() {
    const group = new T.Group()
    group.name = this.design.name
    for(const [surface,pieces] of this.pieces) {
      const geo=mergeGeometries(pieces)!
      geo.scale(.001,.001,.001)
      const m = new T.Mesh(geo,pastryMaterial(surface,this.detail))
      m.castShadow=m.receiveShadow=true
      m.name=surface
      group.add(m)
    }
    return group
  }
}

// Rasterize only the upward envelope into a tiny height field. Topography
// is built once per recipe, with no raycasting or per-frame CPU work.
export class SurfaceMap {
  readonly bounds = new T.Box3()
  readonly center = new T.Vector3()
  readonly size = new T.Vector3()
  readonly heights:Float32Array
  constructor(private pieces:T.BufferGeometry[],readonly resolution:number) {
    for(const g of pieces) {
      g.computeBoundingBox()
      this.bounds.union(g.boundingBox!)
    }
    this.bounds.getCenter(this.center)
    this.bounds.getSize(this.size)
    const n=resolution
    this.heights=new Float32Array((n+1)**2).fill(-1)
    const {min} = this.bounds
    const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
    for(const g of pieces) {
      const pos=g.attributes.position, index=g.index
      function read(p:T.Vector3,i:number) {
        p.fromBufferAttribute(pos,index?index.getX(i):i)
      }
      const nx=n/this.size.x,nz=n/this.size.z
      for(let i=0;i<(index?.count??pos.count);i+=3) {
        read(a,i)
        read(b,i+1)
        read(c,i+2)
        const ax=(a.x-min.x)*nx, bx=(b.x-min.x)*nx, cx=(c.x-min.x)*nx
        const az=(a.z-min.z)*nz, bz=(b.z-min.z)*nz, cz=(c.z-min.z)*nz
        const signed=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz)
        if(Math.abs(signed)<1e-8) continue
        const endX=Math.max(ax,bx,cx), endZ=Math.max(az,bz,cz)
        for(let j=Math.ceil(Math.min(az,bz,cz));j<=endZ;j++) {
          for(let k=Math.ceil(Math.min(ax,bx,cx));k<=endX;k++) {
            const u=((bz-cz)*(k-cx)+(cx-bx)*(j-cz))/signed
            const v=((cz-az)*(k-cx)+(ax-cx)*(j-cz))/signed
            if(u<0 || v<0 || u+v>1) continue
            const offset=j*(n+1)+k
            this.heights[offset]=Math.max(this.heights[offset],a.y*u+b.y*v+c.y*(1-u-v))
          }
        }
      }
    }
  }

  // A little berry juice or melted chocolate stains the surrounding
  // crumb. Apply the tint to the baked surface, including pleated liners.
  stain(x:number,y:number,z:number,r:number,tint:number,opacity:number) {
    const c=new T.Color(tint)
    for(const g of this.pieces) {
      const {position:p,color}=g.attributes
      if(!color) continue
      for(let i=0;i<p.count;i++) {
        const d=(p.getX(i)-x)**2+(p.getY(i)-y)**2+(p.getZ(i)-z)**2
        if(d>r*r) continue
        const f=opacity*(1-smooth(d,.15*r*r,r*r))
        color.setXYZ(i,color.getX(i)*(1-f)+c.r*f,color.getY(i)*(1-f)+c.g*f,color.getZ(i)*(1-f)+c.b*f)
      }
    }
  }

  slope(x:number,z:number,r:number) {
    const sample=(a:number,b:number)=>a>0 && b>0 ? T.MathUtils.clamp((a-b)/(2*r),-.75,.75) : 0
    return [sample(this.height(x+r,z),this.height(x-r,z)), sample(this.height(x,z+r),this.height(x,z-r))]
  }

  height(x:number,z:number) {
    const n=this.resolution
    const u=n*(x-this.bounds.min.x)/this.size.x,v=n*(z-this.bounds.min.z)/this.size.z
    if(u<0 || v<0 || u>=n || v>=n) return -1
    const i=Math.floor(u),j=Math.floor(v),offset=j*(n+1)+i
    const s=u-i, t=v-j, h=this.heights
    if(h[offset]<0 || h[offset+1]<0 || h[offset+n+1]<0 || h[offset+n+2]<0) return -1
    return (1-t)*(h[offset]*(1-s)+h[offset+1]*s)+t*(h[offset+n+1]*(1-s)+h[offset+n+2]*s)
  }
}
