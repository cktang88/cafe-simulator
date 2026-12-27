import * as T from 'three'
import {group,place} from './build'
import type {ColdMotion} from './coldMotion'
import {deposited} from './coldMotion'
import {iceMaterial,crystalShape} from './drinkIce'
import {instrument} from './prepTools'
import {stream} from './prepFlow'
import type {ToolTask} from './servicePoints'

function iceScoop(root:T.Group,count:number){
  const tool=group(root)
  place(tool,instrument('scoop'),.044,.018,0)
  const crystal=crystalShape(false).scale(21,22,21)
  const frost=iceMaterial()
  frost.vertexColors=true
  frost.color.setHex(0xb8d3df)
  const ice=new T.InstancedMesh(crystal,frost,count)
  crystal.addEventListener('dispose',()=>ice.dispose())
  ice.name='Loose cubes'
  ice.frustumCulled=false
  root.add(ice)
  const block=new T.Object3D()
  block.scale.setScalar(.001)
  const {clamp,lerp}=T.MathUtils
  return (motion:ColdMotion)=>{
    const {pivot,rotation,cup,phase}=motion
    tool.position.copy(pivot)
    tool.quaternion.copy(rotation)
    const settled=deposited(phase,count)
    ice.count=count-settled
    for(let i=settled;i<count;i++){
      const arrival=.29+(i-1)*.5/(count-2)
      const t=clamp((phase-arrival+.175)/.175,0,1)
      const slide=clamp((phase-arrival+.31)/.135,0,1)**2
      const low=i<8,row=low?Math.floor(i/2):i-7
      const z=i%2?.011:-.011
      block.position.set(lerp(.015+row*.021,-.008,slide),lerp(low?.014:.035,-.006,slide),z)
      block.position.applyQuaternion(rotation).add(pivot)
      const p=block.position
      p.x=lerp(p.x,cup.x+z,t)
      p.y=lerp(p.y,cup.y+.088+.02*i/count,t*t)
      p.z=lerp(p.z,cup.z+Math.sin(i)*.014,t)
      block.rotation.set(.17+i*.19+t*.87,.087+i*1.43,.113-i*.13+t*.73)
      block.updateMatrix()
      ice.setMatrixAt(i-settled,block.matrix)
    }
    ice.instanceMatrix.needsUpdate=true
  }
}

function pitcher(root:T.Group,task:ToolTask){
  const tool=group(root)
  place(tool,instrument('pitcher'),.051,-.11,0)
  const pour=stream(root,task.water?0xd7ecee:task.color??0xf8e9cd,.0049,task.water)
  const end=new T.Vector3()
  return (motion:ColdMotion)=>{
    const {pivot,rotation,cup,phase}=motion
    tool.position.copy(pivot)
    tool.quaternion.copy(rotation)
    end.copy(cup)
    end.y+=.013+.102*T.MathUtils.smoothstep(phase,.025,.94)
    pour(pivot,end,1.32*phase,motion.pour,phase)
  }
}

export function coldTools(task:ToolTask,key:string){
  const root=new T.Group()
  root.name=key
  root.userData.follow=task.ice?iceScoop(root,task.ice):pitcher(root,task)
  return root
}
