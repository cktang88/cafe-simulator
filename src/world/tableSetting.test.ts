import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {createGame,validateGame} from '../sim'
import {choices,oak,designForPiece,readingDiameter} from '../sim/design'
import {currentPlan,renovate} from '../sim/renovation'
import {readDrawing,writeDrawing} from '../design/patternBook'
import {slotLabel} from '../sim/tables'
import {deskReach,atTable} from './guestMotion'
import {guestProp} from './guestProps'
import {surfaces} from './interior'
import {local,seating} from './seating'
import {tablePlace} from './tableware'
import {platePlace,waterPlace} from './placeSetting'
import {dressTable,readingLight,tableCards} from './tableSetting'
import {dispose} from './build'

function preview(run:()=>void){
  const load=T.TextureLoader.prototype.load
  T.TextureLoader.prototype.load=()=>new T.Texture() as any
  Object.assign(globalThis,{Path2D,document:{createElement:()=>createCanvas(1,1)}})
  try{run()}finally{
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
    T.TextureLoader.prototype.load=load
  }
}

test('table lamp and card settings round-trip with custom drawings and the running café',()=>{
  const g=createGame()
  const p=currentPlan(g.decor)
  p.design.arrangement='lamp'
  p.pieces[7]={turns:2,arrangement:'card'}
  p.pieces[4]={turns:1,arrangement:'lamp',bulb:3900}
  const saved=readDrawing(writeDrawing({title:'Evening service',plan:p}))!
  assert.deepEqual(saved.plan,p)
  assert.equal(renovate(g,saved.plan),null)
  assert.ok(validateGame(g))
  assert.equal(designForPiece(g.decor.design!,g.decor.pieces![7]).arrangement,'card')
  assert.equal(designForPiece(g.decor.design!,g.decor.pieces![4]).bulb,3900)
})

test('card engraving, tint and small lights follow the house design',()=>preview(()=>{
  const root=new T.Group(),g=createGame(),m=surfaces('mill')
  const place=tableCards(m,g.brand)
  const sheet=new Set<T.Texture>()
  for(let i=0;i<12;i++){
    const sign=dressTable(root,m,0,.753,0,i,place)!
    assert.equal(sign.name,'table card '+slotLabel(i))
    sign.traverse(o=>{
      if(!(o instanceof T.Mesh)||!o.material.map||o.material.color.getHex()!==0xffffff) return
      if(o.material.map.image?.width!==1024||o.material.map.image?.height!==960)return
      sheet.add(o.material.map)
      const uv=o.geometry.attributes.uv
      for(let j=0;j<uv.count;j++){
        assert.equal(Math.floor(uv.getX(j)*4),i%4)
        assert.equal(Math.floor(uv.getY(j)*3),2-Math.floor(i/4))
      }
    })
  }
  assert.equal(sheet.size,1)
  const dim=surfaces('walnut',{...oak,brightness:35,arrangement:'lamp'})
  const bright=surfaces('fern',{...oak,brightness:140,arrangement:'lamp'})
  const pool=(p:typeof m)=>{
    const light=dressTable(root,p,0,.753,0,4)!
    assert.equal(light.name,'reading lamp')
    const wash=light.getObjectByName('pool of light') as T.Mesh<T.BufferGeometry,T.ShaderMaterial>
    assert.ok(!wash.material.depthWrite&&!wash.castShadow)
    return wash.material.uniforms.warm.value.r
  }
  assert.equal(pool(bright),4*pool(dim))
  dispose(root)
}))

test('each shade has a distinct profile at the width shown in the studio',()=>preview(()=>{
  for(const table of [true,false])for(const diameter of [180,310,460]){
    const profiles=new Set<string>()
    for(const shade of choices.shade){
      const root=new T.Group()
      const m=surfaces('oak',{...oak,shade,diameter})
      readingLight(root,m,table)
      const head=root.children[0]
      const profile=head.children[0] as T.Mesh<T.LatheGeometry>
      profiles.add(JSON.stringify(profile.geometry.parameters.points))
      const bounds=new T.Box3().setFromObject(head,true)
      const width=Math.max(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)
      assert.ok(Math.abs(width*1000-readingDiameter(diameter,table))<.05,shade)
      dispose(root)
    }
    assert.equal(profiles.size,choices.shade.length)
  }
}))

test('every arrangement clears cups, water, plate, laptop and book at all usable seat positions',()=>preview(()=>{
  const g=createGame()
  const card=tableCards(surfaces('mill'),g.brand)
  const cases=['bistro','communal','stool','sofa','bench']
  const desk=['laptop','read'] as const
  const bounds=desk.map(k=>{
    const prop=guestProp(k,0)
    const b=new T.Box3()
    prop.updateMatrixWorld()
    prop.traverse(o=>{
      if(o instanceof T.Mesh&&!o.material.transparent)b.expandByObject(o,true)
    })
    dispose(prop)
    return b
  })
  const v=new T.Vector3()
  for(const arrangement of choices.arrangement){
    const m=surfaces('oak',{...oak,arrangement,diameter:460})
    for(let i=0;i<12;i++){
      const root=new T.Group()
      const object=dressTable(root,m,0,0,0,i,card)
      if(arrangement==='bare'){
        assert.ok(!object&&!root.children.length)
        continue
      }
      const points:T.Vector3[]=[]
      root.updateMatrixWorld()
      let triangles=0,calls=0
      root.traverse(o=>{
        if(!(o instanceof T.Mesh)||o.material.transparent)return
        const attr=o.geometry.attributes.position
        triangles+=(o.geometry.index?.count??attr.count)/3
        calls++
        for(let j=0;j<attr.count;j++){
          const q=v.fromBufferAttribute(attr,j).applyMatrix4(o.matrixWorld)
          assert.ok(q.y>=-.0002&&q.y<.30)
          points.push(q.clone())
        }
      })
      assert.ok(triangles<1920&&calls<=7,[arrangement,i,triangles,calls].join(' '))
      for(const item of cases){
        const layout=Array<string|null>(12).fill(null)
        layout[i]=item
        const [f]=seating(layout)
        const z=item==='sofa'||item==='bench'?.358:item==='stool'?.068:.03
        const center=local(f,item==='stool'?.388:.018,z)
        const co=Math.cos(f.yaw),si=Math.sin(f.yaw)
        const dishes=[]
        for(const seat of f.seats){
          for(const activity of ['laptop','chat'] as const){
            dishes.push({...tablePlace(item,seat,activity),kind:'drink',h:.152,r:.045})
            dishes.push({...platePlace(item,seat,activity),kind:'plate',h:.085,r:.077})
            dishes.push({...tablePlace(item,seat,activity),kind:'saucer',h:.016,r:.077})
          }
          dishes.push({...waterPlace(item,seat),kind:'water',h:.115,r:.034})
          if(!atTable(item))continue
          const deskX=(center.x-seat.x)*Math.cos(seat.yaw)-(center.z-seat.z)*Math.sin(seat.yaw)
          const deskZ=(center.x-seat.x)*Math.sin(seat.yaw)+(center.z-seat.z)*Math.cos(seat.yaw)-deskReach(item)
          const dir=Math.cos(f.yaw-seat.yaw)
          for(const p of points)for(const b of bounds){
            v.set(deskX+dir*p.x,p.y,deskZ+dir*p.z)
            if(b.containsPoint(v))assert.fail([arrangement,i,item,'desk',v.toArray()].join(' '))
          }
        }
        for(const dish of dishes){
          const dx=(dish.x-center.x)*co-(dish.z-center.z)*si,dz=(dish.x-center.x)*si+(dish.z-center.z)*co
          for(const p of points){
            if(p.y>dish.h)continue
            if((p.x-dx)**2+(p.z-dz)**2<dish.r*dish.r)assert.fail([arrangement,i,item,dish.kind,p.toArray()].join(' '))
          }
        }
      }
      dispose(root)
    }
  }
}))

