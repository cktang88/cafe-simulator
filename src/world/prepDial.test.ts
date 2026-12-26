import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import * as T from 'three'
import {dial,dialProjection} from './prepDial'
import {dispose} from './build'

test('both live readouts stay pinned to the four corners of the physical face at any camera angle',()=>{
  const station=new T.Group()
  for(const kind of ['grinder','scale'] as const){
    const d=dial(station,kind,.065,.077,-.053)
    for(const [w,h] of [[390,844],[1280,720],[844,390]]){
      const c=new T.PerspectiveCamera(34,w/h,.009,6)
      c.position.set(-.083,.298,.4)
      c.lookAt(0,.07,0)
      c.setViewOffset(w,h,17,-26,w,h)
      const projection=dialProjection(d,c,w,h)
      const local=d.face.geometry.getAttribute('position')
      for(const index of [0,1,2,3]){
        const p=new T.Vector3().fromBufferAttribute(local,index).applyMatrix4(d.face.matrixWorld).project(c)
        const css=new T.Vector3(index%2*d.w,(index>>1)*d.h,0).applyMatrix4(projection)
        assert(Math.abs(css.x-(p.x+1)*w/2)<.0001)
        assert(Math.abs(css.y-(1-p.y)*h/2)<.0001)
        assert(Number.isFinite(css.z)&&Math.abs(css.z)<1)
      }
    }
  }
  dispose(station)
})
