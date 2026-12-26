import {makeKitchen, makeStock} from '../src/world/back.ts'
import {bakeAO, type BakeLight} from './bakeAO.ts'
import {Color} from 'three'
import sharp from 'sharp'

// Use linear texture averages as the diffuse reflectance of each surface.
// Metals contribute less diffuse light and retain their live specular IBL.
const reflectance=new Map<string,Color>()
async function mean(name:string) {
  if (reflectance.has(name)) return
  const pixels=await sharp('public/back/'+name+'.webp').resize(48,48).removeAlpha().raw().toBuffer()
  const color=new Color(0)
  for(let i=0;i<pixels.length;i+=3) {
    color.add(new Color().setRGB(pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255).convertSRGBToLinear())
  }
  reflectance.set(name,color.multiplyScalar(3/pixels.length))
}

for (const [name,create] of Object.entries({kitchen:makeKitchen,stock:makeStock})) {
  if (process.argv[2] && process.argv[2]!==name) continue
  const group=create()
  let triangles=0
  for (const child of group.children) if ('geometry' in child) {
    const count=((child as import('three').Mesh).geometry.index?.count||0)/3
    if (process.env.DETAIL) console.log(child.name,count)
    triangles+=count
  }
  console.log(name,triangles,'total triangles',group.children.length,'objects',group.userData.colliders.length,'colliders')
  for(const mesh of group.children) if ('material' in mesh) {
    const m=mesh.material as import('three').MeshStandardMaterial
    if (m.map?.name) await mean(m.map.name)
  }
  const lamps:BakeLight[]=(name==='kitchen'?[[-1.108,2.566,-1.007],[1.108,2.566,-1.007]]:[[0,2.473,-.775],[0,2.536,-1.874]])
    .map(([x,y,z])=>({at:[x,y,z],radius:.148,power:1.34,color:0xffe3bf}))
  if (name==='stock') {
    for (const z of [-.586,.272]) lamps.push({
      at:[1.69,1.332,z],u:[0,1.826,0],v:[0,0,.263],power:1.866,color:0xe3f4ff,
    })
  }
  bakeAO(group,'public/back/'+name+'.ao',{
    radius:.48,strength:.88,samples:Number(process.env.SAMPLES ?? 96),
    indirect:{
      bounces:2,base:.547,direct:.53,bounce:.883,
      lights:[
        {at:[2.505,2.061,-1.03],u:[0,2.038,0],v:[0,0,2.523],power:3.05,color:0xfff7ed},
        {at:[2.505,2.092,1.644],u:[0,2.094,0],v:[0,0,1.5],power:3.05,color:0xfff7ed},
        ...lamps,
      ],
      albedo(material) {
        const rho=material.color.clone().multiplyScalar(1-.67*material.metalness)
        const map=reflectance.get(material.map?.name??'')
        return map ? rho.multiply(map) : rho
      },
    },
  })
}
