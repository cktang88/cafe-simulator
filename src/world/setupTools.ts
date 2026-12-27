import * as T from 'three'
import {canPaint} from '../paint'
import {batch,canvasTex,group,lathe,mat,place,shape} from './build'
import {instrument} from './prepTools'
import {stream} from './prepFlow'
import {cell,supplier} from './supplierInk'
import {slip} from './orderSlip'
import {transferGlass} from './transferGlass'
import type {ToolTask} from './servicePoints'
import {jugAngle,type SetupMotion} from './setupMotion'

type Setup=NonNullable<ToolTask['setup']>

// Match the bottle profile and supplier print in the walk-in. Grip
// the 52 mm neck below the tamper ring. The low rim anchors the jet.
function dairy(root:T.Group,{oat}:Setup){
  const bottle=group(root)
  const whole=oat?0xe5d3ba:0xfffaea
  const neck=group(bottle,-.026,-.297,0)
  const white=mat(whole,.219,.063),band=mat(oat?0x6ea5ce:0xe2decd,.34)
  lathe(neck,white,[[0,.001],[.04,.001],[.049,.012],[.049,.184],[.046,.204],[.027,.248],
    [.026,.255],[.025,.29],[.027,.294],[.026,.297],[.021,.297],[.021,.261],[.023,.253]],32)
  lathe(neck,mat(0xc1aa86,.42),[[.022,.255],[.02,.257],[0,.257]],20)
  lathe(neck,band,[[.025,.265],[.027,.266],[.027,.271],[.025,.272]],24)
  lathe(neck,white,[[.025,.28],[.027,.281],[.027,.283],[.025,.284],
    [.025,.286],[.027,.287],[.027,.289],[.025,.29]],24)
  const label=mat(0xfffafa,.79)
  if(canPaint())label.map=canvasTex(cell,cell,c=>supplier(c,oat?'oat':'milk'))
  for(const side of [.39,Math.PI+.39]){
    shape(neck,new T.CylinderGeometry(.0493,.0493,.093,16,1,true,side-1.16,2.32),label,0,.098,0)
  }
  batch(bottle)
  const jug=place(root,instrument('pitcher'),0,0,0,jugAngle)
  const liquid=lathe(root,mat(whole,.22),[[.041,0],[.041,.0016],[.038,.0004],[.014,0],[0,0]],30)
  const pour=stream(root,whole,.006)
  return ({cup,pivot,rotation,phase,level,flow,size}:SetupMotion)=>{
    jug.position.copy(cup)
    jug.scale.setScalar(size)
    bottle.position.copy(pivot)
    bottle.quaternion.copy(rotation)
    liquid.position.copy(cup)
    liquid.position.y+=level
    liquid.scale.x=liquid.scale.z=size-.084*level/.06
    pour(pivot,liquid.position,2*phase,flow,phase)
  }
}

function readback(root:T.Group,{order}:Setup){
  const ticket=slip(root,order,0)
  const glass=group(root)
  transferGlass(glass,.131,0,false)
  return ({cup,pivot,rotation}:SetupMotion)=>{
    ticket.position.copy(pivot)
    ticket.quaternion.copy(rotation)
    glass.position.copy(cup)
  }
}

export function setupTools(setup:Setup,key:string){
  const root=new T.Group()
  root.name=key
  root.userData.follow=setup.milk?dairy(root,setup):readback(root,setup)
  return root
}
