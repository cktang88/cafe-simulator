import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { barFinishes, type Surface } from './barMaterials.ts'

export type XYZ = [number,number,number]
export type Profile = [number,number][]
export type Paint = number | THREE.Color
export const turn = 2*Math.PI
export const right = Math.PI/2
export const origin: XYZ = [0,0,0]
const unit = new THREE.Vector3(1,1,1)

function frame(p:XYZ, angles:XYZ) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...angles,'YXZ')), unit)
}

// Smooth a deformed surface of revolution across its texture seam.
export function spin(profile:Profile, steps:number, shape?:(p:THREE.Vector3, angle:number, ring:number)=>void) {
  const geo = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)),steps)
  if (shape) {
    const a = geo.getAttribute('position')
    const v = new THREE.Vector3()
    for (let i=0; i<a.count; i++) {
      v.fromBufferAttribute(a,i)
      shape(v,turn*Math.floor(i/profile.length)/steps,i%profile.length)
      a.setXYZ(i,v.x,v.y,v.z)
    }
    geo.computeVertexNormals()
    const n = geo.getAttribute('normal')
    const end = a.count - profile.length
    for (let i=0; i<profile.length; i++) {
      v.fromBufferAttribute(n,i).add(new THREE.Vector3().fromBufferAttribute(n,i+end)).normalize()
      n.setXYZ(i,v.x,v.y,v.z)
      n.setXYZ(i+end,v.x,v.y,v.z)
    }
  }
  return geo
}

// Triangular grid with explicit local UVs, used for drapes and bent sheet metal.
export function patch(cols:number, rows:number, point:(u:number, v:number)=>XYZ) {
  const xyz: number[] = [], uv: number[] = [], index: number[] = []
  for (let row=0;row<=rows;row++) for (let col=0;col<=cols;col++) {
    const u = col/cols, v = row/rows
    xyz.push(...point(u,v))
    uv.push(u,v)
    if (col===cols || row===rows) continue
    const a = row*(cols+1)+col, c = a+cols+1
    index.push(a,a+1,c, c,a+1,c+1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setIndex(index)
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals()
  return geo
}

export function path(points:XYZ[], radius:number, segments:number, facets=8) {
  const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)))
  return new THREE.TubeGeometry(curve,segments,radius,facets)
}

export function plate(width:number, height:number, depth:number, r:number, bevel=.6) {
  const outline = new THREE.Shape()
  const a = width/2-r, b = height/2-r
  outline.absarc(a,-b,r-bevel,-right,0)
  outline.absarc(a,b,r-bevel,0,right)
  outline.absarc(-a,b,r-bevel,right,Math.PI)
  outline.absarc(-a,-b,r-bevel,Math.PI,Math.PI+right)
  outline.closePath()
  const geo = new THREE.ExtrudeGeometry(outline, {
    depth:depth-2*bevel, bevelEnabled:bevel>0, bevelSegments:1,
    bevelSize:bevel, bevelThickness:bevel, curveSegments:3,
  })
  geo.translate(0,0,bevel-depth/2)
  const uv = geo.getAttribute('uv')
  for(let i=0;i<uv.count;i++) uv.setXY(i,.5+uv.getX(i)/width,.5+uv.getY(i)/height)
  return geo
}

export type CarriedTool='kettle'|'pitcher'|'whisk'|'blender'|'scoop'
export class Fixture {
  private carried?:CarriedTool

  // Each tool forms a contiguous set of triangles in every material batch.
  // Retain those ranges when merging so a close-up can lift the actual
  // tool off the counter without rebaking shadows or cloning all vertices.
  portable(tool:CarriedTool,draw:()=>void){
    this.carried=tool
    draw()
    this.carried=undefined
  }

  private parts = new Map<Surface, THREE.BufferGeometry[]>()
  private local = new THREE.Matrix4()

  // Components are dimensioned in millimeters until they are batched.
  at(pos:XYZ, angles:XYZ, draw:()=>void) {
    const local = this.local
    this.local = local.clone().multiply(frame(pos,angles))
    draw()
    this.local = local
  }

  put(surface:Surface, tint:Paint, shape:THREE.BufferGeometry, pos:XYZ=origin, angles:XYZ=origin) {
    const transform = this.local.clone().multiply(frame(pos,angles))
    if (surface==='glaze' && shape instanceof THREE.LatheGeometry) {
      // Space the flecks evenly by physical distance along the pottery,
      // including across tightly sampled bands along the foot and rim.
      const profile = shape.parameters.points
      const distance = [0]
      let r = 0
      for (let i=1;i<profile.length;i++) {
        r = Math.max(r,profile[i].x)
        distance.push(distance[i-1]+profile[i].distanceTo(profile[i-1]))
      }
      const uv = shape.attributes.uv, repeat = Math.max(1,Math.round(r*turn/130))
      for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*repeat,distance[i%profile.length]/130)
    } else if (surface==='wood') {
      // Longitudinal grain continues uninterrupted over turned ends.
      const v = shape.attributes.position, uv = shape.attributes.uv
      for (let i=0; i<v.count; i++) uv.setXY(i,.48+(v.getX(i)+.39*v.getZ(i))/100,(v.getY(i)+.25*v.getZ(i))/142)
    }
    shape.applyMatrix4(transform)
    const count = shape.getAttribute('position').count
    const color = new THREE.Color(tint)
    const rgb = new Float32Array(3*count)
    for(let i=0; i<count; i++) color.toArray(rgb,i*3)
    shape.setAttribute('color',new THREE.BufferAttribute(rgb,3))
    if (!shape.index) shape.setIndex(new THREE.BufferAttribute(Uint16Array.from({length:count}, (_,i)=>i),1))
    if (!this.parts.has(surface)) this.parts.set(surface,[])
    if(this.carried)shape.userData.carried=this.carried
    this.parts.get(surface)!.push(shape)
  }

  box(surface:Surface,tint:Paint,pos:XYZ,size:XYZ,fillet=0, angles:XYZ=origin) {
    const geo = fillet ? new RoundedBoxGeometry(...size,fillet<4 ? 1 : 2,fillet) : new THREE.BoxGeometry(...size)
    this.put(surface,tint,geo,pos,angles)
  }

  lathe(surface:Surface,tint:Paint,pos:XYZ,section:Profile,steps=24,angles:XYZ=origin) {
    this.put(surface,tint,spin(section,steps),pos,angles)
  }

  cylinder(surface:Surface,tint:Paint,pos:XYZ,r:number,length:number,steps=24,angles:XYZ=origin) {
    this.put(surface,tint,new THREE.CylinderGeometry(r,r,length,steps),pos,angles)
  }

  ring(surface:Surface,tint:Paint,pos:XYZ,r:number,bead:number,segments=24,angles:XYZ=[right,0,0]) {
    this.put(surface,tint,new THREE.TorusGeometry(r,bead,6,segments),pos,angles)
  }

  rod(surface:Surface,tint:Paint,a:XYZ,b:XYZ,r:number,segments=10) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
    const geometry = new THREE.CylinderGeometry(r,r,axis.length(),segments)
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize()))
    this.put(surface,tint,geometry,[(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5])
  }

  tube(surface:Surface,tint:Paint,points:XYZ[],radius:number,segments=12,facets=8) {
    this.put(surface,tint,path(points,radius,segments,facets))
  }

  shadow(pos:XYZ,width:number,depth:number,rect=false) {
    this.put(rect?'footprint':'contact',0xffffff,new THREE.PlaneGeometry(width,depth),pos,[-right,0,0])
  }

  batches() {
    const batches = new Map<Surface,THREE.BufferGeometry>()
    for (const [kind,parts] of this.parts) {
      const geometry = mergeGeometries(parts)!
      let offset=0
      for(const part of parts){
        const tool=part.userData.carried as CarriedTool|undefined
        const end=offset+part.index!.count
        if(tool){
          const sets=geometry.userData.carried??={}
          sets[tool]=[sets[tool]?.[0]??offset,end]
        }
        offset=end
      }
      geometry.scale(.001,.001,.001)
      batches.set(kind,geometry)
    }
    this.parts.clear()
    return batches
  }

  finish(name:string) {
    return stationGroup(name,this.batches())
  }
}

export type Batches=ReturnType<Fixture['batches']>

// Paint and name tools on the renderer that owns the shop fonts and
// material maps. Assembly can happen separately from the 3D transforms.
export function stationGroup(name:string,batches:Batches) {
  const group = new THREE.Group()
  group.name = name
  const palette = barFinishes()
  for (const [kind,geometry] of batches) {
    const material = palette[kind]
    const mesh = new THREE.Mesh(geometry,material)
    mesh.name = name+' / '+kind
    const shadow = kind==='contact' || kind==='footprint'
    mesh.castShadow = !material.transparent && kind!=='light'
    mesh.receiveShadow = !shadow && kind!=='light'
    mesh.renderOrder = shadow ? -2 : 0
    group.add(mesh)
  }
  return group
}

export const steel = 0xdbe0e0
export const silver = 0xf4f3ed
export const brass = 0xd79e58
export const copper = 0xce824d
export const bakelite = 0x201d1a
export const rubber = 0x181717
export const walnut = 0x87472b
export const vanilla = 0xf4e9d6
export const bone = 0xfff6df
export const warm = (multiplier:number) => new THREE.Color(0xffc067).multiplyScalar(multiplier)
