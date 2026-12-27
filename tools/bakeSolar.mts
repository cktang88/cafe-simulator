// Indirect sunlight only. The shadow map still resolves every direct ray.
import * as T from 'three'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {roomShell} from './bakeRoom.mts'
import {scannedAlbedo} from './bakeReflectance'
import {bakeAO} from './bakeAO'
import {axes} from '../src/world/roomGrid'
import {solarGrid,solarKeys,sunPosition} from '../src/world/solarGrid'
import {sunlight} from '../src/world/daylight'

export default async function(){
  const {group,albedo:estimate}=roomShell()
  const albedo=await scannedAlbedo(group,estimate)
  const {width,height,depth,from,step}=solarGrid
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
  const results:Buffer[]=[]
  const dir=mkdtempSync(join(tmpdir(),'cafe-sun-'))
  try{
    for(const hour of solarKeys){
      const at=sunPosition(hour,sunlight(1,hour).high)
      const path=join(dir,hour+'.bin')
      bakeAO(group,path,{probes,samples:512,radius:.39,strength:.53,indirect:{
        lights:[{at,sun:true,power:12.7}],bounces:2,base:0,direct:0,bounce:2,albedo,
      }})
      results.push(readFileSync(path))
    }
    writeFileSync('public/mat/sunlight.bin',Buffer.concat(results))
  }finally{rmSync(dir,{recursive:true,force:true})}
  return {scene:new T.Scene(),camera:new T.PerspectiveCamera()}
}
