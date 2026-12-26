import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {fieldBytes,roomGrid} from './roomGrid'
import {windowTexture,roomDaylight} from './windowLight'
import {dispose} from './build'

const data=readFileSync('public/mat/daylight.bin')
const {width,height,depth}=roomGrid
test('an incomplete window grid cannot wrap through the ceiling',()=>{
  assert.equal(data.length,fieldBytes)
  assert.throws(()=>windowTexture(data.subarray(0,-1)),/Incomplete/)
  const map=windowTexture(data)
  assert.equal(map.image.width,6*width)
  assert.equal(map.image.height,height)
  assert.equal(map.image.depth,depth)
  assert.equal(map.magFilter,T.LinearFilter)
  for(let cell=0;cell<depth*height*width;cell++)for(let k=0;k<6;k++){
    const x=cell%width
    const to=((Math.floor(cell/width)*6+k)*width+x)*4
    assert.equal(map.image.data![to+1],data[(cell*6+k)*3+1])
    assert.equal(map.image.data![to+3],255)
  }
  map.dispose()
})

test('glass is brightest toward the street, with reflected light on the far side',()=>{
  const field=(x:number,y:number,z:number,k:number)=>data[18*(x+width*(y+height*z))+3*k+1]
  const chair=field(17,3,9,0),back=field(17,3,9,1)
  assert.ok(chair>back*2&&back>4)
  const door=field(9,4,3,5)
  assert.ok(door>field(9,4,3,4)*2)
  assert.ok(door>field(9,4,14,5))
  assert.ok(!data.includes(255))
})

test('cast lighting releases its own surface layers and retains shared hair maps',()=>{
  const map=windowTexture(data)
  let maps=0,materials=0
  const hair=new T.MeshStandardMaterial({map:new T.Texture()})
  hair.map!.addEventListener('dispose',()=>maps++)
  hair.addEventListener('dispose',()=>maps++)
  const layer=roomDaylight(map,{night:{value:0},cloud:{value:0}})
  const root=new T.Group()
  const mesh=new T.SkinnedMesh(new T.BufferGeometry(),[hair,hair])
  mesh.userData.shared=true
  root.add(mesh)
  layer.apply(root)
  for(const m of mesh.material){
    assert.notEqual(m,hair)
    assert.equal(m.map,hair.map)
    m.addEventListener('dispose',()=>materials++)
  }
  dispose(root)
  assert.equal(maps,0)
  assert.equal(materials,new Set(mesh.material).size)
  layer.dispose()
})
