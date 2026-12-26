import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import * as T from 'three'
import {choices,oak} from '../sim/design'
import {outlets} from '../sim/tables'
import {dispose,group,vec} from './build'
import {banquette} from './banquette'
import {FloorRoutes} from './castPath'
import {cornerTree} from './cornerTree'
import {furnish} from './furnish'
import {surfaces} from './interior'
import {planters} from './planting'
import {benchSpan,local,seating} from './seating'
import {dressSills} from './windowSills'

async function preview(run:()=>unknown){
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
  try{await run()}finally{
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
    T.TextureLoader.prototype.load=load
  }
}
const full=Array<string>(12).fill('bench')

test('fitted runs meet at their seams and split when either bay turns',()=>{
  for(const [slot,step] of [[3,4],[8,-4]]){
    for(let turns=0;turns<4;turns++){
      const plan=full.map((_,i)=>({turns:i===slot+step?turns:0}))
      const fixtures=seating(full,plan)
      const a=fixtures[slot],b=fixtures[slot+step],c=fixtures[slot+step*2]
      const first=benchSpan(a,fixtures),middle=benchSpan(b,fixtures),last=benchSpan(c,fixtures)
      assert.equal(first.left,.785)
      assert.equal(last.right,.785)
      if(turns===0){
        assert.deepEqual(local(a,first.right,0),local(b,-middle.left,0))
        assert.deepEqual(local(b,middle.right,0),local(c,-last.left,0))
      }else{
        assert.equal(middle.wall,false)
        for(const span of [first,middle,last])assert.equal(span.width,1.57)
      }
      assert.equal(benchSpan(fixtures[5],fixtures).wall,false)
    }
  }
})

test('guests and players cannot walk through a bridge, but can walk between tables',()=>preview(async()=>{
  const routes=new FloorRoutes(full),fixtures=seating(full)
  const m=surfaces('oak')
  const {root,boxes,seats}=await furnish(full,m,undefined,true)
  root.updateMatrixWorld()
  const solid=(x:number,z:number)=>boxes.some(b=>b.clone().expandByScalar(.154).containsPoint(vec(x,.28,z)))
  assert.equal(seats.length,36)
  for(const f of fixtures){
    const span=benchSpan(f,fixtures)
    const object=root.getObjectByName('slot-'+f.slot)!
    const lamp=object.getObjectByName('reading lamp')
    assert.equal(!!lamp,span.wall)
    assert.equal(object.userData.slot,f.slot)
    if(span.right===.785)continue
    const bridge=local(f,span.right,-.36)
    const aisle=local(f,span.right,.328)
    assert.equal(solid(bridge.x,bridge.z),true)
    assert.equal(routes.clear(bridge),false)
    assert.equal(solid(aisle.x,aisle.z),false)
    assert.equal(routes.clear(aisle),true)
    const ray=new T.Raycaster(vec(bridge.x,1.6,bridge.z),vec(0,-1,0))
    for(const sign of [-1,1]){
      ray.ray.origin.z=bridge.z-.046*sign*Math.sin(f.yaw)
      let hit:T.Object3D|null=ray.intersectObject(root,true).find(({object})=>
        object instanceof T.Mesh&&!object.material.transparent)!.object
      while(hit&&hit.userData.slot==null)hit=hit.parent
      assert.equal(hit?.userData.slot,sign<0?f.slot:f.slot-4*Math.sin(f.yaw))
    }
  }
  dispose(root)
}))

test('wide shades clear seated shoulders, sills, outlets, trees and hanging vines',()=>preview(()=>{
  const fixtures=seating(full)
  const scene=new T.Group(),v=new T.Vector3()
  const m=surfaces('fern',{...oak,motif:'botanical',diameter:460})
  dressSills(scene,m)
  for(const {x,z,scale,yaw,index} of planters('spare')){
    const tree=group(scene,x,0,z,yaw)
    tree.scale.setScalar(scale)
    cornerTree(tree,index,index?.368:.385)
  }
  const leaves:T.Vector3[]=[]
  scene.updateMatrixWorld()
  scene.traverse(obj=>{
    if(!(obj instanceof T.Mesh))return
    const p=obj.geometry.attributes.position
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld)
      if(v.y>.92&&v.y<1.38)leaves.push(v.clone())
    }
  })
  for(const shade of choices.shade){
    const p=surfaces('fern',{...m.design,shade})
    for(const f of fixtures){
      const span=benchSpan(f,fixtures)
      if(!span.wall)continue
      const root=new T.Group()
      banquette(group(group(root,f.x,0,f.z,f.yaw),0,0,-.396),p,span)
      const lamp=root.getObjectByName('reading lamp')!
      root.updateMatrixWorld()
      const bounds=new T.Box3().setFromObject(lamp,true)
      assert.ok(bounds.min.y>=.927&&bounds.max.y<=1.26)
      assert.ok(bounds.min.x> -4.49&&bounds.max.x<4.77&&bounds.min.z> -7.74)
      for(const {x,z} of outlets)assert.ok(bounds.distanceToPoint(v.set(x,.363,z))>.55)
      for(const seat of f.seats)assert.ok(bounds.distanceToPoint(v.set(seat.x,1.09,seat.z))>.259)
      for(const leaf of leaves)if(bounds.distanceToPoint(leaf)<=.035)
        assert.fail(JSON.stringify({slot:f.slot,shade,bounds,leaf}))
      dispose(root)
    }
  }
  dispose(scene)
}))

test('copied finishes batch independently of rotation while studio selection remains local',()=>preview(async()=>{
  const m=surfaces('oak')
  const layout=Array(6).fill('bistro')
  const pieces=layout.map((_,i)=>({turns:i%4,trim:'#336699'}))
  const normal=await furnish(layout,m)
  const same=await furnish(layout,m,pieces)
  const edit=await furnish(layout,m,pieces,true)
  const count=(a:T.Group)=>{
    let n=0
    a.traverse(o=>{if(o instanceof T.Mesh&&!o.material.transparent)n++})
    return n
  }
  assert.equal(count(same.root),count(normal.root))
  for(let i=0;i<layout.length;i++)assert.equal(edit.root.getObjectByName('slot-'+i)?.userData.slot,i)
  pieces[0].trim='#9b6228'
  const variant=await furnish(layout,m,pieces)
  assert.ok(count(variant.root)>count(same.root))
  for(const set of [normal,same,edit,variant])dispose(set.root)
}))
