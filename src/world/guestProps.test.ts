import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {dispose} from './build'
import {guestProp,foldingProp} from './guestProps'
import {atTable,deskHeight,deskReach} from './guestMotion'
import {seating,local} from './seating'
import {tablePlace} from './tableware'

test('the book, phone and laptop use real-world dimensions with batched geometry',()=>{
  for(const [kind,w,h,d] of [
    ['laptop',.287,.191,.22],['read',.271,.023,.206],['phone',.075,.154,.015],
  ] as const){
    const prop=guestProp(kind,0)
    const bounds=new T.Box3().setFromObject(prop)
    const size=bounds.getSize(new T.Vector3())
    assert.ok(size.distanceTo(new T.Vector3(w,h,d))<.007,JSON.stringify({kind,size}))
    if(kind!=='phone')assert.ok(Math.abs(bounds.min.y)<.00001)
    assert.ok(prop.getObjectsByProperty('isMesh',true).length<=5)
    dispose(prop)
  }
})

test('packing leaves the open work surface in place and folds about a fixed hinge',()=>{
  for(const kind of ['laptop','read'] as const){
    const open=guestProp(kind,2),prop=foldingProp(kind,2)
    const start=new T.Box3().setFromObject(open,true)
    const bounds=new T.Box3().setFromObject(prop.object,true)
    assert.ok(start.min.distanceTo(bounds.min)<.0001&&start.max.distanceTo(bounds.max)<.0001)
    for(let frame=0;frame<=20;frame++){
      prop.close(frame/20)
      bounds.setFromObject(prop.object,true)
      assert.ok(Math.abs(bounds.min.y)<.0001)
      assert.ok(bounds.max.z<.127&&bounds.min.z>-.111)
      assert.ok(bounds.max.x<.145&&bounds.min.x>-.145)
      if(frame===10)assert.ok(bounds.max.y>.14)
    }
    assert.ok(bounds.max.y<=(kind==='laptop'?.026:.047))
    assert.ok(kind==='laptop'?bounds.min.x<-.14:bounds.min.x>-.004)
    prop.close(0)
    bounds.setFromObject(prop.object,true)
    assert.ok(start.max.distanceTo(bounds.max)<.0001)
    dispose(open)
    dispose(prop.object)
  }
})

test('work surfaces clear each mug and the vase on shared tables, stools, sofas and booths',()=>{
  const layout=['sofa','bench','communal','stool','bistro']
  for(const kind of ['laptop','read'] as const){
    const prop=guestProp(kind,2)
    for(let turns=0;turns<4;turns++){
      const fixtures=seating(layout,layout.map(()=>({turns})))
      for(const f of fixtures){
        const mugs=f.seats.map(s=>tablePlace(f.item,s,kind))
        const offset=f.item==='bench'||f.item==='sofa'?.328:0
        const vase=f.item==='stool'?local(f,.388,.068):local(f,.018,offset+.03)
        for(const seat of f.seats){
          const reach=deskReach(f.item)
          const y=deskHeight(f.item,'m',seat.height)+seat.height-.48+.007
          const bounds=new T.Box3().setFromObject(prop)
          bounds.translate(new T.Vector3(0,y,reach))
          if(atTable(f.item))assert.ok(Math.abs(bounds.min.y-mugs[0].y)<.0001)
          for(const place of [...mugs,vase]){
            const p=new T.Vector3(place.x-seat.x,y,place.z-seat.z).applyAxisAngle(new T.Vector3(0,1,0),-seat.yaw)
            assert.ok(bounds.distanceToPoint(p)>(place===vase?.05:.077),JSON.stringify({kind,item:f.item,p,bounds}))
          }
        }
      }
    }
    dispose(prop)
  }
})
