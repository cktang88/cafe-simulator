import {liveAssets,asset} from '../paint'
import * as T from 'three'
import {decodeCube} from './probe'
import {unpackProbe} from './probePack'
import type {Stage} from './lens'
import type {PrepShot} from './prepStage'
import {barLayout,stationFile} from './barLayout'
import {steelShader} from './steelShader'

const size=130560 // six HDR faces at 64, 32, 16 and 8
export function stationMaps(bytes:Uint8Array){
  bytes=unpackProbe(bytes,2*size)
  const [shop,group]=[bytes.subarray(0,size),bytes.subarray(size)].map(b=>decodeCube(b,64))
  shop.name='Counter'
  group.name='Brew chamber'
  return {shop,group}
}
type Maps=ReturnType<typeof stationMaps>
const shared=new Map<number,Promise<Maps>>()
async function load(level:number){
  const path=stationFile('espresso',level).replace('espresso','steel')
  const res=await fetch(asset('bar/'+path+'.bin'))
  if(!res.ok||!res.body)throw Error('Missing counter reflections')
  const stream=res.body.pipeThrough(new DecompressionStream('gzip'))
  return stationMaps(new Uint8Array(await new Response(stream).arrayBuffer()))
}

export function steelFinish(station:T.Group,maps:Maps,config:Pick<Stage['config'],'night'>){
  const strength={value:1}
  const {offset,lights,groups}=barLayout(station.userData.level)
  const frame=new T.Vector4(offset,-groups[0],...lights).multiplyScalar(.001)
  const details=new T.Vector4()
  const shotCup=new T.Vector4(0,0,0,0),shotShape=new T.Vector4(),shotGlaze=new T.Color()
  for(const mesh of station.children){
    if(!(mesh instanceof T.Mesh)||!(mesh.material instanceof T.MeshStandardMaterial))continue
    const source=mesh.material
    if(source.customProgramCacheKey()!=='bar-steel'||source.metalness<.7)continue
    const paint=source.onBeforeCompile
    const material=mesh.material=source.clone()
    mesh.userData.localPaint=true
    material.customProgramCacheKey=()=>'bar-steel-local'
    material.onBeforeCompile=(shader,renderer)=>{
      paint.call(material,shader,renderer)
      Object.assign(shader.uniforms,{barFrame:{value:frame},counterLight:{value:maps.shop},groupLight:{value:maps.group},
        counterNight:config.night,counterMix:strength,shotCup:{value:shotCup},
        shotShape:{value:shotShape},shotDetail:{value:details},shotGlaze:{value:shotGlaze}})
      shader.fragmentShader=shader.fragmentShader
        .replace('void main() {',steelShader+'\nvoid main() {')
        .replace('#include <opaque_fragment>',`
        outgoingLight=localMetal(P,N,normalize(R),roughnessFactor,F,outgoingLight);
        #include <opaque_fragment>
      `)
    }
  }
  function pour(shot?:Pick<PrepShot,'live'|'station'>){
    shotCup.w=0
    if(shot?.station!=='bar')return
    const cup=shot.live.children.find(o=>o.userData.brew)
    if(!cup||cup.position.y<.07||cup.position.z>.34)return
    const {base,rim,curve,clear,glaze,saucer,handle}=cup.userData.brew
    details.set(saucer,handle,Math.cos(cup.rotation.y),-Math.sin(cup.rotation.y))
    shotCup.set(cup.position.x,cup.position.y,cup.position.z,cup.userData.rim)
    shotShape.set(base,rim,curve,clear?.49:1)
    shotGlaze.setHex(glaze)
  }
  return {strength,pour}
}

export type Steel=ReturnType<typeof steelFinish>
export async function polish(station:T.Group,config:Pick<Stage['config'],'night'>){
  if(!liveAssets()||!import.meta.env?.BASE_URL||typeof DecompressionStream==='undefined')return
  // Browsers without gzip support keep the material's analytic highlights.
  const level=station.userData.level??1
  try{
    const pending=shared.get(level)??load(level)
    shared.set(level,pending)
    return steelFinish(station,await pending,config)
  }catch{shared.delete(level);return}
}
