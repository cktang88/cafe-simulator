// Standalone close-up for bare-three. Choose the recipe with e.g.
// BASE=muffin FLAVOR=berry TOPPING=glaze and use a square frame.
import * as T from 'three'
import { makePastry } from '../src/world/pastry.ts'
import { environment } from '../src/world/build.ts'

export default async function() {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(26,1,.001,4)
  const base=process.env.BASE??'cookie'
  const pastry=await makePastry({
    base,name:base,price:4,color:'#dfb080',temp:null,
    flavor:process.env.FLAVOR??'',
    topping:process.env.TOPPING??(base==='cookie'?'chips':base==='bagel'?'sesame':''),
  },process.env.DETAIL!=='shelf')
  scene.add(pastry)
  const size=new T.Box3().setFromObject(pastry,true).getSize(new T.Vector3())
  const distance=2.7*Math.max(size.x,.83*size.y+.54*size.z)
  camera.position.set(0,.5*size.y+.54*distance,.84*distance)
  camera.lookAt(0,.5*size.y,0)
  const table=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshStandardMaterial({color:0xe1d1c3,roughness:.66}))
  table.rotation.x=-Math.PI/2
  table.receiveShadow=true
  scene.add(table)
  scene.environment=await environment()
  scene.environmentIntensity=.74
  scene.environmentRotation.y=.61
  const sun=new T.DirectionalLight(0xffe2c4,3.25)
  sun.position.set(.73,1.1,.52)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-.2,right:.2,top:.2,bottom:-.2,near:.01,far:3})
  scene.add(sun,new T.HemisphereLight(0xffeee2,0xffd1a1,.52))
  return {scene,camera}
}
