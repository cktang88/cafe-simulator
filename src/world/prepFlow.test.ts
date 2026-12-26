import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {vec} from './build'
import {grains,mound,steam,stream,vortex} from './prepFlow'

test('pouring conserves volume as the liquid speeds up and stops cleanly',()=>{
  const root=new T.Group()
  const pour=stream(root,0xfcebc9,.004)
  const start=vec(.015,.24,.04),end=vec(.003,.075,.043)
  const jet=root.getObjectByName('pour-stream') as T.Mesh
  pour(start,end,1.71)
  const pos=jet.geometry.attributes.position
  const radius=(i:number)=>new T.Vector3().fromBufferAttribute(pos,i)
    .distanceTo(new T.Vector3().fromBufferAttribute(pos,i+4))/(2*Math.sin(4*Math.PI/9))
  assert.ok(Math.abs(pos.getY(0)-.24)<.0001)
  assert.ok(Math.abs(pos.getY(pos.count-1)-end.y)<.001)
  const ratio=radius(pos.count-10)/radius(0)
  const speed=Math.sqrt(.59**2+19.62*(start.y-end.y))
  assert.ok(Math.abs(ratio-Math.sqrt(.59/speed))<.095)
  pour(start,end,1.9,0)
  assert.equal(jet.visible,false)
})

test('foam, sifted tea and steam update their instance buffers in place',()=>{
  const root=new T.Group(),center=vec(.07,.06,.08)
  const whisk=vortex(root,.036,0x849923,0xbcd561)
  const sift=grains(root,0x78942d,148,.0005,.016)
  const plume=steam(root)
  mound(root,0x78942d,.02,.005)
  const particles:T.InstancedMesh[]=[]
  root.traverse(o=>{if(o instanceof T.InstancedMesh)particles.push(o)})
  assert.equal(particles.length,3)
  const storage=particles.map(o=>o.instanceMatrix.array)
  for(let i=0;i<12;i++){
    const time=.13*i
    whisk(center,time,.9)
    sift(center,.041,time)
    plume(center,time)
    for(const [j,obj] of particles.entries()){
      assert.equal(obj.instanceMatrix.array,storage[j])
      assert(obj.instanceMatrix.array.every(Number.isFinite))
    }
  }
})

test('espresso blondes during extraction and carries crema with the flow',()=>{
  const root=new T.Group()
  const pour=stream(root,0xa74a10,.0021,'espresso')
  const start=vec(.025,.212,.127),end=vec(.014,.115,.127)
  const jet=root.getObjectByName('pour-stream') as T.Mesh
  const colors=jet.geometry.attributes.color
  const storage=colors.array
  const frame=(time:number,fill:number,flow=1)=>{
    pour(start,end,time,flow,fill)
    assert.equal(storage,colors.array)
    return Array.from(storage)
  }
  const early=frame(.82,.16),late=frame(.82,.89)
  // A paused shot is reproducible. All angular samples at the cylinder
  // seam match and the highlights travel instead of sticking to the tube.
  assert.deepEqual(late,frame(.82,.89))
  assert.notDeepEqual(late,frame(.88,.89))
  const total=(values:number[])=>values.reduce((n,x)=>n+x,0)
  assert.ok(total(late)>1.32*total(early))
  for(let i=0;i<late.length;i+=30)assert.deepEqual(late.slice(i,i+3),late.slice(i+27,i+30))
  frame(1.4,1,0)
  assert.equal(jet.visible,false)
})
