import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import * as T from 'three'
import {processor} from './walkRender/processor'
import {type Raster,Store} from './walkRender/storage'
import {type Sky,type Piece,type Pose,packet} from './walkRender/model'

async function kernel(){
  const bytes=Uint8Array.from(await readFile('public/engine/foot.wasm'))
  const {instance}=await WebAssembly.instantiate(bytes)
  return instance.exports as Raster
}
const sun=():Sky=>{
  const values=new Array<number>(95).fill(0)
  const ident=new T.Matrix4()
  ident.toArray(values)
  values[41]=.82
  const mips=[new Uint16Array(6*87360*4)]
  return {values,mips,count:0}
}
const camera=(width=88,height=88)=>{
  const c=new T.PerspectiveCamera(60,width/height,.014,70)
  const eye=c.position.toArray()
  const vp=c.projectionMatrix.toArray()
  const pose:Pose={width,height,vp,eye,moving:[],palettes:[]}
  return pose
}
function tri(z:number,id:number,color=[1,.1,0],opacity=1){
  const part=packet()
  part.materials.push({id:id+1,flags:2+Number(opacity<1),
    values:[...color,0,0,0,0,1,opacity,0,0,1,1,0],maps:[0,0,0,0]})
  const vertex=([x,y]:number[])=>[x,y,z,0,0,1,1,1,1,0,0]
  const piece:Piece={
    id,vertex:new Float32Array([[-.44,-.42],[.51,-.4],[0,.5]].flatMap(vertex)),
    index:new Uint16Array([0,1,2]),side:T.FrontSide,material:id+1,features:0,bound:[0,0,z,1],
  }
  part.meshes.push(piece)
  return part
}
test('the walking shader resolves depth, alpha and transforms in the Three perspective',async()=>{
  const api=await kernel(),sky=sun()
  const engine=processor(api,sky)
  engine.add(tri(-1.4,0,[1,0,0]))
  engine.add(tri(-.98,1,[0,1,0]))
  engine.add(tri(-.83,2,[0,0,1],.44))
  engine.light(sky.values)
  const p=camera(),middle=(44*88+44)*4
  const pixel=()=>[...engine.frame(p).rgba.slice(middle,middle+3)]
  const [red]=pixel()
  assert.ok(red>210)
  p.palettes.push(Float32Array.from(new T.Matrix4().elements))
  p.moving=[1,0]
  const [r,g,b]=pixel()
  assert.ok(g>210&&r<32&&b<32)
  p.moving.push(2,0)
  const blend=pixel()
  assert.ok(blend[2]>140&&blend[1]>170&&blend[0]<32)
  p.palettes[0][12]=20
  assert.equal(pixel()[0],red)
  p.palettes[0][12]=0
  p.palettes[0][14]=-5
  assert.equal(pixel()[0],red)
  assert.throws(()=>engine.frame(camera(1920,1200)),/resolution/)
})
test('joint weights move the same triangle from the same bind pose on every tick',async()=>{
  const api=await kernel(),engine=processor(api,sun())
  const piece=tri(-1,1)
  const weights=new Float32Array(24)
  const indices=new Uint32Array(weights.buffer)
  for(let i=0;i<3;i++){
    indices[i*8+1]=1
    weights[i*8+4]=.25
    weights[i*8+5]=.75
  }
  piece.meshes[0].skin=weights
  engine.add(piece)
  engine.light(sun().values)
  const p=camera(90,60)
  const m=new T.Matrix4()
  p.palettes.push(Float32Array.from([...m.elements,...m.elements]))
  p.moving=[1,0]
  const center=()=>engine.frame(p).rgba[(90*30+45)*4]
  const first=center()
  assert.ok(first>195)
  p.palettes[0][28]=.5
  assert.ok(center()<35)
  p.palettes[0][12]=-1.5
  assert.equal(center(),first)
  assert.equal(center(),first)
  p.moving=[]
  assert.ok(center()<35)
})
test('clamp memory and validate triangle indices before enabling the CPU path',async()=>{
  const api=await kernel()
  const store=new Store(api)
  assert.throws(()=>store.alloc(256*1024*1024),/memory/)
  const s=sun(),p=processor(api,s)
  const data=tri(-.7,0)
  data.meshes[0].index[0]=5
  assert.throws(()=>p.add(data),/geometry/)
  assert.throws(()=>p.light([1]),/lighting/)
})


test('a walking guest keeps the WebGL jacket pigment on sleeves and off hands',async()=>{
  const engine=processor(await kernel(),sun())
  const actor=tri(-1,1,[.04,.04,.04])
  const m=actor.materials[0]
  m.flags|=4096|65536
  m.pigment=[.04,.38,.77,.04]
  engine.add(actor)
  const hand=tri(-1,2,[.04,.04,.04])
  hand.materials[0]={...m,id:3}
  for(const i of [0,1,2])hand.meshes[0].vertex[i*11+6]=0
  engine.add(hand)
  engine.light(sun().values)
  const p=camera()
  p.palettes=[Float32Array.from(new T.Matrix4().elements)]
  const center=(id:number)=>{
    p.moving=[id,0]
    const pointer=(44*88+44)*4
    return Array.from(engine.frame(p).rgba.slice(pointer,pointer+3))
  }
  const [r,g,b]=center(1)
  assert.ok(b>g&&g>r*2)
  const neutral=center(2)
  assert.ok(Math.max(...neutral)-Math.min(...neutral)<12)
})

test('dining lamps reach tables and seated guests during camera travel',async()=>{
  const settings=sun(),engine=processor(await kernel(),settings)
  const x=1.537,z=-4.486
  for(const id of [0,1]){
    const matte=tri(-1,id,[.073,.046,.035])
    const piece=matte.meshes[0]
    const [px,py,pz]=id?[0,0,0]:[x,.74,z]
    piece.vertex=new Float32Array([[-.45,.42],[.51,.4],[0,-.5]].flatMap(
      ([u,v])=>[px+u,py,pz+v,0,1,0,1,1,1,0,0]))
    piece.bound=[px,py,pz,1]
    engine.add(matte)
  }
  const pose=camera(),camera3D=new T.PerspectiveCamera(60,1,.014,70)
  camera3D.position.set(x,2,z)
  camera3D.up.set(0,0,-1)
  camera3D.lookAt(x,0,z)
  camera3D.updateMatrixWorld()
  pose.eye=camera3D.position.toArray()
  pose.vp=new T.Matrix4().multiplyMatrices(camera3D.projectionMatrix,camera3D.matrixWorldInverse).toArray()
  pose.palettes=[Float32Array.from(new T.Matrix4().makeTranslation(x,1.28,z).elements)]
  const measure=({brightness=1,spread=1.31,night=1,cloud=0,room=1}={})=>{
    const values=settings.values
    values.splice(58,4,night,cloud,0,room)
    values.splice(87,7,1,.61,.36,0,spread,brightness,1)
    engine.light(values)
    const red=()=>engine.frame(pose).rgba[(44*88+44)*4]
    pose.moving=[]
    const table=red()
    pose.moving=[1,0]
    return {table,guest:red()}
  }
  const unlit=measure({brightness:0}),warm=measure()
  const day=measure({night:0}),rain=measure({night:0,cloud:1})
  assert.deepEqual(measure({room:2}),unlit)
  assert.deepEqual(measure({spread:.69}),unlit)
  assert.ok(warm.table>unlit.table+18&&warm.guest>unlit.guest+16)
  assert.equal(day.guest,unlit.guest)
  assert.ok(day.table>unlit.table&&day.table<rain.table&&rain.table<warm.table)
  assert.ok(rain.guest>day.guest&&rain.guest<warm.guest)
  assert.ok(measure({brightness:.2}).guest<warm.guest)
})

test('walking keeps both menu rows, pastry tickets and apron on the task-light circuit',async()=>{
  const settings=sun(),engine=processor(await kernel(),settings)
  const pose=camera(),camera3D=new T.PerspectiveCamera(60,1,.014,70)
  // A fixed receiver on the board, another on each ticket rail and an
  // animated receiver facing the staff side of the tea counter.
  const probes=[
    {x:.634,y:2.66,z:4.16,towards:-1},
    {x:.634,y:1.79,z:4.16,towards:-1},
    {x:1.755,y:1.237,z:-.259,towards:-1},
    {x:1.755,y:1.478,z:-.259,towards:-1},
    {x:-.61,y:1.13,z:2.93,towards:1},
  ]
  for(const [i,{x,y,z,towards}] of probes.entries()){
    const moving=i===4,part=tri(0,+moving,[.073,.046,.035])
    const piece=part.meshes[0]
    piece.vertex=new Float32Array([[-.09,-.08],[.09,-.08],[0,.1]].flatMap(
      ([u,v])=>[x+u*towards,y+v,z,0,0,towards,1,1,1,0,0]))
    piece.bound=[x,y,z,.18]
    engine.add(part)
  }
  pose.palettes=[Float32Array.from(new T.Matrix4().elements)]
  pose.moving=[1,0]
  const measure=(task:number,room=1)=>{
    const values=settings.values
    values[58]=1
    values[61]=room
    values.splice(87,8,1,.61,.36,0,1.31,1,1,task)
    engine.light(values)
    return probes.map(({x,y,z,towards})=>{
      camera3D.position.set(x,y,z+towards*.22)
      camera3D.lookAt(x,y,z)
      camera3D.updateMatrixWorld()
      pose.eye=camera3D.position.toArray()
      pose.vp=new T.Matrix4().multiplyMatrices(camera3D.projectionMatrix,camera3D.matrixWorldInverse).toArray()
      return engine.frame(pose).rgba[(44*88+44)*4]
    })
  }
  const dark=measure(0),bright=measure(1)
  bright.forEach((value,i)=>assert.ok(value>dark[i]+12,'receiver '+i))
  assert.deepEqual(measure(0,2),measure(1,2))
})

test('direct skylight reaches the far side of the street without lifting the café or its entry trim',async()=>{
  const sky=sun(),engine=processor(await kernel(),sky)
  const sample=tri(-1.03,1,[.116,.116,.116])
  engine.add(sample)
  const pose=camera()
  pose.moving=[1,0]
  const c=new T.PerspectiveCamera(60,1,.014,70)
  function probe(z:number,cloud:number,night=0){
    c.position.z=z
    c.updateMatrixWorld()
    pose.eye=c.position.toArray()
    pose.vp=new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).toArray()
    pose.palettes=[Float32Array.from(new T.Matrix4().makeTranslation(0,0,z).elements)]
    sky.values.splice(58,4,night,cloud,0,1)
    engine.light(sky.values)
    const start=(44*88+44)*4
    return Array.from(engine.frame(pose).rgba.slice(start,start+3))
  }
  const inside=probe(-4,0)
  assert.deepEqual(inside,probe(-4,1))
  const trim=probe(-7.12,0)
  assert.deepEqual(trim,probe(-7.12,1))
  const sunlit=probe(-11,0)
  const grey=probe(-11,1)
  const evening=probe(-11,0,1)
  assert.ok(sunlit[1]>trim[1]+21&&sunlit[2]>grey[2]+8)
  assert.ok(grey[1]>evening[1]+15)
})

test('wax catches the glass doors in the walking pass and ignores the wall between openings',async()=>{
  const sky=sun()
  sky.values.splice(16,6,0,-1,0,8,8,8)
  sky.values.splice(46,9,1,0,0,0,1,0,0,0,1)
  const engine=processor(await kernel(),sky)
  const sample=tri(-1,1,[.1,.1,.1])
  const plane=sample.meshes[0]
  plane.vertex=new Float32Array([[-.75,.81],[.75,.81],[0,-.93]].flatMap(
    ([u,v])=>[u,0,v,0,1,0,1,1,1,0,0]))
  const wax=sample.materials[0]
  wax.flags=1<<21
  wax.values[7]=.13
  wax.pigment=[.74,5,0,.55,1]
  engine.add(sample)
  engine.light(sky.values)
  const c=new T.PerspectiveCamera(37,1,.014,70),pose=camera()
  const read=(x:number)=>{
    c.position.set(x,1.57,-1)
    c.lookAt(x,0,-4.5)
    c.updateMatrixWorld()
    pose.eye=c.position.toArray()
    pose.vp=new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).toArray()
    pose.palettes=[Float32Array.from(new T.Matrix4().makeTranslation(x,0,-4.5).elements)]
    pose.moving=[1,0]
    return engine.frame(pose).rgba[(44*88+44)*4+1]
  }
  const door=read(.54),wall=read(1.31),window=read(2.84)
  assert.ok(door>wall+24&&window>wall+24,JSON.stringify({door,wall,window}))
})
