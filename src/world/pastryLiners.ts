import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {surfaceGrid} from './backKit'
import {random} from './build'

// One die-cut sheet, stretched to the two pan sizes. Lift only the outer
// margins so a sheet can curl without sliding through the dough.
export function liner(){
  const rand=random(15726)
  const paper=surfaceGrid(20,18,(u,v)=>{
    const x=u-.5,z=.5-v
    const rim=(2*x)**18+(2*z)**16
    const crease=.5+.22*Math.sin(32*u+14*v)+.22*Math.cos(6*u-54*v)
    const lift=(.0018+.005*crease+.003*rand())*rim+.00029*rand()
    return [x+rim*.002*(rand()-.5),lift,z+rim*.002*(rand()-.5)]
  },(u,v)=>{
    const edge=.16*((2*u-1)**14+(2*v-1)**14)
    const fleck=(rand()-.5)*.081
    return [.84+fleck-edge,.764+fleck-edge,.627+fleck-edge]
  })
  return paper
}

export function crumbs(){
  const rand=random(4937)
  const pieces:T.BufferGeometry[]=[]
  for(let i=0;i<6;i++){
    const angle=rand()*Math.PI*2
    const r=.059+rand()*.012
    for(let j=0;j<(i%3===0?3:1);j++){
      const size=.00072+rand()**1.25*.00181
      const piece=new T.OctahedronGeometry(size)
      const tint=new T.Color().setHex([0xb87029,0xe2ae6c,0xa4511c,0xcc934d][i%4])
      const n=piece.attributes.position.count
      const rgb=new T.BufferAttribute(new Float32Array(n*3),3)
      for(let k=0;k<n;k++)rgb.setXYZ(k,tint.r,tint.g,tint.b)
      piece.setAttribute('color',rgb)
      piece.scale(1.28,.51,.72+rand()*.25).rotateX((rand()-.5)*.62).rotateY(rand()*Math.PI)
      piece.translate(Math.sin(angle)*r+.011*(rand()-.5),size*.29,Math.cos(angle)*r+.011*(rand()-.5))
      pieces.push(piece)
    }
  }
  return mergeGeometries(pieces)
}
