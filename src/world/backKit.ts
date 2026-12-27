import {canPaint} from '../paint'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Brand } from '../sim/types'
import { oak, type InteriorDesign } from '../sim/design'
import { applyAO } from './backAO'
import type { BackFocus } from './backView'
import { finish, type Finish } from './backFinish'

export const pi = Math.PI, half = pi / 2
export type V = [number, number, number]
export type Pair = [number, number]
export type Surface = Finish | number | [Finish,number]
export type Rotation = V | number
export const v = (p: V) => new T.Vector3(...p)
const zero: V = [0,0,0]
const one: V = [1,1,1]
function matrix(p: V, rotation: Rotation, scale: V) {
  const e = typeof rotation === 'number' ? new T.Euler(0,rotation,0) : new T.Euler(...rotation,'YXZ')
  return new T.Matrix4().compose(v(p), new T.Quaternion().setFromEuler(e), v(scale))
}

// Rectangular panels use an indexed grid where contact lighting needs extra
// samples. Repeated primitives share a source until the final per-finish merge.
type Bind = (merged:T.BufferGeometry,start:number,count:number,offset:number,length:number)=>void
type Piece = {geo:T.BufferGeometry; matrix:T.Matrix4; color:T.Color; uv:Pair; bind?:Bind}
type SurfaceBatch = {mat:T.Material; pieces:Piece[]; verts:number; indices:number}
export class Shop {
  readonly root = new T.Group()
  readonly colliders: T.Box3[] = []
  private pose = new T.Matrix4()
  private batches = new Map<Finish, SurfaceBatch>()
  private cache = new Map<string,T.BufferGeometry>()
  private state: number
  private bind?:Bind
  private plants=0
  private watchers:(()=>boolean)[]=[]

  constructor(readonly room: 'kitchen'|'stock',readonly design:InteriorDesign=oak,readonly brand?:Brand) {
    this.state = 7412
    this.root.name = room
    this.root.userData.colliders = this.colliders
    const observers=this.watchers
    this.root.userData.syncBack=()=>{
      let changed=false
      for(const update of observers)if(update())changed=true
      return changed
    }
  }

  watch<T>(read:()=>T,apply:(value:T,old:T)=>void) {
    let old=read()
    this.watchers.push(()=>{
      const next=read()
      if(next===old)return false
      apply(next,old)
      old=next
      return true
    })
  }

  get focus(): BackFocus | undefined {
    return this.root.userData.backFocus ?? undefined
  }

  // The moving parts remain in the material merge, including shadows and
  // baked lighting. Software renderers jump straight to the final pose.
  transition(open:()=>boolean, duration=350) {
    let target=Number(open()), from=target, progress=target, start=0
    this.watchers.push(()=>{
      const next=Number(open())
      if (next===target && progress===target) return false
      const now=performance.now()
      if (target!==next) {
        target=next
        start=now
        from=progress
      }
      const t=this.root.userData.animateBack ? Math.min(1,(now-start)/duration) : 1
      progress=t===1 ? target : from+(target-from)*t*t*(3-2*t)
      return true
    })
    return ()=>progress
  }

  hinge(x:number,z:number,angle:number,amount:()=>number,draw:()=>void) {
    this.motion(amount,(start,value)=>new T.Matrix4().makeTranslation(x,0,z)
      .multiply(new T.Matrix4().makeRotationY((value-start)*angle))
      .multiply(new T.Matrix4().makeTranslation(-x,0,-z)),draw)
  }

  // Use degenerate triangles to hide only the ranges belonging to an empty
  // bin. Restoring the original indices preserves normals and baked colors.
  reveal(visible:()=>boolean,draw:()=>void) {
    const previous=this.bind
    const ranges:((show:boolean)=>void)[]=[]
    this.bind=(geo,start,_count,offset,length)=>{
      const ix=geo.index!
      const source=ix.array.slice(offset,offset+length)
      const apply=(show:boolean)=>{
        if(show) ix.array.set(source,offset)
        else ix.array.fill(start,offset,offset+length)
      }
      if(!visible())apply(false)
      ranges.push(show=>{
        apply(show)
        ix.addUpdateRange(offset,length)
        ix.needsUpdate=true
      })
    }
    draw()
    this.bind=previous
    this.watch(()=>Number(visible()),value=>ranges.forEach(apply=>apply(!!value)))
  }

  // Even an omitted plant consumes its normal seeded variation. Its
  // vertices retain their place in the lighting file, with no visible faces.
  fixture(visible:boolean,draw:()=>void){
    if(visible){draw();return}
    const previous=this.bind
    this.bind=(geo,start,_count,offset,length)=>{geo.index!.array.fill(start,offset,offset+length)}
    draw()
    this.bind=previous
  }

  plant(draw:()=>void){
    const keep=this.design.foliage==='garden'||this.design.foliage==='spare'&&this.plants++%3===0
    this.fixture(keep,draw)
  }

  // Remember only the moving ranges inside a material batch. A clock tick
  // uploads two small sets of vertices without rebuilding the wall or bake.
  motion(read:()=>number,move:(initial:number,value:number)=>T.Matrix4,draw:()=>void){
    const space=this.pose.clone(),local=space.clone().invert(),initial=read()
    const previous=this.bind
    this.bind=(geo,start,count,offset,length)=>{
      // A tray can slide while its rail is gated by an oven upgrade.
      previous?.(geo,start,count,offset,length)
      const pos=geo.attributes.position as T.BufferAttribute
      const normal=geo.attributes.normal as T.BufferAttribute
      const first=pos.array.slice(start*3,(start+count)*3)
      const axes=normal.array.slice(start*3,(start+count)*3)
      const v=new T.Vector3()
      this.watch(read,value=>{
        const delta=space.clone().multiply(move(initial,value)).multiply(local)
        const nm=new T.Matrix3().getNormalMatrix(delta)
        for(let i=0;i<count;i++){
          v.fromArray(first,i*3).applyMatrix4(delta)
          pos.setXYZ(start+i,v.x,v.y,v.z)
          v.fromArray(axes,i*3).applyNormalMatrix(nm)
          normal.setXYZ(start+i,v.x,v.y,v.z)
        }
        for(const data of [pos,normal]){
          data.addUpdateRange(start*3,count*3)
          data.needsUpdate=true
        }
      })
    }
    draw()
    this.bind=previous
  }

  indicator(read:()=>number,draw:(color:number)=>void){
    const previous=this.bind
    this.bind=(geo,start,count,offset,length)=>{
      previous?.(geo,start,count,offset,length)
      this.watch(read,(value,old)=>{
        // Preserve the current light multiplier if a bake arrived in between.
        const rgb=geo.attributes.color as T.BufferAttribute
        const a=new T.Color(old),b=new T.Color(value)
        for(let i=start;i<start+count;i++){
          rgb.setXYZ(i,rgb.getX(i)*b.r/a.r,rgb.getY(i)*b.g/a.g,rgb.getZ(i)*b.b/a.b)
        }
        rgb.addUpdateRange(start*3,count*3)
        rgb.needsUpdate=true
      })
    }
    draw(read())
    this.bind=previous
  }

  rand() {
    this.state = (Math.imul(this.state,1664525) + 1013904223) >>> 0
    return this.state / 4294967296
  }

  pick<A>(list: A[]) { return list[Math.floor(list.length*this.rand())] }

  at(p: V, rotation: Rotation, draw: () => void, scale: V = one) {
    const save = this.pose
    this.pose = save.clone().multiply(matrix(p,rotation,scale))
    draw()
    this.pose = save
  }

  solid(p: V, dims: V) {
    this.colliders.push(new T.Box3().setFromCenterAndSize(v(p),v(dims)).applyMatrix4(this.pose))
  }

  light(p: V, color: number, intensity: number, distance: number) {
    const lamp = new T.PointLight(color,intensity,distance,2)
    lamp.position.copy(v(p).applyMatrix4(this.pose))
    this.root.add(lamp)
    return lamp
  }

  private shared(key: string, fn: () => T.BufferGeometry) {
    const cached = this.cache.get(key)
    if (cached) return cached
    const geo = fn()
    this.cache.set(key,geo)
    return geo
  }

  add(geo: T.BufferGeometry, surface: Surface, p: V=zero, rotation: Rotation=0, scale: V=one, uv: Pair=[1,1]) {
    const kind = typeof surface === 'number' ? 'satin' : typeof surface === 'string' ? surface : surface[0]
    const tint = typeof surface === 'number' ? surface : typeof surface === 'string' ? 0xffffff : surface[1]
    let batch = this.batches.get(kind)
    if (!batch) {
      batch = {mat:finish(kind,this.room,this.design,this.brand),pieces:[],verts:0,indices:0}
      this.batches.set(kind,batch)
    }
    batch.pieces.push({geo,matrix:this.pose.clone().multiply(matrix(p,rotation,scale)),color:new T.Color(tint),uv,bind:this.bind})
    batch.verts += geo.attributes.position.count
    batch.indices += (geo.index ?? geo.attributes.position).count
  }

  box(p: V, size: V, mat: Surface, radius=0, rotation: Rotation=0, uv: Pair=[1,1]) {
    if (radius > 0) {
      const g = this.shared('r'+size+':'+radius, () => new RoundedBoxGeometry(...size,1,radius))
      this.add(g,mat,p,rotation,one,uv)
    } else {
      this.add(this.shared('b',() => new T.BoxGeometry()),mat,p,rotation,size,uv)
    }
  }

  plane(p: V, size: Pair, mat: Surface, rotation: Rotation=0, uv: Pair=[1,1], grid: Pair=[1,1]) {
    this.add(this.shared('p'+grid,() => new T.PlaneGeometry(1,1,...grid)),mat,p,rotation,[...size,1],uv)
  }

  deck(p: V, size: Pair, mat: Surface, uv: Pair=[1,1], grid: Pair=[1,1]) {
    this.plane(p,size,mat,[-half,0,0],uv,grid)
  }

  ball(p: V, dimensions: V | number, mat: Surface, n=16, rotation: Rotation=0) {
    const size: V = typeof dimensions === 'number' ? [dimensions,dimensions,dimensions] : dimensions
    this.add(this.shared('s'+n,() => new T.SphereGeometry(1,n,Math.max(3,Math.floor(n*.56)))),mat,p,rotation,size)
  }

  cyl(p: V, radius: number, height: number, mat: Surface, top=radius, n=16, rotation: Rotation=0, open=false) {
    const ratio = top / radius
    const key = ['c',ratio,n,open].join()
    this.add(this.shared(key,() => new T.CylinderGeometry(ratio,1,1,n,1,open)),mat,p,rotation,[radius,height,radius])
  }

  rod(a: V, b: V, radius: number, mat: Surface, top=radius, n=8, open=false) {
    const dir = v(b).sub(v(a))
    const length = dir.length()
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize())
    const e = new T.Euler().setFromQuaternion(q,'YXZ')
    this.cyl([(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],radius,length,mat,top,n,[e.x,e.y,e.z],open)
  }

  curve(points: V[], r:number, mat:Surface, n=7, steps=points.length*3) {
    const path = new T.CatmullRomCurve3(points.map(v))
    this.add(new T.TubeGeometry(path,steps,r,n,false),mat)
  }

  ring(p:V, radius:number, wire:number, mat: Surface, n=20, rotation: Rotation=[-half,0,0], radial=6) {
    const ratio=wire/radius
    const key = ['ring',ratio,n,radial].join()
    this.add(this.shared(key,() => new T.TorusGeometry(1,ratio,radial,n)),mat,p,rotation,[radius,radius,radius])
  }

  turned(p:V, profile: Pair[], mat: Surface, n=24, rotation: Rotation=0, scale: V=one) {
    this.add(this.shared('l'+profile+'-'+n,() => new T.LatheGeometry(profile.map(([x,y]) => new T.Vector2(x,y)),n)),mat,p,rotation,scale)
  }

  finish() {
    const p = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3()
    for (const [kind,{mat,pieces,verts,indices}] of this.batches) {
      const merged = new T.BufferGeometry()
      const pos = new T.BufferAttribute(new Float32Array(verts*3),3)
      const norm = new T.BufferAttribute(new Float32Array(verts*3),3)
      const uv = new T.BufferAttribute(new Float32Array(verts*2),2)
      const rgb = new T.BufferAttribute(new Float32Array(verts*3),3)
      const ix = new T.BufferAttribute(verts>65534 ? new Uint32Array(indices) : new Uint16Array(indices),1)
      let v0=0, start=0
      merged.setAttribute('position',pos)
      merged.setAttribute('normal',norm)
      merged.setAttribute('color',rgb)
      merged.setIndex(ix)
      for (const {geo,matrix,color,uv:spread,bind} of pieces) {
        const a = geo.attributes
        nm.getNormalMatrix(matrix)
        for (let i=0;i<a.position.count;i++) {
          p.fromBufferAttribute(a.position,i).applyMatrix4(matrix)
          n.fromBufferAttribute(a.normal,i).applyNormalMatrix(nm)
          pos.setXYZ(v0+i,p.x,p.y,p.z)
          norm.setXYZ(v0+i,n.x,n.y,n.z)
          uv.setXY(v0+i,(a.uv?.getX(i) ?? 0)*spread[0],(a.uv?.getY(i) ?? 0)*spread[1])
          const tint = a.color
          if (tint) rgb.setXYZ(v0+i,color.r*tint.getX(i),color.g*tint.getY(i),color.b*tint.getZ(i))
          else rgb.setXYZ(v0+i,color.r,color.g,color.b)
        }
        for (let i=0;i<(geo.index ?? a.position).count;i++) ix.setX(start++,v0+(geo.index?.getX(i) ?? i))
        const length=(geo.index ?? a.position).count
        bind?.(merged,v0,a.position.count,start-length,length)
        v0 += a.position.count
      }
      merged.setAttribute('uv',uv)
      const mesh = new T.Mesh(merged,mat)
      mesh.name = this.room + ' · ' + kind
      mesh.castShadow = !mat.transparent && kind !== 'sky'
      mesh.receiveShadow = !mat.transparent
      if (kind === 'supplier' || kind === 'sky' || kind === 'glow' || kind === 'fall') mesh.userData.noBake = true
      this.root.add(mesh)
    }
    this.cache.clear()
    this.batches.clear()
    // Bare-three and the CPU baker run without Vite. Their drivers can apply
    // local bytes directly, avoiding relative HTTP requests on the server.
    if (import.meta.env?.BASE_URL && canPaint()) {
      applyAO(this.root,'back/'+this.room+'.ao').catch(() => false)
    }
    return this.root
  }
}

export function surfaceGrid(columns:number, rows:number,
  sample:(s:number,t:number) => V, shade?:(s:number,t:number) => V) {
  const geo=new T.PlaneGeometry(1,1,columns,rows)
  const colors=shade ? new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3) : null
  for (let j=0;j<=rows;j++) for (let i=0;i<=columns;i++) {
    const u=i/columns, v=1-j/rows, index=j*(columns+1)+i
    geo.attributes.position.setXYZ(index,...sample(u,v))
    if (shade) colors!.setXYZ(index,...shade(u,v))
  }
  if (colors) geo.setAttribute('color',colors)
  geo.computeVertexNormals()
  return geo
}
