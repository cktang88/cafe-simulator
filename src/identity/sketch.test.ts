import test from 'node:test'
import assert from 'node:assert/strict'
import {recoverSketch,keepSketch,clearSketch} from './sketch'
import {maxStrokes,maxPoints} from '../sim/print'

test('an unfinished print stays with its café and tab',()=>{
  const initial={name:'Island',color:'#194031',logo:'cup'}
  const brand={...initial,name:''}
  const artwork={...brand,logo:'drawing'}
  const sketch={brand,artwork,editing:true,erased:[[0,10,100,5]]}
  let text:string|null=null
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  try{
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
      setItem:(_:string,v:string)=>{text=v},getItem:()=>text,removeItem:()=>{text=null},
    }})
    keepSketch(125,initial,sketch)
    assert.deepEqual(recoverSketch(125,initial),sketch)
    assert.equal(recoverSketch(124,initial),null)
    assert.equal(recoverSketch(125,{...initial,name:'Bodega'}),null)
    for(const b of [
      {...brand,color:'not a color'}, {...brand,logo:'drawing'}, {...brand,logo:'other'},
      {...brand,name:'a'.repeat(23)}, {...brand,strokes:[[555,0]]}, {...brand,strokes:[[0]]},
    ]){
      keepSketch(125,initial,{...sketch,brand:b})
      assert.equal(recoverSketch(125,initial),null)
    }
    const max={...initial,logo:'drawing',strokes:Array.from({length:maxStrokes},()=>Array(maxPoints*2).fill(100))}
    keepSketch(125,max,{...sketch,brand:max,erased:max.strokes})
    assert.deepEqual(recoverSketch(125,max)?.erased,max.strokes)
    clearSketch()
    assert.equal(recoverSketch(125,max),null)
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw Error('blocked')}})
    keepSketch(125,initial,sketch)
    assert.equal(recoverSketch(125,initial),null)
    clearSketch()
  }finally{
    if(descriptor)Object.defineProperty(globalThis,'sessionStorage',descriptor)
    else Reflect.deleteProperty(globalThis,'sessionStorage')
  }
})
