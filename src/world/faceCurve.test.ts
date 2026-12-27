import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {faceCurve} from './faceCurve'
import {wrapPanel} from './headscarf'

// Retain the real skin and sparse morph targets. Omit image decoding so
// this can run on Node without a browser, WebGL context or a loaded room.
async function readHead(id:string){
  const b=readFileSync('public/people/'+id+'.glb')
  const n=b.readUInt32LE(12)
  const gltf=JSON.parse(b.subarray(20,n+20).toString())
  delete gltf.images
  delete gltf.samplers
  delete gltf.textures
  delete gltf.materials
  for(const m of gltf.meshes)for(const p of m.primitives)delete p.material
  const json=Buffer.from(JSON.stringify(gltf))
  const size=(json.length+3)&~3
  const header=Buffer.from(b.subarray(0,20))
  header.writeUInt32LE(b.byteLength+size-n,8)
  header.writeUInt32LE(size,12)
  const data=Buffer.concat([header,json,Buffer.alloc(size-json.length,32),b.subarray(20+n)])
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')
  const part=(name:string)=>(scene.getObjectByName('actor_'+name) as T.SkinnedMesh).geometry
  return {g:part('head'),eyes:part('eyes').boundingBox!.getCenter(new T.Vector3())}
}

test('capture refinement keeps the geometry sealed and the joint and expression controls attached',async()=>{
  const ids=[...Array.from({length:16},(_,i)=>'guest'+i),...Array.from({length:5},(_,i)=>'staff'+i)]
  for(const id of ids){
    const {g,eyes}=await readHead(id)
    if(id==='guest3')wrapPanel(g)
    const initial=g.attributes.position.count,faces=g.index!.count/3
    const before=g.attributes.position.array
    const names=g.morphAttributes.position!.map(m=>m.name)
    faceCurve(g,eyes)
    const {position,normal,skinIndex,skinWeight,clothPanel}=g.attributes
    const count=position.count
    assert(count>initial+90&&count<initial+420,id)
    assert.equal(g.index!.count/3-faces,(count-initial)*2,id)
    assert.deepEqual(before,position.array.subarray(0,before.length),id)
    assert.deepEqual(g.morphAttributes.position!.map(m=>m.name),names)
    for(const a of [...Object.values(g.attributes),...g.morphAttributes.position!])assert.equal(a.count,count,id)
    for(let i=initial;i<count;i++){
      let sum=0
      for(let j=0;j<4;j++){
        sum+=skinWeight.getComponent(i,j)
        assert(skinIndex.getComponent(i,j)<80)
      }
      assert(Math.abs(sum-1)<1e-6,id)
      if(clothPanel)assert.equal(clothPanel.getX(i),0)
    }
    const pairs=new Map<number,number>()
    const p=new T.Vector3(),q=p.clone(),r=p.clone(),dir=p.clone()
    const index=g.index!.array
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2]
      if(Math.max(a,b,c)<initial)continue
      p.fromBufferAttribute(position,a)
      q.fromBufferAttribute(position,b).sub(p)
      r.fromBufferAttribute(position,c).sub(p)
      dir.crossVectors(q,r).normalize()
      p.fromBufferAttribute(normal,a).add(q.fromBufferAttribute(normal,b)).add(r.fromBufferAttribute(normal,c))
      assert(dir.dot(p)>0,id+' inverted face '+i/3)
      let u=c
      for(let j=i;j<i+3;j++){
        const v=index[j]
        if(Math.max(u,v)>=initial){
          const edge=Math.min(u,v)*count+Math.max(u,v)
          pairs.set(edge,(pairs.get(edge)??0)+(u>v?1:-1))
        }
        u=v
      }
    }
    assert([...pairs.values()].every(n=>n===0),id+' unmatched edges')
  }
})
