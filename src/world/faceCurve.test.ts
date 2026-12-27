import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {faceCurve} from './faceCurve'
import {fitHoops} from './hoops'
import {crownLocks} from './hairLocks'
import {fitCrown,roundCrown} from './hairFit'
import {expressionLight} from './expressionLight'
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
  return {g:part('head'),cards:()=>part('opacity'),eyes:part('eyes').boundingBox!.getCenter(new T.Vector3())}
}

test('capture refinement keeps the geometry sealed and the joint and expression controls attached',async()=>{
  const ids=[...Array.from({length:16},(_,i)=>'guest'+i),...Array.from({length:5},(_,i)=>'staff'+i)]
  for(const id of ids){
    const {g,eyes}=await readHead(id)
    if(id==='guest3')wrapPanel(g)
    const initial=g.attributes.position.count,faces=g.index!.count/3
    const before=g.attributes.position.array
    const names=g.morphAttributes.position!.map(m=>m.name)
    faceCurve(g,eyes,roundCrown(id))
    const {position,normal,skinIndex,skinWeight,clothPanel}=g.attributes
    const count=position.count
    assert(count>initial+90&&count<initial+(roundCrown(id)?480:420),id)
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

test('blinking and smiling rotate authored normals toward the measured change on all 21 heads',async()=>{
  const ids=[...Array.from({length:16},(_,i)=>'guest'+i),...Array.from({length:5},(_,i)=>'staff'+i)]
  for(const id of ids){
    const {g,eyes}=await readHead(id)
    faceCurve(g,eyes,roundCrown(id))
    const {position,normal,uv}=g.attributes
    const source=normal.array.slice()
    expressionLight(g)
    assert.equal(g.morphAttributes.normal,undefined)
    assert.deepEqual(normal.array,source)
    const base=new T.BufferGeometry().setIndex(g.index).setAttribute('position',position)
    base.computeVertexNormals()
    for(const [attribute,index,weight] of [['lidTurn',0,.55],['grinTurn',2,.65]] as const){
      const delta=g.getAttribute(attribute)
      assert(delta.normalized&&delta.array instanceof Int8Array)
      const target=g.morphAttributes.position![index]
      const posed=position.clone()
      for(let i=0;i<posed.array.length;i++)posed.array[i]+=target.array[i]*weight
      const changed=new T.BufferGeometry().setIndex(g.index).setAttribute('position',posed)
      changed.computeVertexNormals()
      let before=0,after=0,samples=0
      const a=new T.Vector3(),b=a.clone(),n=a.clone(),desired=a.clone(),d=a.clone()
      const rotation=new T.Quaternion()
      for(let i=0;i<normal.count;i++){
        d.fromBufferAttribute(delta,i)
        assert(d.length()<.75)
        const v=uv.getY(i),u=Math.abs(uv.getX(i)-.5)
        if(v>.51||v<.177||u>.175)assert.equal(d.lengthSq(),0)
        const check=index===0?u>.028&&u<.106&&v>.258&&v<.32:u<.13&&u>.05&&v>.308&&v<.429
        if(!check)continue
        a.fromBufferAttribute(base.attributes.normal,i)
        b.fromBufferAttribute(changed.attributes.normal,i)
        if(a.dot(b)<.4)continue
        n.fromBufferAttribute(normal,i).normalize()
        desired.copy(n).applyQuaternion(rotation.setFromUnitVectors(a,b))
        const angle=n.angleTo(desired)
        if(angle<Math.PI/180)continue
        samples++
        before+=angle
        after+=n.addScaledVector(d,weight).angleTo(desired)
      }
      assert(samples>45&&after<before*.25,id+' '+attribute+' angle error '+after+'/'+before)
    }
  }
})

test('fitted hair keeps card pairs together and preserves eyelash positions and triangle winding',async()=>{
  for(const id of ['guest5','guest11','guest0']){
    const {g,eyes,cards}=await readHead(id)
    const mesh=cards(),p=mesh.attributes.position,old=p.clone()
    const base=g.clone()
    faceCurve(base,eyes)
    faceCurve(g,eyes,true)
    const extra=g.attributes.position.count-base.attributes.position.count
    assert(extra>90&&extra<200,id+' crown budget')
    fitCrown(g,mesh,eyes,id)
    const matched=new Map<string,T.Vector3>()
    const a=new T.Vector3(),b=a.clone()
    let moved=0
    for(let i=0;i<p.count;i++){
      a.fromBufferAttribute(old,i)
      b.fromBufferAttribute(p,i)
      const key=a.toArray().join()
      if(matched.has(key))assert(b.equals(matched.get(key)!))
      else matched.set(key,b.clone())
      const shift=a.distanceTo(b)
      if(id==='guest0'?a.z>eyes.z-.17:a.y<eyes.y+.01)assert.equal(shift,0)
      assert(shift<.015)
      if(shift>.002)moved++
    }
    assert(moved>25,id)
    const t=new T.Triangle(),idx=mesh.index!.array
    for(let i=0;i<idx.length;i+=3){
      t.setFromAttributeAndIndices(p,idx[i],idx[i+1],idx[i+2]).getNormal(a)
      t.setFromAttributeAndIndices(old,idx[i],idx[i+1],idx[i+2]).getNormal(b)
      assert(a.dot(b)>0,id+' hair face '+i/3)
    }
  }
})

test('crown locks join the original strip buffers without creating another skin or material slot',async()=>{
  for(const id of ['guest11','guest5','guest0','guest9','staff1']){
    const {eyes,cards}=await readHead(id)
    const mesh=cards(),bind=mesh.attributes.skinIndex.getX(0)
    const hair=crownLocks(mesh,eyes,id,bind)
    if(id==='guest0'){
      assert.equal(hair,mesh)
      continue
    }
    const base=mesh.attributes.position.count
    const {position,normal,skinIndex,skinWeight,uv}=hair.attributes
    assert.equal(hair.groups.length,0)
    assert(position.count>base&&position.count<=base+200)
    assert(hair.index!.count<=mesh.index!.count+350*3)
    for(const [name,a] of Object.entries(mesh.attributes)){
      const b=hair.attributes[name]
      assert.equal(b.count,position.count)
      assert.equal(b.normalized,a.normalized)
      assert.deepEqual(b.array.subarray(0,a.array.length),a.array)
    }
    const guide=hair.attributes.lockGuide
    const swept=id==='staff1'||id==='guest9'
    assert.equal(!!guide,swept)
    if(swept){
      // Eyelid motion remains on its original vertices. New hair never
      // moves when the actor squints. The root fade skips both eyes.
      assert.equal(hair.morphTargetsRelative,true)
      assert.equal(guide.array.byteLength,position.count*2)
      const moving=mesh.morphAttributes.position!
      assert.equal(moving.length,3)
      assert.equal(hair.morphAttributes.position!.length,moving.length)
      for(const [i,original] of moving.entries()){
        const out=hair.morphAttributes.position![i]
        assert.equal(out.count,position.count)
        assert.equal(out.name,original.name)
        assert.deepEqual(out.array.subarray(0,base*3),original.array)
        assert(out.array.subarray(base*3).every(n=>n===0))
      }
      let roots=0
      for(let i=0;i<base;i++){
        assert.equal(guide.getX(i),0)
        if(!guide.getY(i))continue
        roots++
        assert.equal(guide.getY(i),-1)
        assert(position.getY(i)>eyes.y+.018)
        for(const m of moving)assert.equal(new T.Vector3().fromBufferAttribute(m,i).length(),0)
      }
      assert.equal(roots,id==='staff1'?22:0)
    }
    for(let i=base;i<position.count;i++){
      assert.equal(skinIndex.getX(i),bind)
      assert.equal(skinWeight.getX(i),1)
      if(swept){
        assert.equal(Math.abs(guide.getX(i)),1)
        assert(guide.getY(i)>=0&&guide.getY(i)<=1)
        assert(position.getY(i)-eyes.y>.033||Math.abs(position.getX(i)-eyes.x)>.057)
      }else assert(position.getY(i)-eyes.y>.07||position.getX(i)-eyes.x<-.08)
      assert(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<1e-5)
      assert(uv.getX(i)>0&&uv.getX(i)<1&&uv.getY(i)>0&&uv.getY(i)<1)
    }
    const idx=hair.index!.array
    for(let i=mesh.index!.count;i<idx.length;i+=12){
      const [a,b,d, , ,c]=idx.subarray(i,i+6)
      assert.deepEqual([...idx.subarray(i,i+12)],[a,b,d,a,d,c,d,b,a,c,d,a])
    }
  }
})

test('filtered jewelry follows the captured head joints, lip shapes and closed wire loops',async()=>{
  for(const id of ['guest2','staff1']){
    const {g,eyes}=await readHead(id)
    const before=g.index!.count,old=new Set(g.index!.array)
    const lip=id==='staff1'
    const wire=fitHoops(g,id)!
    assert.equal(before-g.index!.count,(lip?112:128)*3)
    const used=new Set(g.index!.array)
    const removed=[...old].filter(i=>!used.has(i))
    assert.equal(removed.length,lip?84:144)
    const {position,skinWeight,skinIndex,uv,normal}=wire.attributes
    assert.equal(position.count,lip?56:128)
    const pos=new T.Vector3(),right=pos.clone(),next=pos.clone()
    const shape=wire.morphAttributes.position
    assert.equal(shape?.length??0,lip?g.morphAttributes.position!.length:0)
    for(let i=0;i<position.count;i+=2){
      pos.fromBufferAttribute(position,i)
      assert(pos.equals(right.fromBufferAttribute(position,i+1)))
      assert.equal(uv.getX(i),-1)
      assert.equal(uv.getX(i+1),1)
      assert(Math.abs(right.fromBufferAttribute(normal,i).length()-1)<1e-5)
      const j=wire.index!.getX(i*3+1)
      assert.equal(j,(i+2)%(lip?56:64)+(!lip&&i>=64?64:0))
      assert(pos.distanceTo(next.fromBufferAttribute(position,j))<(lip?.0016:.007))
      for(let k=0;k<4;k++){
        assert.equal(skinIndex.getComponent(i,k),g.attributes.skinIndex.getComponent(removed[0],k))
        assert(Math.abs(skinWeight.getComponent(i,k)-g.attributes.skinWeight.getComponent(removed[0],k))<1e-6)
      }
      if(lip){
        const aa=shape![7] // The captured jaw opening is target seven.
        assert(aa.getY(i)<-.013&&aa.getY(i)>-.016)
      }
    }
    faceCurve(g,eyes)
    assert.equal([...g.index!.array].some(i=>removed.includes(i)),false)
  }
  const {g}=await readHead('guest0')
  const original=g.index
  assert.equal(fitHoops(g,'guest0'),undefined)
  assert.equal(fitHoops(g,'guest2'),undefined)
  assert.equal(g.index,original)
})

test('short and swept styles round long crown facets within 2.15 mm of their original profile',async()=>{
  for(const id of ['staff1','staff2','guest8','guest9']){
    const {g,eyes}=await readHead(id)
    const base=g.clone()
    faceCurve(base,eyes)
    faceCurve(g,eyes,roundCrown(id))
    const added=g.attributes.position.count-base.attributes.position.count
    assert(added>0&&added<=170,id)
    // Compare support points from seven viewing directions. A jump
    // along a profile indicates one segment of the outer silhouette.
    const crown=(p:T.BufferAttribute|T.InterleavedBufferAttribute)=>
      Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).sub(eyes)).filter(v=>v.y>.016)
    const before=crown(base.attributes.position),after=crown(g.attributes.position)
    const d=new T.Vector3()
    const outer=(points:T.Vector3[])=>points.reduce((a,b)=>a.dot(d)>=b.dot(d)?a:b)
    let old=0,now=0
    for(let j=-3;j<=3;j++){
      const yaw=j*Math.PI/6
      let prev:T.Vector3|undefined,next:T.Vector3|undefined
      for(let i=-75;i<=75;i++){
        d.setFromSphericalCoords(1,i*Math.PI/180,yaw+Math.PI/2)
        const a=outer(before),b=outer(after)
        assert(d.dot(b)-d.dot(a)<.00216,id)
        if(prev&&prev.distanceTo(a)>.024)old++
        if(next&&next.distanceTo(b)>.024)now++
        prev=a
        next=b
      }
    }
    assert(now<old*.7,id+' long edges '+old+' → '+now)
  }
})
