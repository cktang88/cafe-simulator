import {liveAssets} from '../paint'
import type { Group } from 'three'
import { coffeeTools } from './barCoffee.ts'
import { blendTools } from './barBlend.ts'
import { teaTools } from './barTea.ts'
import { matchaTools } from './barMatcha.ts'
import { Fixture } from './barGeometry.ts'
import { espressoMachine } from './barMachine.ts'
import { stationFile, type StationName } from './barLayout.ts'
import { applyAO } from './backAO.ts'

export { espressoSpout, espressoTrayY } from './barMachine.ts'

// The play scene can be recreated when the player changes rooms. Build the
// static tool meshes once. Clones share geometry, materials and the same
// incoming AO update, but retain independent transforms. Offline bakes use
// fresh geometry and keep all meshes available to the ray tracer.
function station(name:string,id:StationName,base:number,...parts:Array<(kit:Fixture,level:number)=>void>) {
  const templates=new Map<number,Group>()
  return (level=base)=>{
    let template=templates.get(level)
    if (!template) {
      const kit = new Fixture()
      for (const part of parts) part(kit,level)
      const group = kit.finish(name)
      group.userData.level=level
      group.userData.bake=stationFile(id,level)
      if (!liveAssets() || !import.meta.env?.BASE_URL) return group
      template = group
      templates.set(level,group)
      void applyAO(template,'bar/'+group.userData.bake+'.ao').catch(()=>false)
    }
    const copy = template.clone()
    for (const mesh of copy.children) mesh.userData.shared = true
    return copy
  }
}

export const makeBar = station('Espresso bar','espresso',1,espressoMachine,coffeeTools)
export const makeTea = station('Tea station','tea',0,matchaTools,teaTools,blendTools)
