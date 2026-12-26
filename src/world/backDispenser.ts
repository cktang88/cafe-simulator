import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Dough, smooth, tint } from './pastryKit'
import type { portion } from './backPortion'

type Fill=ReturnType<typeof portion>

// The piston closes before the nozzle travels to the next column. On a
// single swipe both rows receive the same measures in the same sequence.
export const fillAmount=(t:number,column:number)=>smooth(t*3-column,.16,.84)

// A 15 cm confectioner's funnel. The bar, plunger and side grip travel
// with the shell. The liquid surface and the stream share another draw.
export function dispenser(group:T.Group,cups:T.InstancedMesh,k:Dough,fill:Fill){
  const steel=0xe6e5e2
  const body=new Dough(k.design,false)
  body.lathe('skin',[[6,0],[8,0],[8,8],[10,9],[10,18],[15,20],[71,151],[74,152],
    [75,154],[73,156],[70,155],[69,151],[13,21],[5,13],[6,0]],30,
    (x,y,z)=>tint(steel,.71+.23*smooth(y,12,130)+.11*Math.sin(4*Math.atan2(x,z))))
  body.lathe('skin',[[9,9],[11,9],[11,14],[10,15],[9,15]],16,0xca8243)
  body.lathe('skin',[[3,19],[3,160],[6,161],[6,165],[0,166]],12,steel)
  body.add('skin',new T.BoxGeometry(157,4,10),steel,[7,156,0])
  body.pipe('skin',0x332923,[[56,133,0],[84,133,0],[94,118,0],[91,87,0],[80,57,0],[73,50,0]],12,10)
  body.pipe('skin',steel,[[64,128,0],[76,118,0],[65,93,0]],5,8)
  const shell=new T.Mesh(mergeGeometries(body.piecesForTray()),new T.MeshStandardMaterial({
    vertexColors:true,metalness:.77,roughness:.294,
  }))
  shell.rotation.y=-.36

  // Store a unit stream and a level disc. Move existing vertices only,
  // preserving a smooth neck and a wider foot at the point of contact.
  const fluid=new Dough(k.design,false)
  fluid.lathe('cream',[[0,0],[.5,0],[.96,0],[1,.7]],27,(x,y,z)=>tint(fill.tone,1-.28*Math.hypot(x,z)**3))
  const disc=fluid.piecesForTray()[0].attributes.position.count
  fluid.lathe('cream',[[.9,0],[1,.08],[.88,.48],[.71,.83],[.93,.948],[1.57,.99],[1.72,1]],12,fill.tone)
  const liquid=new T.Mesh(mergeGeometries(fluid.piecesForTray()),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.38,side:T.DoubleSide,
  }))
  const point=liquid.geometry.attributes.position as T.BufferAttribute
  point.setUsage(T.DynamicDrawUsage)
  const initial=Float32Array.from(point.array)
  const tool=new T.Group()
  tool.name='Portioning funnel'
  for(const mesh of [shell,liquid]){
    mesh.castShadow=mesh.receiveShadow=mesh.userData.noBake=true
    tool.add(mesh)
  }
  group.add(tool)
  const matrix=new T.Matrix4(),from=new T.Vector3(),to=new T.Vector3()
  const centre=(column:number,out:T.Vector3)=>{
    cups.getMatrixAt(column+3,matrix)
    return out.setFromMatrixPosition(matrix)
  }
  return (progress:number)=>{
    tool.visible=progress>0&&progress<1
    if(!tool.visible)return
    const step=progress*3
    const index=Math.floor(step)
    const phase=step-index
    const travel=smooth(step,.84,1.16)+smooth(step,1.84,2.16)
    const left=Math.floor(travel)
    tool.position.lerpVectors(centre(left,from),centre(Math.min(2,left+1),to),travel-left)
    tool.position.y=91+24*(1-smooth(phase,.01,.163)+smooth(phase,.837,.99))
    const amount=fillAmount(progress,index)
    const level=141*Math.cbrt(1-(index+amount)*.27)
    const span=13+(level-21)*56/130
    const neck=6.1*(smooth(phase,.16,.25)-smooth(phase,.75,.84))
    const drop=tool.position.y-1-fill.bottom-fill.top*amount
    for(let i=0;i<point.count;i++){
      const x=initial[3*i],y=initial[3*i+1],z=initial[3*i+2]
      if(i<disc)point.setXYZ(i,x*span,y+level,z*span)
      else point.setXYZ(i,x*neck,-y*drop,z*neck)
    }
    point.needsUpdate=true
    liquid.geometry.computeVertexNormals()
    liquid.geometry.computeBoundingSphere()
  }
}
