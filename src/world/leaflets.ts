import * as T from 'three'

// Fold the blade around its midrib. Adjacent sections share vertices so
// highlights pass smoothly from the bend near the stem to the curling tip.
export class Leaflets {
  constructor(private segments=6){}
  private positions:number[]=[]
  private colors:number[]=[]
  private uv:number[]=[]
  private indices:number[]=[]
  add(color:T.Color,at:(t:number,s:number)=>T.Vector3,segments=this.segments,midrib=color){
    const start=this.positions.length/3
    for(let i=0;i<=segments;i++){
      const t=i/segments,tip=!i||i===segments
      for(let s=tip?0:-1;s<=(tip?0:1);s++){
        const p=at(t,s)
        this.positions.push(p.x,p.y,p.z)
        this.uv.push(.5+.5*s,t)
        const light=(.61+.53*t)*(s===0?1.08:s>0?.89:.81)
        const tint=s===0?midrib:color
        this.colors.push(tint.r*light,tint.g*light,tint.b*light)
        const k=this.positions.length/3-1
        if(i===segments)this.indices.push(k-3,k,k-2,k-2,k,k-1)
        else if(i&&s>-1){
          this.indices.push(i===1?start:k-4,k-1,k)
          if(i>1)this.indices.push(k-4,k,k-3)
        }
      }
    }
  }
  draw(parent:T.Group,name:string,map:T.Texture,roughness=.475){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({
      side:T.DoubleSide,vertexColors:true,roughness,map,
    }))
    mesh.receiveShadow=mesh.castShadow=true
    mesh.name=name
    parent.add(mesh)
    return mesh
  }
}
