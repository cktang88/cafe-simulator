import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {choices,oak} from '../sim/design'
import {batch,dispose} from './build'
import {surfaces} from './interior'
import {sconces} from './sconces'

test('sconces sit above walking height, outside the frames and clear of the retail cabinet',t=>{
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  t.after(()=>{T.TextureLoader.prototype.load=load})
  for(const sconce of choices.sconce)for(const retail of choices.retail){
    const m=surfaces('oak',{...oak,sconce,retail})
    const wall=new T.Group()
    sconces(wall,m)
    wall.updateMatrixWorld()
    const lamps=wall.getObjectsByProperty('name','wall light')
    assert.equal(lamps.length,sconce==='none'?0:retail==='none'?3:2)
    for(const lamp of lamps){
      const b=new T.Box3().setFromObject(lamp)
      assert.ok(b.min.y>2.01&&b.max.y<2.46,sconce+' mounting height')
      assert.ok(b.min.x>=-5.002&&b.max.x< -4.592,sconce+' sticks out')
      if(retail!=='none')assert.ok(b.max.z< -4.39,sconce+' hits store display')
      for(let i=0;i<4;i++){
        const z=-6.94+i*1.54
        assert.ok(b.max.z<z-.478||b.min.z>z+.478,sconce+' on top of print '+i)
      }
    }
    batch(wall)
    let draws=0,faces=0
    wall.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      draws++
      faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
    })
    if(retail==='none')t.diagnostic(sconce+' · '+draws+' draws, '+faces+' triangles')
    assert.ok(draws<=5&&faces<=8500)
    dispose(wall)
  }
})

test('a dimmed fitting remains mounted with no pool of light at zero power',()=>{
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  try{
    const colors=[]
    for(const wallLight of [0,60,160]){
      const m=surfaces('oak',{...oak,sconce:'opal',wallLight})
      const wall=new T.Group()
      sconces(wall,m)
      assert.ok(wall.getObjectByName('wall light'))
      const wash=wall.getObjectByName('sconce glow') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>|undefined
      assert.equal(!!wash,wallLight>0)
      colors.push(wash?.material.uniforms.warm.value.r??0)
      dispose(wall)
    }
    assert.ok(colors[2]>colors[1]&&colors[1]>colors[0])
  }finally{
    T.TextureLoader.prototype.load=load
  }
})
