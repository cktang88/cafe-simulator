import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {stationMaps,steelFinish} from './steel'
import {unpackProbe} from './probePack'
import {makeBar} from './bar'
import {enamel} from './enamel'
import {createGame} from '../sim'
import {resolveDesign} from '../sim/design'
import {preparation} from '../sim/preparation'
import {extract} from './prepEspresso'
import {clearShot,lightVessels} from './prepStage'

const data=gunzipSync(readFileSync('public/bar/steel.bin'))
for(const file of ['steel1','steel','steel3'])test(file+' has four complete, nonblack GGX levels in all six directions',()=>{
  const data=gunzipSync(readFileSync('public/bar/'+file+'.bin'))
  assert.throws(()=>stationMaps(data.subarray(0,-1)),/Incomplete/)
  const maps=stationMaps(data)
  const cached=stationMaps(unpackProbe(data,261120))
  for(const name of ['shop','group'] as const){
    const m=maps[name]
    assert.deepEqual(m.image,cached[name].image)
    cached[name].dispose()
    assert.equal(m.image.length,6)
    for(const face of m.image as (T.CompressedTextureImageData&{mipmaps:T.CompressedTextureMipmap[]})[]){
      assert.equal(face.mipmaps.length,4)
      for(let i=0;i<4;i++){
        const mip=face.mipmaps[i]
        assert.equal(mip.width,64>>i)
        assert.equal(mip.data.length,mip.width*mip.width*4)
        assert.ok(mip.data.some((n:number,k:number)=>k%4===2&&n>0))
      }
    }
    m.dispose()
  }
})

test('a reflection follows the fitted vessel, clears on the next station and preserves enamel',()=>{
  const g=createGame(42)
  const machine=enamel(makeBar(),resolveDesign(g.decor.theme,g.decor.design))
  const material=(id:string)=>(machine.getObjectByName('Espresso bar / '+id) as T.Mesh).material as T.MeshStandardMaterial
  const panel=material('copper'),metal=material('steel')
  const maps=stationMaps(data)
  const finish=steelFinish(machine,maps,{night:{value:0}})
  assert.equal(material('copper'),panel)
  assert.notEqual(material('steel'),metal)
  const shader={uniforms:{} as Record<string,T.IUniform>,vertexShader:'',fragmentShader:T.ShaderLib.standard.fragmentShader}
  const m=material('steel')
  Reflect.apply(m.onBeforeCompile,m,[shader,{}])
  const {shotCup,shotDetail,shotShape}=shader.uniforms
  assert.match(shader.fragmentShader,/outgoingLight=localMetal/)
  assert.equal(shotCup.value.w,0)
  for(const [base,takeaway] of [['latte',false],['latte',true],['espresso',false]] as const){
    const product=g.products.find(p=>p.id===base+'-hot')!
    const order={takeaway,modifier:''}
    const step=preparation(product,order).find(row=>row.action==='brew')!
    const shot=extract({product,brand:g.brand,order,detail:false},step)
    lightVessels(shot)
    finish.pour(shot)
    assert.equal(shotCup.value.w,takeaway?.109:base==='latte'?.079:.057)
    assert.equal(shotDetail.value.x>0,!takeaway)
    assert.equal(shotDetail.value.y>0,!takeaway)
    assert.ok(shotShape.value.y>shotShape.value.x)
    assert.ok(shotShape.value.toArray().every(Number.isFinite))
    finish.pour()
    assert.equal(shotCup.value.w,0)
    clearShot(shot)
  }
  maps.shop.dispose()
  maps.group.dispose()
})
