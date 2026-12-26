import * as T from 'three'
import type {Point} from './build'
import {seating,local,fixtureYaw} from './seating'
import type {Plan} from '../sim/renovation'

export const angles={
  entrance:'Guest view', register:'Till', floor:'Dining room', salon:'Tables', window:'Windows',glazing:'Window seat',
  retail:'Market', case:'Patisserie', water:'Water station', counter:'Service bar', bar:'Coffee', tea:'Menu', shelves:'Shelving',
  pendant:'Lights', gallery:'Wall art', street:'Storefront', sign:'Sidewalk', piece:'Detail',
}
export type Angle=keyof typeof angles
type Frame=[Point,Point,number]
const frames:Record<Exclude<Angle,'piece'>, Frame>={
  entrance:[[.35,1.57,-5.69],[-.87,1.34,.53],56],
  register:[[.015,1.5,1.18],[.005,1.38,-5],59],
  floor:[[.003,3.226,.064],[.005,.783,-3.838],76],
  salon:[[-.32,1.36,-1.59],[-3.32,1.05,-5.46],58],
  window:[[.95,1.34,-3.4],[4.44,1.36,-5],64],
  glazing:[[3.01,1.324,-2.769],[4.898,1.24,-3.479],51],
  retail:[[-2.84,1.69,-2.75],[-4.91,1.77,-3.21],55],
  case:[[1.291,1.62,-1.58],[1.738,1.381,-.07],38],
  water:[[2.48,1.48,-1.26],[2.95,1.09,-.04],37],
  counter:[[1.59,1.396,-2.76],[-.45,1.08,.32],58],
  bar:[[-.82,1.58,1.27],[-1.6,1.25,-.04],47],
  shelves:[[-1.227,1.62,1.67],[-3.48,2.05,4.11],53],
  tea:[[.18,1.66,1.435],[.03,1.896,4.24],58],
  gallery:[[-2.762,1.81,-5.87],[-4.987,2.176,-6.148],39],
  pendant:[[1.21,1.86,-1],[2.94,2.68,-2.53],48],
  street:[[-.44,1.856,-15.48],[0,2.37,-8.25],47],
  sign:[[-1.1,1.25,-10.31],[-2.057,.62,-8.87],45],
}

function pieceView(plan:Plan,slot:number):Frame{
  const f=seating(plan.layout,plan.pieces).find(item=>item.slot===slot)
  if(!f)return frames.salon
  const wall=f.item==='shelf'||f.item==='sofa'||f.item==='bench'
  const high=f.item==='lamp'||f.item==='shelf'
  const distance=wall?2.05:f.item==='communal'?2.3:1.78
  // Keep the camera planted while a player fine-tunes a furniture angle.
  const anchor={...f,yaw:fixtureYaw(f.item,f.slot,plan.pieces[slot]?.turns)}
  const view=local(anchor,wall?.38:1.345,wall?1:.77)
  const x=T.MathUtils.clamp(f.x+(view.x-f.x)*distance*(wall?1:.61),-4.56,4.61)
  const z=T.MathUtils.clamp(f.z+(view.z-f.z)*distance*(wall?1:.61),-7.59,-.85)
  const blocked=Math.hypot(x-f.x,z-f.z)<1.3
  return [[blocked?f.x-Math.sign(f.x)*distance:x,high?1.49:1.27,blocked?f.z+.33:z],
    [f.x,high?.97:.54,f.z],high?62:52]
}

export function designView(camera:T.PerspectiveCamera,angle:Angle,p:Plan,slot=0,yaw=0,pitch=0,zoom=1){
  const [from,to,fov]=angle==='piece'?pieceView(p,slot):frames[angle]
  const target=new T.Vector3(...to)
  const offset=new T.Vector3(...from).sub(target)
  const radius=offset.length()
  const spherical=new T.Spherical().setFromVector3(offset)
  spherical.theta+=yaw
  spherical.phi=T.MathUtils.clamp(spherical.phi-pitch,.12,1.97)
  camera.position.copy(target).add(offset.setFromSpherical(spherical))
  if(angle!=='street'&&angle!=='sign')camera.position.clamp(new T.Vector3(-4.78,.23,-7.84),new T.Vector3(4.76,3.71,4.09))
  const lens=angle==='street'?Math.max(fov,2*Math.atan(.762/camera.aspect)*180/Math.PI):fov+Math.max(0,1.34-camera.aspect)*30
  camera.fov=T.MathUtils.clamp(lens/zoom,22,94)
  camera.clearViewOffset()
  camera.lookAt(target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return radius
}
