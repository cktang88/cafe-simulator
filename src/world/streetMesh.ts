import * as T from 'three'
import {shape, vec, type Point} from './build'

export type Finish = number | T.Color
const colors = new Map<number,T.Color>()
export function hue(color:Finish) {
  if (typeof color !== 'number') return color
  let c = colors.get(color)
  if (!c) {
    c = new T.Color(color)
    colors.set(color,c)
  }
  return c
}

// A block has hundreds of small, fixed elements. Emit one indexed mesh
// per finish, with per-vertex recess shading and a shared texture scale.
// Frames are local to a shopfront so a block can turn around a corner.
export class StreetMesh {
  private positions:number[] = []
  private uv:number[] = []
  private colors:number[] = []
  private normals:number[] = []
  private faces:number[] = []
  private lighting?:number[]
  private x = 0
  private z = 0
  private c = 1
  private s = 0
  private a = new T.Vector3()
  private b = new T.Vector3()

  constructor(private scale=1) {}

  frame(x:number,z:number,angle=0) {
    this.x=x;this.z=z
    this.c=Math.cos(angle);this.s=Math.sin(angle)
  }

  // Record a lamp coordinate only for objects in a display recess or a
  // lit upper window. Each surface keeps one draw for the entire block.
  litWindow(x:number,w:number,y:number,h:number,source:number,add:()=>void) {
    const start=this.positions.length
    add()
    if(start===this.positions.length)return
    this.lighting??=[]
    while(this.lighting.length<start)this.lighting.push(0,0,0)
    for(let i=start;i<this.positions.length;i+=3){
      const px=this.positions[i]-this.x,pz=this.positions[i+2]-this.z
      const localX=this.c*px-this.s*pz
      this.lighting.push((localX-x)/w,(this.positions[i+1]-y)/h,source)
    }
  }

  vertex(p:Point, n:T.Vector3, color:T.Color, light:number, u=0, v=0) {
    this.positions.push(this.x + this.c*p[0]+this.s*p[2], p[1], this.z+this.c*p[2]-this.s*p[0])
    this.normals.push(this.c*n.x+this.s*n.z,n.y,this.c*n.z-this.s*n.x)
    this.colors.push(color.r*light,color.g*light,color.b*light)
    this.uv.push(u/this.scale,v/this.scale)
  }

  quad(color:Finish,a:Point,b:Point,c:Point,d:Point,low=1,high=1) {
    const n = this.positions.length/3
    const along = this.a.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const up = this.b.set(d[0]-a[0],d[1]-a[1],d[2]-a[2])
    const width=along.length(), height=up.length()
    const normal = along.cross(up).normalize()
    const ink = hue(color)
    this.vertex(a,normal,ink,low)
    this.vertex(b,normal,ink,low,width)
    this.vertex(c,normal,ink,high,width,height)
    this.vertex(d,normal,ink,high,0,height)
    this.faces.push(n,n+1,n+2,n,n+2,n+3)
  }

  face(color:Finish,x:number,y:number,z:number,w:number,h:number,low=1,high=1) {
    const a=x-w*.5,b=x+w*.5, base=y-h*.5, top=y+h*.5
    this.quad(color,[a,base,z],[b,base,z],[b,top,z],[a,top,z],low,high)
  }

  // Atlas regions are measured in image coordinates from the top left.
  // Keep each edge a little inside the paint so narrower mip samples stay
  // on this board at the long views down a side street.
  panel(a:Point,b:Point,c:Point,d:Point,u:number,v:number,w:number,h:number) {
    this.quad(0xffffff,a,b,c,d)
    this.uv.splice(-8,8,u,1-v-h,u+w,1-v-h,u+w,1-v,u,1-v)
  }

  // Sweep a curved profile along a set of measured stations. Neighbors
  // share both position and normal, except where a seam starts a new loft.
  loft(color:Finish,rows:Point[][],light:number[]=[]) {
    const tint=hue(color),normal=this.a,across=this.b
    for(let i=0;i<rows.length;i++){
      const row=rows[i],before=rows[Math.max(i-1,0)],after=rows[Math.min(i+1,rows.length-1)]
      for(let j=0;j<row.length;j++){
        const a=before[j],b=after[j]
        const c=row[Math.max(0,j-1)],d=row[Math.min(j+1,row.length-1)]
        normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
        across.set(d[0]-c[0],d[1]-c[1],d[2]-c[2])
        normal.cross(across).normalize()
        const k=this.positions.length/3
        this.vertex(row[j],normal,tint,light[j]??1,i,j)
        if(i&&j){
          const l=k-row.length
          this.faces.push(l-1,k-1,k,k,l,l-1)
        }
      }
    }
  }

  floor(color:Finish,x:number,y:number,z:number,w:number,d:number,near=1,far=1) {
    const a=x-w*.5,b=x+w*.5,front=z+d*.5,back=z-d*.5
    this.quad(color,[a,y,front],[b,y,front],[b,y,back],[a,y,back],near,far)
  }

  patch(x:number,y:number,z:number,w:number,d:number) {
    this.floor(0xffffff,x,y,z,w,d)
    this.uv.splice(-8,8,0,0,1,0,1,1,0,1)
  }

  // A projecting sill or a freestanding object. Trim against a building
  // omits its invisible rear face.
  box(color:Finish,x:number,y:number,z:number,w:number,h:number,d:number,closed=false) {
    const x0=x-w*.5,x1=x+w*.5,y0=y-h*.5,y1=y+h*.5,z0=z-d*.5,z1=z+d*.5
    const a:Point=[x0,y0,z1],b:Point=[x1,y0,z1],c:Point=[x1,y1,z1],e:Point=[x0,y1,z1]
    const p:Point=[x0,y0,z0],q:Point=[x1,y0,z0],r:Point=[x1,y1,z0],s:Point=[x0,y1,z0]
    this.quad(color,a,b,c,e,.84,1)
    this.quad(color,b,q,r,c,.75,.95)
    this.quad(color,p,a,e,s,.75,.95)
    this.quad(color,e,c,r,s,.96,.77)
    this.quad(color,p,q,b,a,.55,.77)
    if (closed) this.quad(color,q,p,s,r,.78,.94)
  }

  // Two connected triangles bend along the central vein. Their normals
  // follow both the leaf and the crown's overall curvature.
  leaf(color:Finish,a:Point,b:Point,c:Point,d:Point,normal:T.Vector3,light:number) {
    const i = this.positions.length/3
    const tint = hue(color)
    this.vertex(a,normal,tint,light*.61)
    this.vertex(b,normal,tint,light*.94,1,0)
    this.vertex(c,normal,tint,light*1.15,1,1)
    this.vertex(d,normal,tint,light*.85,0,1)
    this.faces.push(i,i+1,i+2,i,i+2,i+3)
  }

  // Unlike a tube, a ceramic profile can turn over at the lip. Keep the
  // ring winding and seam fixed while allowing the normals to turn inward.
  revolve(color:Finish,profile:[number,number][],steps:number) {
    const ink=hue(color), normal=this.a
    let travel=0
    for(let j=0;j<profile.length;j++){
      const [radius,y]=profile[j],last=profile[Math.max(0,j-1)],next=profile[Math.min(profile.length-1,j+1)]
      const dy=next[1]-last[1],dr=next[0]-last[0]
      travel+=Math.hypot(y-last[1],radius-last[0])
      for(let i=0;i<=steps;i++){
        const angle=i*Math.PI*2/steps
        const x=Math.cos(angle),z=-Math.sin(angle),k=this.positions.length/3
        normal.set(dy*x,-dr,dy*z).normalize()
        this.vertex([x*radius,y,z*radius],normal,ink,j?1:.62,i/steps,travel)
        if(i>0&&j>0){
          const l=k-steps-1
          this.faces.push(l-1,l,k,k,k-1,l-1)
        }
      }
    }
  }

  // Shared rings follow each bend, avoiding gaps between cylinder ends.
  tube(color:Finish, path:Point[], widths:number[], steps=6,grain=0) {
    const ink = hue(color)
    const p = vec(0,0,0), d = p.clone(), n = p.clone()
    const axis = vec(1,0,0), perp = p.clone()
    let length = 0
    for (let j=0;j<path.length;j++) {
      const k = this.positions.length/3
      const next = path[Math.min(path.length-1,j+1)], previous = path[Math.max(0,j-1)]
      d.set(next[0]-previous[0],next[1]-previous[1],next[2]-previous[2]).normalize()
      if (Math.abs(axis.dot(d))>.975) axis.set(Math.abs(d.x)<.6 ? 1 : 0,0,Math.abs(d.x)<.6 ? 0 : 1)
      axis.addScaledVector(d,-axis.dot(d)).normalize()
      perp.crossVectors(d,axis)
      if (j) length += p.fromArray(path[j]).distanceTo(n.fromArray(previous))
      const r=widths[j]??widths[0]
      for (let i=0;i<=steps;i++) {
        const t=i*Math.PI*2/steps
        n.copy(axis).multiplyScalar(Math.cos(t)).addScaledVector(perp,Math.sin(t))
        // Gentle fluting follows the growth direction, strongest at the
        // buttresses. Matching endpoints keep the texture seam closed.
        let scale=1,tone=j?1:.77
        if(grain){
          const ridge=Math.sin(t*5+grain+length*.32)+.58*Math.cos(t*3-grain+length*.87)
          scale+=ridge*(j<3?.081:.042)
          tone=(.94+.14*ridge+.08*Math.cos(length*4.2+t*2))*(j===0?.45:j===1?.63:j===2?.88:1)
        }
        p.fromArray(path[j]).addScaledVector(n,r*scale)
        this.vertex([p.x,p.y,p.z],n,ink,tone,i/steps,length)
        if (i===steps||!j) continue
        const l=k+i, m=l-steps-1
        this.faces.push(m,m+1,l,l,m+1,l+1)
      }
    }
  }

  rod(color:Finish,a:Point,b:Point,r:number,tip=r,n=6) {
    this.tube(color,[a,b],[r,tip],n)
  }

  draw(g:T.Group,name:string,m:T.MeshStandardMaterial|T.MeshLambertMaterial,cast=false) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    if(this.lighting){
      while(this.lighting.length<this.positions.length)this.lighting.push(0,0,0)
      geo.setAttribute('displayCoord',new T.Float32BufferAttribute(this.lighting,3))
    }
    geo.setIndex(this.faces)
    m.vertexColors = true
    // The lens grades outdoor surfaces separately from the room.
    // Keep exterior shadow colors visible through the second layer of glass.
    m.fog = false
    if (m instanceof T.MeshStandardMaterial) m.envMapIntensity = 2.05
    const mesh = shape(g,geo,m)
    mesh.name = name
    mesh.userData.noBake = true
    mesh.castShadow = cast
    return mesh
  }
}
