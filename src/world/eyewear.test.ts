import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {eyewear} from './eyewear'
import {dispose} from './build'

type Part=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
function fit(id:number,name:string){
  const actor=new T.Group(),head=new T.Bone()
  head.name='Head'
  head.position.y=1.55
  head.rotation.z=.5
  const eyes=new T.SkinnedMesh(new T.BoxGeometry(.09,.02,.02))
  eyes.geometry.translate(0,1.61,.04)
  eyes.geometry.computeBoundingBox()
  eyes.name='actor_eyes'
  actor.add(head,eyes)
  actor.updateMatrixWorld()
  eyes.bind(new T.Skeleton([head]))
  if(id===9)actor.add(Object.assign(new T.Mesh(),{name:'actor_glasses'}))
  eyewear(actor,id,name,0)
  actor.updateMatrixWorld()
  const frame=head.getObjectByName('spectacles') as Part|undefined
  return {actor,frame,readers:actor.getObjectByName('actor_glasses')?.visible}
}

test('spectacles clear both pupils on a rotated bind pose and release with the visitor',()=>{
  for(const [id,name] of [[0,'Hana'],[1,'Alice'],[3,'Mona'],[9,'Julia']] as const){
    const {actor,frame}=fit(id,name)
    assert(frame)
    const lenses=frame.children[0] as Part
    assert(lenses instanceof T.Mesh)
    assert(lenses.material.transparent&&!lenses.material.depthWrite)
    assert((frame.geometry.index!.count+lenses.geometry.index!.count)/3<1200)
    const freed=new Set<unknown>()
    for(const part of [frame,lenses]){
      const p=part.geometry.getAttribute('position')
      for(let i=0;i<p.count;i++){
        const {x,y,z}=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld)
        assert(Math.abs(x)<.09 && Math.abs(y-1.61)<.027 && z>-.07 && z<.078)
        if(part===frame)assert(Math.hypot(Math.abs(x)-.031,y-1.61)>.011)
      }
      for(const resource of [part.geometry,part.material])resource.addEventListener('dispose',()=>freed.add(resource))
    }
    dispose(actor)
    assert.equal(freed.size,4)
  }
})

test('reading glasses, fitted frames and bare faces stay mutually exclusive',()=>{
  for(const [name,reading,custom] of [['Clara',true,false],['Lisa',false,true],['Daisy',false,false]] as const){
    const {actor,frame,readers}=fit(9,name)
    assert.equal(readers,reading)
    assert.equal(!!frame,custom)
    dispose(actor)
  }
})
