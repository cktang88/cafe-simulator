import * as T from 'three'
import type {CarriedTool} from './barGeometry'

// The stations batch a whole 2.8 m work surface by finish. At arm's length
// nearly every batch intersects the camera even when few triangles do. On
// software renderers build two short draw lists for the current angle, one
// for the camera and one retaining the offscreen shapes that cast shadows.
export function trimStation(station:T.Group,portableOnly=false) {
  const draws=station.children.flatMap(o=>{
    if(!(o instanceof T.Mesh)||!o.geometry.index)return []
    const original:T.BufferGeometry=o.geometry
    if(portableOnly&&!original.userData.carried)return []
    const source=original.index!
    const length=source.count
    const pos=original.attributes.position
    const mask=new Uint16Array(pos.count)
    const indices=pos.count<65536?new Uint16Array(length*2):new Uint32Array(length*2)
    const geo=new T.BufferGeometry()
    geo.attributes=original.attributes
    geo.setIndex(new T.BufferAttribute(indices,1))
    if(!original.boundingSphere)original.computeBoundingSphere()
    geo.boundingSphere=original.boundingSphere
    const before=o.onBeforeShadow,after=o.onAfterShadow
    let visible=0,casters=0
    o.geometry=geo
    o.onBeforeShadow=()=>geo.setDrawRange(length,casters)
    o.onAfterShadow=()=>geo.setDrawRange(0,visible)
    function frame(planes:T.Plane[],carried?:CarriedTool){
      // A bit shared at all three vertices identifies a separating plane.
      // Crossing triangles and triangles enclosing the screen stay intact.
      mask.fill(0)
      const points=pos.array
      for(let j=0;j<planes.length;j++){
        const plane=planes[j],{x,y,z}=plane.normal
        const edge=-plane.constant-(j<6?.0001:.015)
        const bit=1<<j
        for(let i=0,k=0;i<mask.length;i++,k+=3){
          if(points[k]*x+points[k+1]*y+points[k+2]*z<edge)mask[i]|=bit
        }
      }
      visible=0;casters=0
      const skip=carried&&original.userData.carried?.[carried]
      const a=source.array
      for(let j=0;j<length;j+=3){
        if(skip&&j===skip[0]){j=skip[1]-3;continue}
        const u=a[j],v=a[j+1],w=a[j+2]
        const outside=mask[u]&mask[v]&mask[w]
        if(!(outside&63)){
          indices[visible++]=u;indices[visible++]=v;indices[visible++]=w
        }
        if(outside<64){
          indices[length+casters++]=u;indices[length+casters++]=v;indices[length+casters++]=w
        }
      }
      geo.setDrawRange(0,visible)
      geo.index!.needsUpdate=true
    }
    const dispose=()=>{
      o.onBeforeShadow=before;o.onAfterShadow=after
      o.geometry=original
      // Vertex uploads belong to the shop's shared fixture, only the
      // transient index buffer belongs to this view.
      geo.attributes={}
      geo.dispose()
    }
    return [{frame,dispose}]
  })
  return {
    frame(camera:T.PerspectiveCamera,light:T.Vector3,carried?:CarriedTool){
      camera.updateMatrixWorld()
      const matrix=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      const visible=new T.Frustum().setFromProjectionMatrix(matrix).planes
      // Sweep each camera plane along the sun direction. If a caster may
      // project into view from beyond the plane, widen it by the height of
      // the caster above the lowest possible receiver (the counter edge).
      const shadows=visible.map(p=>{
        const q=p.clone()
        const d=q.normal.dot(light)
        if(d<0){
          const slope=-d/light.y
          q.normal.y+=slope
          q.constant+=slope*.065
          q.normalize()
        }
        return q
      })
      const planes=visible.concat(shadows)
      for(const {frame} of draws)frame(planes,carried)
    },
    dispose(){for(const draw of draws)draw.dispose()},
  }
}
