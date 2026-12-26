import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {makeBar,makeTea} from './bar'
import {trimStation} from './prepFrustum'

const sun=new T.Vector3(-1.14,1.84,.55)
function camera(x:number,y:number,z:number,dx:number,dy:number,dz:number) {
  const c=new T.PerspectiveCamera(36,1.57,.009,6)
  c.position.set(x+dx,y+dy,z+dz)
  c.lookAt(x,y,z)
  return c
}

test('close-up trimming conserves the camera and shadow silhouettes of both stations',()=>{
  for(const [fixture,c] of [
    [makeBar(),camera(-.481,.145,.064,.088,.226,.273)],
    [makeTea(),camera(.018,.082,.074,.026,.327,.263)],
  ] as const){
    const meshes=fixture.children as T.Mesh[]
    const sources=meshes.map(o=>o.geometry)
    const cut=trimStation(fixture)
    cut.frame(c,sun)
    const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))
    const p=new T.Vector3(),cast=new T.Vector3()
    let total=0,visible=0,shadows=0
    for(const [i,mesh] of meshes.entries()){
      const g=mesh.geometry
      const src=sources[i]
      assert.equal(g.attributes,src.attributes)
      const n=g.drawRange.count,idx=g.index!.array
      const front=new Set(idx.slice(0,n))
      mesh.onBeforeShadow.call(mesh,...([] as unknown as Parameters<T.Mesh['onBeforeShadow']>))
      const {start,count}=g.drawRange
      const behind=new Set(idx.slice(start,start+count))
      mesh.onAfterShadow.call(mesh,...([] as unknown as Parameters<T.Mesh['onAfterShadow']>))
      assert.deepEqual(g.drawRange,{start:0,count:n})
      const pos=g.attributes.position
      for(let j=0;j<pos.count;j++){
        p.fromBufferAttribute(pos,j)
        if(view.containsPoint(p))assert(front.has(j))
        // A visible shadow can come from an object beyond the frame.
        cast.copy(p).addScaledVector(sun,-p.y/sun.y)
        if(view.containsPoint(p)||view.containsPoint(cast))assert(behind.has(j))
      }
      total+=src.index!.count;visible+=n;shadows+=count
    }
    console.log(fixture.name,Math.round(100*visible/total)+'% camera',Math.round(100*shadows/total)+'% shadow')
    assert(visible>0&&visible<total*.5)
    assert(shadows>visible&&shadows<total*.9)
    c.position.x+=.36;c.updateMatrixWorld();cut.frame(c,sun)
    cut.dispose()
    meshes.forEach((o,i)=>assert.equal(o.geometry,sources[i]))
  }
})
