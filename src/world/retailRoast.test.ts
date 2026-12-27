import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {batch,dispose,mat} from './build'
import {counterRoast} from './retailRoast'

test('gusseted pouches, labels, closures and valves share a small batch on the retail shelf',()=>{
  const label=mat(0xffffff)
  const pack=counterRoast(label,mat(0xffd888),mat(0x201608),mat(0xf6edd7),mat(0xa97641))
  const root=new T.Group()
  let lastEdge=-.282
  for(let i=0;i<4;i++){
    const x=-.168+i*.169
    pack(root,x,0,.122,[.132,-.083,.059,-.175][i],.27,i%2===0)
    const group=root.children[i]
    const bounds=new T.Box3().setFromObject(group,true)
    assert(bounds.min.x>lastEdge)
    assert(bounds.max.x<.455)
    assert(bounds.min.y>=0&&bounds.min.y<.0005)
    assert(bounds.max.y<.33)
    assert(bounds.min.z>.034&&bounds.max.z<.249)
    lastEdge=bounds.max.x
  }
  batch(root,true)
  let faces=0,draws=0,labels=0
  root.traverseVisible(o=>{
    if(!(o instanceof T.Mesh))return
    const g=o.geometry
    for(const a of Object.values(g.attributes) as T.BufferAttribute[])assert.ok(a.array.every(Number.isFinite))
    faces+=(g.index?.count??g.attributes.position.count)/3
    draws++
    if(o.material===label)labels++
  })
  assert.equal(labels,1)
  assert(draws<=6&&faces<=9200,draws+' calls, '+faces+' faces')
  dispose(root)
})
