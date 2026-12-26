import * as T from 'three'
import {shape} from './build'

// Emit repeated small solids into one indexed mesh. Copies can have
// different tints and nonuniform scale without retaining per-piece objects.
export class Details {
  private p:number[] = []
  private n:number[] = []
  private c:number[] = []
  private faces:number[] = []
  private point = new T.Vector3()
  private direction = new T.Vector3()
  private matrix = new T.Matrix4()
  private normals = new T.Matrix3()
  private orient = new T.Quaternion()
  private shade = new T.Color()
  add(geo:T.BufferGeometry, color:T.ColorRepresentation, at:T.Vector3, size:T.Vector3, angles:T.Euler) {
    const transform = this.matrix.compose(at, this.orient.setFromEuler(angles), size)
    const normal = this.normals.getNormalMatrix(transform)
    const positions = geo.getAttribute('position'), normals = geo.getAttribute('normal')
    const tones = geo.getAttribute('color')
    const start = this.p.length/3
    const tint = this.shade.set(color)
    for (let j=0;j<positions.count;j++) {
      const v = this.point.fromBufferAttribute(positions,j).applyMatrix4(transform)
      const d = this.direction.fromBufferAttribute(normals,j).applyNormalMatrix(normal)
      this.p.push(v.x,v.y,v.z)
      this.n.push(d.x,d.y,d.z)
      if (tones) this.c.push(tint.r*tones.getX(j),tint.g*tones.getY(j),tint.b*tones.getZ(j))
      else this.c.push(tint.r,tint.g,tint.b)
    }
    const index = geo.index
    if (index) for (let i=0;i<index.count;i++) this.faces.push(start+index.getX(i))
    else for (let i=0;i<positions.count;i++) this.faces.push(start+i)
  }

  mesh(g:T.Group, material:T.Material) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    geo.setIndex(this.faces)
    material.vertexColors = true
    return shape(g,geo,material)
  }
}
