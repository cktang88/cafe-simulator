// Build the distance meshes in Node. No scene, renderer or DCC required.
// The rig retains its original bind matrices, so both streets can reuse
// the source walk capture. Only the locomotion tracks are included here.
import {readFile,writeFile} from 'node:fs/promises'
import {MeshoptSimplifier as simplify} from 'meshoptimizer'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const path=name=>'public/people/'+name+'.glb'
async function source(name){
  const file=await readFile(path(name))
  const length=file.readUInt32LE(12)
  const doc=JSON.parse(file.subarray(20,20+length))
  const bytes=file.subarray(28+length)
  function view(index){
    const info=doc.bufferViews[index]
    return bytes.subarray(info.byteOffset,info.byteOffset+info.byteLength)
  }
  function read(index){
    const a=doc.accessors[index]
    const type=({5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5126:Float32Array})[a.componentType]
    const data=view(a.bufferView)
    return new type(data.buffer,data.byteOffset,data.length/type.BYTES_PER_ELEMENT)
  }
  return {doc,view,read}
}
function output(doc){
  const out={asset:{...doc.asset,generator:'Café Days / pavement LOD'},scene:0,scenes:[{nodes:[]}],
    nodes:[],bufferViews:[],accessors:[]}
  const chunks=[]
  let size=0
  function addView(array,target){
    const buf=Buffer.from(array.buffer,array.byteOffset,array.byteLength)
    chunks.push(buf)
    const item={byteLength:buf.byteLength,byteOffset:size,buffer:0,target}
    size+=buf.byteLength
    if(size%4){
      chunks.push(Buffer.alloc(4-size%4))
      size+=4-size%4
    }
    return out.bufferViews.push(item)-1
  }
  function add(array,info,target){
    const components=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16})[info.type]
    const count=array.length/components
    assert(Number.isInteger(count))
    return out.accessors.push({...info,count,bufferView:addView(array,target)})-1
  }
  async function save(name){
    out.buffers=[{byteLength:size}]
    const json=Buffer.from(JSON.stringify(out))
    const n=Math.ceil(json.length/4)*4
    const header=Buffer.alloc(n+28,32)
    header.write('glTF')
    header.writeUInt32LE(2,4)
    header.writeUInt32LE(header.length+size,8)
    header.writeUInt32LE(n,12)
    header.write('JSON',16)
    json.copy(header,20)
    header.writeUInt32LE(size,20+n)
    header.write('BIN\0',24+n)
    console.log(name,header.length+size,'bytes')
    await writeFile(path(name),Buffer.concat([header,...chunks]))
  }
  return {out,addView,add,save}
}

async function walk(rig){
  const {doc,read}=await source('motions-'+rig)
  const {out,add,save}=output(doc)
  const copy=new Map()
  function take(i){
    if(!copy.has(i))copy.set(i,add(read(i),doc.accessors[i]))
    return copy.get(i)
  }
  const anim=doc.animations.find(a=>a.name==='walk')
  out.nodes=doc.nodes
  out.scenes=doc.scenes
  const samplers=[],channels=[]
  for(const c of anim.channels){
    const node=doc.nodes[c.target.node].name
    if(node.includes('Finger')&&!node.endsWith('0'))continue
    const sampler=anim.samplers[c.sampler]
    channels.push({...c,sampler:samplers.length})
    samplers.push({...sampler,input:take(sampler.input),output:take(sampler.output)})
  }
  out.animations=[{name:anim.name,samplers,channels}]
  await save('walk-'+rig)
}

const atlasWidth=512,atlasHeight=256
async function walker(id){
  const {doc,read,view}=await source('guest'+id)
  const {out,addView,add,save}=output(doc)
  const skin=doc.skins[0]
  const inverse=skin.inverseBindMatrices
  out.skins=[{...skin,inverseBindMatrices:add(read(inverse),doc.accessors[inverse])}]
  out.nodes=doc.nodes.filter(o=>o.mesh===undefined)
  out.scenes=[{nodes:[0,out.nodes.length]}]
  out.nodes.push({name:'Walker',mesh:0,skin:0})
  const points=[],normals=[],coords=[],joints=[],weights=[],faces=[]
  const parts=[]
  const area={body:[0,0,256,256,1080],head:[256,0,160,160,420],eyes:[416,0,96,96,70],opacity:[256,160,192,96,308]}
  for(const mesh of doc.meshes){
    const prim=mesh.primitives[0],mat=doc.materials[prim.material]
    if(!area[mat.name])continue
    const [left,top,width,height,target]=area[mat.name]
    const image=doc.textures[mat.pbrMetallicRoughness.baseColorTexture.index].extensions.EXT_texture_webp.source
    const input=await sharp(view(doc.images[image].bufferView)).resize(width,height,{fit:'fill'}).png().toBuffer()
    parts.push({left,top,input})
    const indices=Uint32Array.from(read(prim.indices))
    const attr=Object.fromEntries(Object.entries(prim.attributes).map(([k,v])=>[k,read(v)]))
    const {POSITION:p,NORMAL:n,TEXCOORD_0:uv,JOINTS_0:j,WEIGHTS_0:w}=attr
    const low=Math.min(...p.filter((_,i)=>i%3===1))
    const lock=new Uint8Array(p.length/3)
    if(mat.name==='body')for(let i=0;i<lock.length;i++)if(p[3*i+1]<low+.017)lock[i]=1
    const [simple]=simplify.simplifyWithAttributes(indices,p,3,uv,2,[.045,.045],lock,Math.min(indices.length,3*target),.062,['Permissive','Regularize'])
    const offset=points.length/3
    const [map,num]=simplify.compactMesh(simple)
    const from=new Uint32Array(num)
    for(let i=0;i<map.length;i++)if(map[i]!==0xffffffff)from[map[i]]=i
    for(const i of from){
      for(let a=0;a<3;a++){
        points.push(p[3*i+a]);normals.push(Math.round(32767*n[3*i+a]))
      }
      const trim=u=>Math.min(1,Math.max(0,u))
      coords.push(Math.round(65535*(left+1+trim(uv[2*i])*(width-2))/atlasWidth),
        Math.round(65535*(top+1+trim(uv[2*i+1])*(height-2))/atlasHeight))
      for(let a=0;a<4;a++){joints.push(j[4*i+a]);weights.push(w[4*i+a])}
    }
    for(const i of simple)faces.push(i+offset)
  }
  assert(points.length/3<65535)
  assert(faces.length/3<2800)
  const base=await sharp({create:{width:atlasWidth,height:atlasHeight,channels:4,background:'#00000000'}})
    .composite(parts).webp({quality:83,alphaQuality:86}).toBuffer()
  out.images=[{bufferView:addView(base),mimeType:'image/webp'}]
  out.extensionsRequired=out.extensionsUsed=['EXT_texture_webp','KHR_mesh_quantization']
  out.textures=[{extensions:{EXT_texture_webp:{source:0}}}]
  out.materials=[{name:'Street clothes',pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.86},alphaMode:'MASK',alphaCutoff:.39,doubleSided:true}]
  const min=[],max=[]
  for(let i=0;i<3;i++){
    const v=points.filter((_,j)=>j%3===i)
    min.push(Math.min(...v));max.push(Math.max(...v))
  }
  const attributes={
    POSITION:add(Float32Array.from(points),{componentType:5126,type:'VEC3',min,max},34962),
    NORMAL:add(Int16Array.from(normals),{componentType:5122,type:'VEC3',normalized:true},34962),
    TEXCOORD_0:add(Uint16Array.from(coords),{componentType:5123,type:'VEC2',normalized:true},34962),
    JOINTS_0:add(Uint8Array.from(joints),{componentType:5121,type:'VEC4'},34962),
    WEIGHTS_0:add(Uint8Array.from(weights),{componentType:5121,type:'VEC4',normalized:true},34962),
  }
  const indices=add(Uint16Array.from(faces),{componentType:5123,type:'SCALAR'},34963)
  out.meshes=[{primitives:[{attributes,indices,material:0}]}]
  console.log(id,points.length/3,'vertices',faces.length/3,'triangles')
  await save('walker'+id)
}

await simplify.ready
for(const rig of ['f','m'])await walk(rig)
for(const id of [0,4,7,10,11,14])await walker(id)
