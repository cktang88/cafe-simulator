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
  const values=new Array<number>(94).fill(0)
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
