import * as T from 'three'
import {createCanvas} from '@napi-rs/canvas'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {choices,oak} from '../sim/design'
import {dispose} from './build'
import {surfaces} from './interior'
import {frame} from './joinery'
import {chairs,furnish} from './furnish'

function bounds(o:T.Object3D) {
  return new T.Box3().setFromObject(o,true)
}
async function preview(run:()=>unknown){
  const old=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{document:{createElement:()=>createCanvas(1,1)}})
  try { await run() } finally {
    T.TextureLoader.prototype.load=old
    Reflect.deleteProperty(globalThis,'document')
  }
}

test('every table base reaches both the floor and slab, including the hairpin heel',()=>preview(()=>{
  const spans:[number,number,boolean][]=[[.644,.644,false],[.738,.738,false],[1.42,.72,true]]
  for(const base of choices.base)for(const [w,depth,communal] of spans)for(const height of [.681,.729]){
    const g=new T.Group(),m=surfaces('oak',{...oak,base,table:communal?'square':'oval'})
    frame(g,m,w,depth,height,communal)
    assert.ok(Math.abs(bounds(g).min.y)<1e-6,base+' must rest on the floor')
    assert.ok(Math.abs(bounds(g).max.y-height)<.002,base+' must reach the underside')
    if(base==='hairpin'){
      assert.equal(g.children.length,4)
      for(const leg of g.children) {
        const [tube,pad,plate]=leg.children as T.Mesh[]
        const bend=bounds(tube),boot=bounds(pad)
        assert.ok(bend.min.y<boot.max.y && bend.min.y>boot.min.y)
        assert.ok(bend.max.y>bounds(plate).min.y)
        const p=tube.geometry.getAttribute('position')
        let low=0
        for(let i=1;i<p.count;i++)if(p.getY(i)<p.getY(low))low=i
        assert.ok(Math.hypot(p.getX(low)-pad.position.x,p.getZ(low)-pad.position.z)<.012)
        assert.ok(Math.abs(boot.min.y)<1e-7)
      }
    }
    dispose(g)
  }
}))

test('chair and high stool ferrules meet their splayed timber legs on all four corners',()=>preview(()=>{
  for(const chair of choices.chair)for(const stool of [false,true]){
    const g=new T.Group(),m=surfaces('oak',{...oak,chair})
    chairs(g,m,.31,.15,-.79,stool)
    g.updateMatrixWorld()
    const legs=g.children[0].children.slice(0,4)
    assert.equal(legs.length,4)
    for(const leg of legs){
      const [timber,metal,contact]=leg.children as T.Mesh[]
      const wood=bounds(timber),boot=bounds(metal)
      assert.equal(metal.material,m.brass)
      assert.ok(Math.abs(boot.min.y)<1e-6)
      assert.ok(wood.min.y<boot.max.y && boot.max.y-wood.min.y<.005)
      assert.ok(Math.abs(wood.max.y-(stool?.695:.435))<1e-6)
      const foot=contact.getWorldPosition(new T.Vector3())
      assert.ok(boot.containsPoint(foot))
    }
    dispose(g)
  }
}))

test('counter seats support both thin and thick counters and shelves stand on the floor',()=>preview(async()=>{
  for(const thickness of [24,48,72]) {
    const m=surfaces('oak',{...oak,thickness,arrangement:'bare'})
    const {root}=await furnish(['stool','shelf'],m,undefined,true)
    const counter=root.getObjectByName('slot-0')!,shelf=root.getObjectByName('slot-1')!
    const iron=counter.children.find(o=>o instanceof T.Mesh && o.material===m.iron)!
    assert.ok(iron)
    assert.ok(Math.abs(bounds(iron).max.y-(1-thickness*.001))<1e-6)
    assert.ok(Math.abs(bounds(iron).min.y)<1e-6)
    assert.ok(Math.abs(bounds(shelf).min.y)<1e-6)
    dispose(root)
  }
}))

test('floor shadows preserve every contact in two draws per repeated chair design',()=>preview(async()=>{
  const {batchContacts}=await import('./build')
  const root=new T.Group(),m=surfaces('oak')
  root.position.set(.3,0,-1)
  root.rotation.y=.29
  for(let i=0;i<6;i++)chairs(root,m,.4*i,.9*(i%2),i*.71,!!(i%2))
  const corners=()=>{
    root.updateMatrixWorld()
    const points:{v:T.Vector3,opacity:number}[]=[]
    let count=0
    root.traverse(o=>{
      if(!(o instanceof T.Mesh)||!o.userData.contact)return
      count++
      assert.ok(!o.castShadow&&!o.receiveShadow&&!o.material.depthWrite)
      const a=o.geometry.attributes.position
      for(let i=0;i<a.count;i++){
        const v=new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
        points.push({v,opacity:o.material.opacity})
      }
    })
    return {count,points}
  }
  const before=corners()
  assert.equal(before.count,30)
  batchContacts(root)
  const after=corners()
  assert.equal(after.count,2)
  assert.equal(after.points.length,before.points.length)
  for(const {v,opacity} of after.points){
    const i=before.points.findIndex(p=>p.opacity===opacity&&p.v.distanceTo(v)<1e-6)
    assert.notEqual(i,-1)
    before.points.splice(i,1)
  }
  dispose(root)
}))
