import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {collections,oak,choices} from '../sim/design'
import {windowDressing} from './windowDressing'
import {latch} from './windowGlass'
import {staticMeshes} from './backAO'
import {dispose} from './build'
import {surfaces} from './interior'

test('street-level treatments stay inside their frames, below the handle and clear of the entrance',t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  t.after(()=>{
    T.TextureLoader.prototype.load=load
    Reflect.deleteProperty(globalThis,'Path2D')
    Reflect.deleteProperty(globalThis,'document')
  })
  for(const dressing of choices.dressing)for(const privacy of [300,540,820]){
    const d={...oak,dressing,privacy}
    const palette=surfaces('oak',d)
    const root=windowDressing(palette)
    const bins=new Set<number>()
    let faces=0,calls=0
    const v=new T.Vector3()
    root.updateMatrixWorld()
    root.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const p=o.geometry.attributes.position
      calls++
      faces+=(o.geometry.index?.count??p.count)/3
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
        const front=v.z< -7.74
        const bay=front?(v.x<0?0:1):Math.round((v.z+6.49)/3.08)+2
        const run=front?Math.abs(v.x)-2.9:v.z+6.49-(bay-2)*3.08
        const depth=front?v.z+8:5-v.x
        assert.ok(Math.abs(run)<(front?1.18:1.25),'window reveal '+v.toArray())
        assert.ok(depth<=.124&&depth>.018,'blocked sill '+v.toArray())
        assert.ok(v.y>=.78499&&v.y<=.81001+.001*privacy,'window height '+v.toArray())
        if(front)assert.ok(Math.abs(v.x)>1.635,'front door blocked')
        bins.add(bay)
      }
    })
    assert.equal(staticMeshes(root).length,0)
    if(dressing==='open')assert.equal(calls,0)
    else assert.deepEqual([...bins].sort(),[0,1,2,3])
    assert.ok(calls<=6&&faces<=12100,dressing+' calls '+calls+' and triangles '+faces)
    if(privacy===820)t.diagnostic(dressing+' · '+calls+' draws, '+faces+' triangles')
    if(dressing!=='open'){
      for(const bars of [2,5,7]){
        const pane=new T.Group()
        latch(pane,palette,bars,1.23,.71,2.41)
        const bounds=new T.Box3().setFromObject(pane)
        assert.ok(bounds.min.y>.789+privacy*.001)
        dispose(pane)
      }
    }
    dispose(root)
  }
})

test('changing the logo reprints the etched panel',t=>{
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)},Path2D})
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  t.after(()=>{
    T.TextureLoader.prototype.load=load
    Reflect.deleteProperty(globalThis,'Path2D')
    Reflect.deleteProperty(globalThis,'document')
  })
  const design=collections.mill.design
  const print=(logo:string)=>{
    const m=surfaces('oak',{...design,dressing:'etched'})
    const root=windowDressing(m,{name:'Thistle',logo,color:'#392e2c'})
    const images=new Set<string>()
    root.traverse(o=>{if(o instanceof T.Mesh&&o.material.map)images.add(o.material.map.image.toDataURL())})
    assert.equal(images.size,1)
    dispose(root)
    return [...images][0]
  }
  assert.ok(print('sun')!==print('leaf'))
})
