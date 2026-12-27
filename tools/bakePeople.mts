// Use the same architecture, mean reflectances and openings as house.ao.
// Pendants follow their live shade and drop. This field contains only broad
// window light plus two diffuse reflections, so it can fade at night.
import * as T from 'three'
import {lights,roomShell} from './bakeRoom.mts'
import {bakeAO} from './bakeAO'
import {axes,roomGrid} from '../src/world/roomGrid'

export default async function(){
 const {group,albedo}=await roomShell()
 const {width,height,depth,from,step}=roomGrid
 const points:number[]=[],normals:number[]=[]
 for(let z=0;z<depth;z++)for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   for(const axis of axes){
     points.push(from[0]+x*step[0],from[1]+y*step[1],from[2]+z*step[2])
     normals.push(...axis)
   }
 }
 const probes=new T.BufferGeometry()
 probes.setAttribute('position',new T.Float32BufferAttribute(points,3))
 probes.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 probes.setIndex([])
 bakeAO(group,'public/mat/daylight.bin',{probes,samples:672,radius:.43,strength:.73,indirect:{
   lights:lights.filter(l=>'u' in l),bounces:2,base:0,direct:.49,bounce:1.21,albedo,
 }})
 return {scene:new T.Scene(),camera:new T.PerspectiveCamera()}
}
